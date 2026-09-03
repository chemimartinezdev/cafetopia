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
