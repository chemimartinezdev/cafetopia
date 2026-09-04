const { test, expect } = require('@playwright/test');

function attachDialogResponder(page, promptResponses = []) {
    page.on('dialog', async (dialog) => {
        try {
            if (dialog.type() === 'prompt') {
                const response = promptResponses.shift() ?? '';
                await dialog.accept(response);
                return;
            }
            await dialog.accept();
        } catch {
            // La pagina puede cerrarse mientras un dialogo esta en cola.
        }
    });
}

async function totalActionPoints(page) {
    return page.evaluate(() =>
        window.jugadores.reduce((total, jugador) => total + (jugador.paRestantes || 0), 0)
    );
}

async function startLocalGame(page) {
    await page.goto('/');
    await page.getByRole('button', { name: /Jugar Local/i }).click();
    await page.waitForSelector('#lobby-overlay', { state: 'detached' });
    await page.getByRole('button', { name: /Empezar partida/i }).click();
    await expect(page.locator('#ronda-actual')).toHaveText('1');
}

async function consumeAllActionPoints(page) {
    const totalTurns = await totalActionPoints(page);

    for (let i = 0; i < totalTurns; i += 1) {
        await page.evaluate(() => {
            window.pasarTurno();
            return true;
        });
        // El juego cambia de turno con un setTimeout de 500ms.
        await page.waitForTimeout(650);
    }
}

test.describe('Cafetopia E2E', () => {
    test('inicia partida local y muestra mercado/evento', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);

        await expect(page.locator('#precio-mercado-A')).not.toHaveText('--');
        await expect(page.locator('#precio-mercado-B')).not.toHaveText('--');
        await expect(page.locator('#precio-mercado-E')).not.toHaveText('--');
        await expect(page.locator('#precio-mercado-M')).not.toHaveText('--');

        await expect(page.locator('#eventos-tarjetas .evento-card')).toHaveCount(5);
        await expect(page.locator('#eventos-tarjetas .evento-card.activo')).toHaveCount(1);
    });

    test('juega una ronda completa con pasar turno', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);

        await consumeAllActionPoints(page);

        await expect.poll(() => totalActionPoints(page)).toBe(0);
        await page.getByRole('button', { name: /Nueva ronda/i }).click();
        await expect(page.locator('#ronda-actual')).toHaveText('2');
    });

    test('recalibracion: contratos pagan >= 500 y multiplos de 50', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);
        const pagos = await page.evaluate(() => window.contratosDisponibles.map((c) => c.pago));
        expect(pagos.length).toBeGreaterThan(0);
        for (const p of pagos) {
            expect(p).toBeGreaterThanOrEqual(500);
            expect(p % 50).toBe(0);
        }
    });

    test('recalibracion: se puede vender cafe tostado al mercado', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);
        const r = await page.evaluate(async () => {
            const j = window.jugadores[0];
            j.inventario.tostado_artesanal_A = 4;
            j.paRestantes = 9;
            const dineroAntes = j.dinero;
            window.tipoVentaActual = 'A';
            window.categoriaVentaActual = 'tostado_artesanal';
            const sel = document.getElementById('cantidadVenta');
            sel.innerHTML = '<option value="4">4</option>';
            sel.value = '4';
            await window.ejecutarVenta();
            return { restante: j.inventario.tostado_artesanal_A, ganado: j.dinero - dineroAntes };
        });
        expect(r.restante).toBe(0);
        expect(r.ganado).toBeGreaterThan(0);
    });

    test('recalibracion: la partida acaba en ronda 8 y gana el de mas dinero', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);
        await page.evaluate(() => {
            window.gameState.rondaActual = 8;
            window.jugadores[0].dinero = 15000;
            window.jugadores[0].puntosVictoria = 1;
            window.jugadores[1].dinero = 9000;
            window.jugadores[1].puntosVictoria = 40;
            window.jugadores.forEach((j) => { j.paRestantes = 0; });
        });
        await page.evaluate(() => window.iniciarRonda());
        await expect(page.locator('#modalFinPartida')).toHaveClass(/mostrar/);
        const ganador = await page.locator('.modal-fin-jugador.ganador h4').textContent();
        const nombreJ1 = await page.evaluate(() => window.jugadores[0].nombre);
        expect(ganador).toContain(nombreJ1);
    });

    test('oxigeno: cada jugador empieza con 6000€', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);
        const dineros = await page.evaluate(() => window.jugadores.map((j) => j.dinero));
        expect(dineros).toEqual([6000, 6000]);
    });

    test('oxigeno: se puede pedir prestamo una vez (+3000€, 0 PA) y el boton queda deshabilitado', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);
        const r = await page.evaluate(async () => {
            const j = window.jugadores[0];
            const dineroAntes = j.dinero;
            const paAntes = j.paRestantes;
            await window.pedirPrestamo();
            const boton = document.getElementById('btn-pedir-prestamo');
            const segundoIntento = window.rules.validateAction('PEDIR_PRESTAMO', {}, {
                players: window.jugadores, playerIndex: 0, gameState: window.gameState
            });
            return {
                ganado: j.dinero - dineroAntes,
                paIgual: j.paRestantes === paAntes,
                tomado: j.prestamoTomado,
                botonDeshabilitado: boton ? boton.hasAttribute('disabled') : null,
                segundoIntento
            };
        });
        expect(r.ganado).toBe(3000);
        expect(r.paIgual).toBe(true);
        expect(r.tomado).toBe(true);
        expect(r.botonDeshabilitado).toBe(true);
        expect(r.segundoIntento).toBe(false);
    });

    test('oxigeno: la 1a venta al mercado del turno no gasta PA; la 2a sí', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);
        const r = await page.evaluate(async () => {
            const j = window.jugadores[0];
            j.inventario.verde_A = 20;
            j.paRestantes = 3;
            const vender = async (cant) => {
                window.tipoVentaActual = 'A';
                window.categoriaVentaActual = 'verde';
                const sel = document.getElementById('cantidadVenta');
                sel.innerHTML = `<option value="${cant}">${cant}</option>`;
                sel.value = String(cant);
                await window.ejecutarVenta();
            };
            const pa0 = j.paRestantes;
            await vender(5);
            const pa1 = j.paRestantes;      // igual: venta gratis
            await vender(5);
            const pa2 = j.paRestantes;      // baja 1: 2a venta del turno
            return { pa0, pa1, pa2, gratisUsadas: j.ventasGratisUsadas };
        });
        expect(r.pa1).toBe(r.pa0);       // 1a venta: sin coste de PA
        expect(r.pa2).toBe(r.pa0 - 1);   // 2a venta: 1 PA
        expect(r.gratisUsadas).toBe(1);
    });

    test('oxigeno: la venta gratis se resetea al cambiar de turno', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);
        const r = await page.evaluate(async () => {
            const j = window.jugadores[0];
            j.inventario.verde_A = 10;
            window.tipoVentaActual = 'A';
            window.categoriaVentaActual = 'verde';
            const sel = document.getElementById('cantidadVenta');
            sel.innerHTML = '<option value="5">5</option>';
            sel.value = '5';
            await window.ejecutarVenta();
            const usadasAntes = j.ventasGratisUsadas;
            window.cambiarTurno();               // pasa al jugador 1
            window.cambiarTurno();               // vuelve al jugador 0
            return { usadasAntes, usadasDespues: window.jugadores[0].ventasGratisUsadas };
        });
        expect(r.usadasAntes).toBe(1);
        expect(r.usadasDespues).toBe(0);
    });

    test('oxigeno: con Cafetería construida, al iniciar la ronda siguiente el dinero sube 500€', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);
        const r = await page.evaluate(async () => {
            const j = window.jugadores[0];
            j.activos.infraestructura.grid[0] = 'CAFETERIA';
            window.jugadores.forEach((p) => { p.paRestantes = 0; });
            const dineroAntes = j.dinero;
            await window.iniciarRonda();   // ronda 2
            return { subida: j.dinero - dineroAntes, ronda: window.gameState.rondaActual };
        });
        expect(r.ronda).toBe(2);
        expect(r.subida).toBe(500);
    });

    test('oxigeno: procesar usando la tostadora del rival, y el rival cobra la tarifa', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);
        const r = await page.evaluate(async () => {
            const yo = window.jugadores[0];
            const rival = window.jugadores[1];
            yo.inventario.verde_A = 10;
            yo.paRestantes = 3;
            yo.activos.tostadoras.A = false;
            rival.activos.tostadoras.A = true;
            const dineroYoAntes = yo.dinero;
            const dineroRivalAntes = rival.dinero;
            await window.procesarCafe('A', 'TOSTADO_ARTESANAL', 10);
            return {
                tostado: yo.inventario.tostado_artesanal_A,
                gastoYo: dineroYoAntes - yo.dinero,
                ganaRival: rival.dinero - dineroRivalAntes
            };
        });
        expect(r.tostado).toBeGreaterThan(0);
        expect(r.ganaRival).toBe(250);            // tarifa fija al dueño
        expect(r.gastoYo).toBe(10 * 35 + 250);    // coste procesado + tarifa
    });

    test('oxigeno: al acabar la ronda 8, a quien tomó el préstamo se le restan 3600€ antes del ganador', async ({ page }) => {
        attachDialogResponder(page);
        await startLocalGame(page);
        await page.evaluate(async () => {
            window.gameState.rondaActual = 8;
            const a = window.jugadores[0];
            const b = window.jugadores[1];
            a.dinero = 11000; a.prestamoTomado = true; a.contratosCompletados = 3;
            b.dinero = 9000; b.prestamoTomado = false; b.contratosCompletados = 3;
            window.jugadores.forEach((j) => { j.paRestantes = 0; });
            await window.iniciarRonda();
        });
        await expect(page.locator('#modalFinPartida')).toHaveClass(/mostrar/);
        const r = await page.evaluate(() => ({
            dineroA: window.jugadores[0].dinero,
            ganador: document.querySelector('.modal-fin-jugador.ganador h4')?.textContent || '',
            nombreB: window.jugadores[1].nombre
        }));
        expect(r.dineroA).toBe(11000 - 3600);       // 7400, neto tras el préstamo
        expect(r.ganador).toContain(r.nombreB);      // B (9000) gana a A (7400)
    });

    test('sincroniza una partida online real entre host y cliente', async ({ browser }) => {
        const hostPage = await browser.newPage();
        const clientPage = await browser.newPage();

        attachDialogResponder(hostPage, ['Host']);
        attachDialogResponder(clientPage, ['', 'Invitado']);

        await hostPage.goto('/');
        await clientPage.goto('/');

        await hostPage.getByRole('button', { name: /Crear Partida Online/i }).click();
        await expect(hostPage.locator('#codigo-partida')).not.toHaveText('---');

        const gameId = (await hostPage.locator('#codigo-partida').textContent()).trim();
        clientPage.removeAllListeners('dialog');
        attachDialogResponder(clientPage, [gameId, 'Invitado']);

        await clientPage.getByRole('button', { name: /Unirse a Partida/i }).click();

        await hostPage.waitForSelector('#lobby-overlay', { state: 'detached' });
        await clientPage.waitForSelector('#lobby-overlay', { state: 'detached' });

        await expect.poll(() => hostPage.evaluate(() => window.jugadores[0].nombre)).toBe('Host');
        await expect.poll(() => hostPage.evaluate(() => window.jugadores[1].nombre)).toBe('Invitado');
        await expect.poll(() => clientPage.evaluate(() => window.jugadores[0].nombre)).toBe('Host');
        await expect.poll(() => clientPage.evaluate(() => window.jugadores[1].nombre)).toBe('Invitado');

        await hostPage.getByRole('button', { name: /Empezar partida/i }).click();

        await expect(hostPage.locator('#ronda-actual')).toHaveText('1');
        await expect(clientPage.locator('#ronda-actual')).toHaveText('1');

        await hostPage.getByRole('button', { name: /Plantar/i }).first().click();

        await expect.poll(() =>
            hostPage.evaluate(() => ({
                parcelas: window.jugadores[0].parcelas.length,
                turno: window.gameState.jugadorActual
            }))
        ).toEqual({ parcelas: 1, turno: 1 });

        await expect.poll(() =>
            clientPage.evaluate(() => ({
                parcelas: window.jugadores[0].parcelas.length,
                turno: window.gameState.jugadorActual
            }))
        ).toEqual({ parcelas: 1, turno: 1 });

        await hostPage.close();
        await clientPage.close();
    });
});
