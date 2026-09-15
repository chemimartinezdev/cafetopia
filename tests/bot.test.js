const test = require('node:test');
const assert = require('node:assert/strict');
const bot = require('../bot.js');

const VARIETIES = {
    A: { nombre: 'Robusta', costePlantacion: 500, tiempoCrecimiento: 1, produccionSacos: 5, precioVentaEmergencia: 60, costeAlmacenamiento: 20 },
    B: { nombre: 'Arábica', costePlantacion: 1000, tiempoCrecimiento: 2, produccionSacos: 3, precioVentaEmergencia: 200, costeAlmacenamiento: 30 },
    E: { nombre: 'Geisha', costePlantacion: 2000, tiempoCrecimiento: 3, produccionSacos: 2, precioVentaEmergencia: 300, costeAlmacenamiento: 40 },
    M: { nombre: 'Blend de la Casa', costePlantacion: null, tiempoCrecimiento: null, produccionSacos: 0, precioVentaEmergencia: 260, costeAlmacenamiento: 35 }
};

const PROCESSES = {
    TOSTADO_ARTESANAL: { nombre: 'Tostado Artesanal', costeProcesado: 35, paRequeridos: 1, loteEntrada: 5, loteSalida: 4 },
    TOSTADO_INDUSTRIAL: { nombre: 'Tostado Industrial', costeProcesado: 30, paRequeridos: 1, loteEntrada: 10, loteSalida: 9, lotesMaximos: 2 },
    BLEND_CASA: { nombre: 'Blend de la Casa', esBlend: true, requiereLaboratorio: true, granosEntrada: { A: 2, B: 1 }, loteEntradaTotal: 3, loteSalida: 3, salidaKey: 'verde_M', costeProcesado: 20, paRequeridos: 1 }
};

const ROASTER_COSTS = { A: 1500, B: 2000, E: 2500 };

const ALMACENAMIENTO_CONFIG = {
    capacidadBase: 20,
    costeSilo: 2500,
    capacidadPorSilo: 15,
    limiteSilos: 5,
    excesoMaximoGratis: 10
};

const INFRAESTRUCTURA_CONFIG = {
    tamanoGrid: 3,
    limiteLosetas: 4,
    bonoAdyacencia: 150,
    tipos: {
        CAFETERIA: { nombre: 'Cafetería Propia', costeConstruccion: 2000, bonoVentaVerdePorSaco: 15 },
        CENTRO_PROCESAMIENTO: { nombre: 'Centro de Procesamiento', costeConstruccion: 6000, descuentoProcesadoPorSaco: 10 },
        ALMACEN_AMPLIADO: { nombre: 'Almacén Ampliado', costeConstruccion: 4000, bonoCapacidadSacos: 50 }
    }
};

function createPlayer(overrides = {}) {
    return {
        activos: {
            tostadoras: { A: false, B: false, E: false },
            silos: 0,
            infraestructura: { grid: Array(9).fill(null) }
        },
        mejoras: { variedades: {}, procesos: {}, roasterCosts: {}, infra: {}, eventos: {}, hechas: {}, blendDesbloqueado: false },
        almacenamiento: { capacidadBase: 20, capacidadTotal: 20 },
        contratosCompletados: 0,
        dinero: 6000,
        prestamoTomado: false,
        ventasGratisUsadas: 0,
        inventario: {
            tostado_artesanal_A: 0,
            tostado_artesanal_B: 0,
            tostado_artesanal_E: 0,
            tostado_industrial_A: 0,
            tostado_industrial_B: 0,
            tostado_industrial_E: 0,
            verde_A: 0,
            verde_B: 0,
            verde_E: 0,
            verde_M: 0
        },
        paRestantes: 3,
        puntosVictoria: 0,
        ...overrides
    };
}

const INVESTIGACION_CONFIG = {
    coste: 1200,
    paRequeridos: 1,
    mejoras: [
        { id: 'robusta_saco', variedad: 'A', campo: 'produccionSacos', delta: 1 },
        { id: 'arabica_saco', variedad: 'B', campo: 'produccionSacos', delta: 1 },
        { id: 'geisha_barata', variedad: 'E', campo: 'costePlantacion', delta: -400 },
        { id: 'arabica_rapida', variedad: 'B', campo: 'tiempoCrecimiento', delta: -1, unico: true },
        { id: 'robusta_precio', variedad: 'A', campo: 'precioVentaEmergencia', delta: 10 }
    ]
};

const MEJORAS_INFRA_CONFIG = {
    paRequeridos: 1,
    mejoras: [
        { id: 'silo_capacidad', familia: 'silos', coste: 1500, repetible: true, efecto: { infra: { capacidadPorSilo: 3 } } },
        { id: 'silo_limite', familia: 'silos', coste: 2500, maxVeces: 3, efecto: { infra: { limiteSilos: 1 } } },
        { id: 'tostadora_barata', familia: 'tostadoras', coste: 1000, unico: true, efecto: { roasterCosts: { A: -300, B: -300, E: -300 } } },
        { id: 'def_plagas', familia: 'eventos', coste: 1500, unico: true, efecto: { eventos: { plagas: 1 } } }
    ]
};

function createContext(overrides = {}) {
    const player = overrides.player || createPlayer();
    return {
        almacenamientoConfig: ALMACENAMIENTO_CONFIG,
        contracts: [],
        gameState: { partidaFinalizada: false, jugadorInicial: 0 },
        infraestructuraConfig: INFRAESTRUCTURA_CONFIG,
        investigacionVariedadesConfig: INVESTIGACION_CONFIG,
        mejorasInfraestructuraConfig: MEJORAS_INFRA_CONFIG,
        isHost: true,
        marketPrices: { A: 70, B: 220, E: 320 },
        multVentaTostado: 1.3,
        ventaGratisPorTurno: 1,
        prestamoConfig: { importe: 3000, devolucion: 3600 },
        alquilerConfig: {
            tostadora: {
                A: { TOSTADO_INDUSTRIAL: 250, TOSTADO_ARTESANAL: 350 },
                B: { TOSTADO_INDUSTRIAL: 350, TOSTADO_ARTESANAL: 500 },
                E: { TOSTADO_INDUSTRIAL: 450, TOSTADO_ARTESANAL: 600 }
            },
            cafeteria: 150
        },
        player,
        playerIndex: 0,
        players: [player, createPlayer()],
        processes: PROCESSES,
        roasterCosts: ROASTER_COSTS,
        varieties: VARIETIES,
        nivel: 'muy_facil',
        ...overrides
    };
}

test('generarAccionesLegales solo incluye PLANTAR para variedades pagables', () => {
    const player = createPlayer({ dinero: 800 });
    const context = createContext({ player });

    const acciones = bot.generarAccionesLegales(context);
    const plantar = acciones.filter((a) => a.actionType === 'PLANTAR');

    assert.deepEqual(plantar.map((a) => a.actionData.tipo).sort(), ['A']);
});

test('generarAccionesLegales respeta el override de coste de plantacion del pais del jugador', () => {
    const paisConfig = { nombre: 'Brasil', overridesVariedades: { A: { costePlantacion: 400 } } };
    // 450€: no alcanza para el coste base de Robusta (500€) pero si para el de Brasil (400€)
    const player = createPlayer({ dinero: 450, paisConfig });
    const context = createContext({ player });

    const acciones = bot.generarAccionesLegales(context);
    const plantar = acciones.filter((a) => a.actionType === 'PLANTAR');

    assert.deepEqual(plantar.map((a) => a.actionData.tipo), ['A']);
    assert.equal(plantar[0].coste, 400);
});

test('generarAccionesLegales no incluye VENDER si no hay stock', () => {
    const context = createContext();
    const acciones = bot.generarAccionesLegales(context);
    assert.equal(acciones.some((a) => a.actionType === 'VENDER'), false);
});

test('generarAccionesLegales incluye VENDER verde cuando hay stock de esa variedad', () => {
    const player = createPlayer({ inventario: { ...createPlayer().inventario, verde_A: 5 } });
    const context = createContext({ player });
    const acciones = bot.generarAccionesLegales(context);
    const vender = acciones.find((a) => a.actionType === 'VENDER' && a.actionData.tipo === 'A' && a.actionData.categoria === 'verde');
    assert.ok(vender);
    assert.equal(vender.actionData.cantidad, 5);
});

test('generarAccionesLegales incluye VENDER de cafe tostado al mercado (precio x1.3)', () => {
    const player = createPlayer({ inventario: { ...createPlayer().inventario, tostado_artesanal_A: 4 } });
    const context = createContext({ player });
    const acciones = bot.generarAccionesLegales(context);
    const vender = acciones.find((a) => a.actionType === 'VENDER' && a.actionData.tipo === 'A' && a.actionData.categoria === 'tostado_artesanal');
    assert.ok(vender);
    assert.equal(vender.actionData.cantidad, 4);
    assert.equal(vender.precioUnitario, Math.round(70 * 1.3));  // marketPrices.A * mult
});

test('generarAccionesLegales excluye COMPRAR_TOSTADORA ya comprada', () => {
    const player = createPlayer({ activos: { tostadoras: { A: true, B: false, E: false }, silos: 0 } });
    const context = createContext({ player });
    const acciones = bot.generarAccionesLegales(context);
    const tostadoras = acciones.filter((a) => a.actionType === 'COMPRAR_TOSTADORA').map((a) => a.actionData.tipo);
    assert.equal(tostadoras.includes('A'), false);
    assert.ok(tostadoras.includes('B'));
});

test('generarAccionesLegales incluye PROCESAR_CAFE solo con tostadora y stock verde', () => {
    const player = createPlayer({
        activos: { tostadoras: { A: true, B: false, E: false }, silos: 0 },
        inventario: { ...createPlayer().inventario, verde_A: 5, verde_B: 5 }
    });
    const context = createContext({ player });
    const acciones = bot.generarAccionesLegales(context);
    const procesar = acciones.filter((a) => a.actionType === 'PROCESAR_CAFE');
    assert.ok(procesar.some((a) => a.actionData.tipoGrano === 'A'));
    assert.equal(procesar.some((a) => a.actionData.tipoGrano === 'B'), false);
});

test('generarAccionesLegales incluye CONSTRUIR_LOSETA en casillas vacías respetando el límite', () => {
    const player = createPlayer({ dinero: 20000 });
    const context = createContext({ player });
    const acciones = bot.generarAccionesLegales(context);
    const construir = acciones.filter((a) => a.actionType === 'CONSTRUIR_LOSETA');
    // 9 casillas x 3 tipos = 27 candidatas legales con el grid vacío y dinero de sobra
    assert.equal(construir.length, 27);
});

test('generarAccionesLegales excluye CONSTRUIR_LOSETA al llegar al límite de losetas', () => {
    const grid = Array(9).fill(null);
    grid[0] = 'CAFETERIA';
    grid[2] = 'ALMACEN_AMPLIADO';
    grid[6] = 'CENTRO_PROCESAMIENTO';
    grid[8] = 'CAFETERIA';
    const player = createPlayer({
        dinero: 20000,
        activos: { tostadoras: { A: false, B: false, E: false }, silos: 0, infraestructura: { grid } }
    });
    const context = createContext({ player });
    const acciones = bot.generarAccionesLegales(context);
    const construir = acciones.filter((a) => a.actionType === 'CONSTRUIR_LOSETA');
    assert.equal(construir.length, 0);
});

test('generarAccionesLegales no incluye INVESTIGAR_VARIEDAD sin laboratorio', () => {
    const player = createPlayer({ dinero: 20000 });
    const context = createContext({ player });
    const acciones = bot.generarAccionesLegales(context);
    assert.equal(acciones.some((a) => a.actionType === 'INVESTIGAR_VARIEDAD'), false);
});

test('generarAccionesLegales incluye una INVESTIGAR_VARIEDAD por mejora con laboratorio y dinero', () => {
    const grid = Array(9).fill(null); grid[0] = 'LABORATORIO';
    const player = createPlayer({
        dinero: 20000,
        activos: { tostadoras: { A: false, B: false, E: false }, silos: 0, infraestructura: { grid } }
    });
    const context = createContext({ player });
    const acciones = bot.generarAccionesLegales(context);
    const inv = acciones.filter((a) => a.actionType === 'INVESTIGAR_VARIEDAD');
    assert.equal(inv.length, INVESTIGACION_CONFIG.mejoras.length);
});

test('decidirAccion nivel muy_dificil investiga con laboratorio y dinero de sobra', () => {
    const grid = Array(9).fill(null); grid[0] = 'LABORATORIO';
    const player = createPlayer({
        dinero: 20000,
        activos: { tostadoras: { A: false, B: false, E: false }, silos: 0, infraestructura: { grid } }
    });
    // sin contratos que cumplir ni stock que vender: la investigacion debe ganar
    const context = createContext({ player, nivel: 'muy_dificil', contracts: [] });
    const accion = bot.decidirAccion(context);
    assert.equal(accion.actionType, 'INVESTIGAR_VARIEDAD');
});

test('generarAccionesLegales no incluye MEJORAR_INFRAESTRUCTURA sin taller', () => {
    const player = createPlayer({ dinero: 20000 });
    const context = createContext({ player });
    assert.equal(context && bot.generarAccionesLegales(context).some((a) => a.actionType === 'MEJORAR_INFRAESTRUCTURA'), false);
});

test('generarAccionesLegales incluye MEJORAR_INFRAESTRUCTURA con taller (respetando requiereLoseta y maxVeces)', () => {
    const grid = Array(9).fill(null); grid[0] = 'TALLER';
    const player = createPlayer({
        dinero: 20000,
        activos: { tostadoras: { A: false, B: false, E: false }, silos: 0, infraestructura: { grid } }
    });
    const context = createContext({ player });
    const mejoras = bot.generarAccionesLegales(context).filter((a) => a.actionType === 'MEJORAR_INFRAESTRUCTURA');
    // MEJORAS_INFRA_CONFIG tiene 4; ninguna requiere loseta base -> las 4 son legales
    assert.equal(mejoras.length, 4);
});

test('decidirAccion nivel muy_dificil mejora infraestructura con taller y dinero sobrado', () => {
    const grid = Array(9).fill(null); grid[0] = 'TALLER';
    const player = createPlayer({
        dinero: 20000,
        activos: { tostadoras: { A: false, B: false, E: false }, silos: 0, infraestructura: { grid } }
    });
    const context = createContext({ player, nivel: 'muy_dificil', contracts: [] });
    const accion = bot.decidirAccion(context);
    assert.equal(accion.actionType, 'MEJORAR_INFRAESTRUCTURA');
});

test('candidatasPlantar no genera candidata para el BLEND (no cultivable)', () => {
    const player = createPlayer({ dinero: 99999 });
    const context = createContext({ player });
    const plantar = bot.generarAccionesLegales(context).filter((a) => a.actionType === 'PLANTAR');
    assert.equal(plantar.some((a) => a.actionData.tipo === 'M'), false);
});

test('candidatasProcesarCafe no incluye la receta BLEND_CASA', () => {
    const player = createPlayer({
        activos: { tostadoras: { A: true, B: true, E: true }, silos: 0, infraestructura: { grid: Array(9).fill(null) } },
        inventario: { ...createPlayer().inventario, verde_A: 20, verde_B: 20 }
    });
    const context = createContext({ player });
    const procesar = bot.generarAccionesLegales(context).filter((a) => a.actionType === 'PROCESAR_CAFE');
    assert.equal(procesar.some((a) => a.actionData.tipoProceso === 'BLEND_CASA'), false);
});

test('generarAccionesLegales no incluye MEZCLAR_BLEND sin laboratorio ni blendDesbloqueado', () => {
    const player = createPlayer({ inventario: { ...createPlayer().inventario, verde_A: 10, verde_B: 10 } });
    const context = createContext({ player });
    assert.equal(bot.generarAccionesLegales(context).some((a) => a.actionType === 'MEZCLAR_BLEND'), false);
});

test('generarAccionesLegales incluye MEZCLAR_BLEND con lab, blendDesbloqueado y stock', () => {
    const grid = Array(9).fill(null); grid[0] = 'LABORATORIO';
    const player = createPlayer({
        dinero: 20000,
        activos: { tostadoras: { A: false, B: false, E: false }, silos: 0, infraestructura: { grid } },
        mejoras: { variedades: {}, procesos: {}, roasterCosts: {}, infra: {}, eventos: {}, hechas: {}, blendDesbloqueado: true },
        inventario: { ...createPlayer().inventario, verde_A: 10, verde_B: 10 }
    });
    const context = createContext({ player });
    const blend = bot.generarAccionesLegales(context).filter((a) => a.actionType === 'MEZCLAR_BLEND');
    assert.equal(blend.length, 1);
    assert.equal(blend[0].actionData.lotes, 5); // min(floor(10/2), floor(10/1)) = 5
});

test('generarAccionesLegales incluye CUMPLIR_CONTRATO solo si hay stock suficiente', () => {
    const player = createPlayer({ inventario: { ...createPlayer().inventario, verde_A: 2 } });
    const context = createContext({
        player,
        contracts: [
            { id: 'c1', tipo: 'verde', grano: 'A', cantidadRequerida: 2, pago: 500, prestigio: 1 },
            { id: 'c2', tipo: 'verde', grano: 'A', cantidadRequerida: 10, pago: 5000, prestigio: 5 }
        ]
    });
    const acciones = bot.generarAccionesLegales(context);
    const contratos = acciones.filter((a) => a.actionType === 'CUMPLIR_CONTRATO').map((a) => a.actionData.contratoId);
    assert.deepEqual(contratos, ['c1']);
});

test('generarAccionesLegales excluye COMPRAR_SILO en el limite', () => {
    const player = createPlayer({ activos: { tostadoras: { A: false, B: false, E: false }, silos: 5 } });
    const context = createContext({ player });
    const acciones = bot.generarAccionesLegales(context);
    assert.equal(acciones.some((a) => a.actionType === 'COMPRAR_SILO'), false);
});

test('generarAccionesLegales siempre incluye PASAR_TURNO como red de seguridad', () => {
    const player = createPlayer({ dinero: 0 });
    const context = createContext({ player });
    const acciones = bot.generarAccionesLegales(context);
    assert.ok(acciones.some((a) => a.actionType === 'PASAR_TURNO'));
});

test('generarAccionesLegales sin PA: solo acciones 0-PA (PEDIR_PRESTAMO, venta gratis)', () => {
    const player = createPlayer({ paRestantes: 0 });
    const context = createContext({ player, ventaGratisPorTurno: 1 });
    const acciones = bot.generarAccionesLegales(context);
    // sin stock que vender -> solo queda el prestamo (0 PA, una vez por partida)
    assert.deepEqual(acciones.map((a) => a.actionType), ['PEDIR_PRESTAMO']);
});

test('generarAccionesLegales sin PA: no hay acciones si ya se pidio el prestamo y no hay stock', () => {
    const player = createPlayer({ paRestantes: 0, prestamoTomado: true });
    const context = createContext({ player, ventaGratisPorTurno: 1 });
    const acciones = bot.generarAccionesLegales(context);
    assert.deepEqual(acciones.map((a) => a.actionType), []);
});

test('generarAccionesLegales sin PA: la 1a venta del turno sigue disponible con stock', () => {
    const player = createPlayer({ paRestantes: 0, prestamoTomado: true, ventasGratisUsadas: 0,
        inventario: { ...createPlayer().inventario, verde_A: 4 } });
    const context = createContext({ player, ventaGratisPorTurno: 1 });
    const acciones = bot.generarAccionesLegales(context);
    assert.ok(acciones.some((a) => a.actionType === 'VENDER' && a.actionData.tipo === 'A'));
});

test('decidirAccion nivel muy_facil es determinista con la misma seed', () => {
    const context = createContext({ nivel: 'muy_facil', seed: 42 });
    const a1 = bot.decidirAccion(context);
    const a2 = bot.decidirAccion(context);
    assert.deepEqual(a1, a2);
});

test('decidirAccion nivel muy_facil devuelve null si no hay acciones legales', () => {
    // sin PA, con el prestamo ya pedido y sin stock que vender -> ninguna accion legal
    const player = createPlayer({ paRestantes: 0, prestamoTomado: true });
    const context = createContext({ player, nivel: 'muy_facil', seed: 1, ventaGratisPorTurno: 1 });
    assert.equal(bot.decidirAccion(context), null);
});

test('decidirAccion nivel muy_dificil prioriza CUMPLIR_CONTRATO sobre cualquier otra accion', () => {
    const player = createPlayer({ inventario: { ...createPlayer().inventario, verde_A: 5 } });
    const context = createContext({
        player,
        nivel: 'muy_dificil',
        contracts: [{ id: 'c1', tipo: 'verde', grano: 'A', cantidadRequerida: 5, pago: 1000, prestigio: 2 }]
    });
    const accion = bot.decidirAccion(context);
    assert.equal(accion.actionType, 'CUMPLIR_CONTRATO');
    assert.equal(accion.actionData.contratoId, 'c1');
});

test('decidirAccion nivel muy_dificil no compra tostadora sin stock verde de esa variedad', () => {
    const player = createPlayer({ dinero: 10000 });
    const context = createContext({ player, nivel: 'muy_dificil' });
    const accion = bot.decidirAccion(context);
    if (accion.actionType === 'COMPRAR_TOSTADORA') {
        assert.fail('no deberia comprar tostadora sin stock verde de esa variedad');
    }
});

test('decidirAccion nivel muy_dificil nunca elige una accion no legal', () => {
    const player = createPlayer({ dinero: 100, paRestantes: 2 });
    const context = createContext({ player, nivel: 'muy_dificil' });
    const legales = bot.generarAccionesLegales(context);
    const accion = bot.decidirAccion(context);
    assert.ok(legales.some((a) => a.actionType === accion.actionType && JSON.stringify(a.actionData) === JSON.stringify(accion.actionData)));
});

test('decidirAccion respeta partidaFinalizada devolviendo null', () => {
    const context = createContext({ nivel: 'muy_dificil', gameState: { partidaFinalizada: true } });
    assert.equal(bot.decidirAccion(context), null);
});

test('decidirAccion nivel facil planta la variedad mas barata, ignorando contratos', () => {
    const player = createPlayer({ inventario: { ...createPlayer().inventario, verde_A: 5 } });
    const context = createContext({
        player,
        nivel: 'facil',
        contracts: [{ id: 'c1', tipo: 'verde', grano: 'A', cantidadRequerida: 5, pago: 1000, prestigio: 2 }]
    });
    const accion = bot.decidirAccion(context);
    assert.equal(accion.actionType, 'PLANTAR');
    assert.equal(accion.actionData.tipo, 'A');
});

test('decidirAccion nivel facil vende si no puede plantar nada', () => {
    const player = createPlayer({ dinero: 0, inventario: { ...createPlayer().inventario, verde_B: 3 } });
    const context = createContext({ player, nivel: 'facil' });
    const accion = bot.decidirAccion(context);
    assert.equal(accion.actionType, 'VENDER');
    assert.equal(accion.actionData.tipo, 'B');
});

test('decidirAccion nivel medio prioriza contrato sobre venta', () => {
    const player = createPlayer({ inventario: { ...createPlayer().inventario, verde_A: 5 } });
    const context = createContext({
        player,
        nivel: 'medio',
        contracts: [{ id: 'c1', tipo: 'verde', grano: 'A', cantidadRequerida: 5, pago: 1000, prestigio: 2 }]
    });
    const accion = bot.decidirAccion(context);
    assert.equal(accion.actionType, 'CUMPLIR_CONTRATO');
});

test('decidirAccion nivel medio no vende por debajo del precio de emergencia si puede plantar', () => {
    const player = createPlayer({ inventario: { ...createPlayer().inventario, verde_A: 5 } });
    const context = createContext({
        player,
        nivel: 'medio',
        marketPrices: { A: 10, B: 220, E: 450 }
    });
    const accion = bot.decidirAccion(context);
    assert.notEqual(accion.actionType, 'VENDER');
});

test('decidirAccion nivel dificil nunca elige una accion no legal', () => {
    const player = createPlayer({ dinero: 100, paRestantes: 2 });
    const context = createContext({ player, nivel: 'dificil' });
    const legales = bot.generarAccionesLegales(context);
    const accion = bot.decidirAccion(context);
    assert.ok(legales.some((a) => a.actionType === accion.actionType && JSON.stringify(a.actionData) === JSON.stringify(accion.actionData)));
});

test('decidirAccion nivel dificil prioriza contratos igual que muy_dificil', () => {
    const player = createPlayer({ inventario: { ...createPlayer().inventario, verde_A: 5 } });
    const context = createContext({
        player,
        nivel: 'dificil',
        contracts: [{ id: 'c1', tipo: 'verde', grano: 'A', cantidadRequerida: 5, pago: 1000, prestigio: 2 }]
    });
    const accion = bot.decidirAccion(context);
    assert.equal(accion.actionType, 'CUMPLIR_CONTRATO');
});

test('decidirAccion nivel dificil nunca compra silo (a diferencia de muy_dificil)', () => {
    const player = createPlayer({
        dinero: 10000,
        almacenamiento: { capacidadBase: 20, capacidadTotal: 20 },
        inventario: { ...createPlayer().inventario, verde_A: 18 }
    });
    const context = createContext({ player, nivel: 'dificil' });
    const accion = bot.decidirAccion(context);
    assert.notEqual(accion.actionType, 'COMPRAR_SILO');
});

test('todos los niveles declarados en NIVELES producen una decision valida o null', () => {
    bot.NIVELES.forEach((nivel) => {
        const player = createPlayer({ inventario: { ...createPlayer().inventario, verde_A: 3 } });
        const context = createContext({ player, nivel, seed: 7 });
        const legales = bot.generarAccionesLegales(context);
        const accion = bot.decidirAccion(context);
        if (accion === null) {
            assert.equal(legales.length, 0, `nivel ${nivel} devolvio null con acciones legales disponibles`);
        } else {
            const esLegal = legales.some((a) => a.actionType === accion.actionType && JSON.stringify(a.actionData) === JSON.stringify(accion.actionData));
            assert.ok(esLegal, `nivel ${nivel} eligio una accion no legal: ${JSON.stringify(accion)}`);
        }
    });
});

// ===================================
// Oxigeno economico (recalibracion sept. 2026)
// ===================================

test('candidatasPedirPrestamo aparece solo si no se ha tomado', () => {
    const sinPrestamo = createContext({ player: createPlayer({ prestamoTomado: false }) });
    assert.ok(bot.generarAccionesLegales(sinPrestamo).some((a) => a.actionType === 'PEDIR_PRESTAMO'));

    const conPrestamo = createContext({ player: createPlayer({ prestamoTomado: true }) });
    assert.ok(!bot.generarAccionesLegales(conPrestamo).some((a) => a.actionType === 'PEDIR_PRESTAMO'));
});

test('el bot (dificil/muy_dificil) NO pide prestamo cuando va holgado de dinero', () => {
    ['dificil', 'muy_dificil'].forEach((nivel) => {
        const player = createPlayer({ dinero: 6000, inventario: { ...createPlayer().inventario, verde_A: 5 } });
        const context = createContext({ player, nivel });
        const accion = bot.decidirAccion(context);
        assert.notEqual(accion.actionType, 'PEDIR_PRESTAMO', `nivel ${nivel} pidio prestamo con 6000€`);
    });
});

test('el bot (dificil/muy_dificil) pide prestamo cuando va sin caja', () => {
    ['dificil', 'muy_dificil'].forEach((nivel) => {
        const player = createPlayer({ dinero: 200, paRestantes: 3 });
        const context = createContext({ player, nivel });
        const accion = bot.decidirAccion(context);
        assert.equal(accion.actionType, 'PEDIR_PRESTAMO', `nivel ${nivel} no pidio prestamo con 200€`);
    });
});

test('el bot genera candidata de PROCESAR con la tostadora del rival cuando no tiene la propia', () => {
    const bot0 = createPlayer({ inventario: { ...createPlayer().inventario, verde_A: 10 } });
    const rival = createPlayer();
    rival.activos.tostadoras.A = true;
    const context = createContext({
        player: bot0, players: [bot0, rival], playerIndex: 0, nivel: 'muy_dificil'
    });
    const procesar = bot.generarAccionesLegales(context)
        .filter((a) => a.actionType === 'PROCESAR_CAFE' && a.actionData.tipoGrano === 'A');
    assert.ok(procesar.length > 0, 'no genero candidata de procesar con tostadora ajena');
    assert.ok(procesar.every((c) => c.alquilaTostadora === true));
    // el coste incluye la tarifa de alquiler (Robusta+artesanal: 350€): capacidad 10 (verde_A) * 35 + tarifa
    const artesanal = procesar.find((c) => c.actionData.tipoProceso === 'TOSTADO_ARTESANAL');
    assert.equal(artesanal.coste, 10 * 35 + 350);
});

test('candidatasVender marca la 1a venta del turno como gratis', () => {
    const player = createPlayer({ ventasGratisUsadas: 0, inventario: { ...createPlayer().inventario, verde_A: 4 } });
    const context = createContext({ player });
    const venta = bot.generarAccionesLegales(context).find((a) => a.actionType === 'VENDER' && a.actionData.tipo === 'A');
    assert.equal(venta.ventaGratis, true);

    const player2 = createPlayer({ ventasGratisUsadas: 1, inventario: { ...createPlayer().inventario, verde_A: 4 } });
    const context2 = createContext({ player: player2 });
    const venta2 = bot.generarAccionesLegales(context2).find((a) => a.actionType === 'VENDER' && a.actionData.tipo === 'A');
    assert.equal(venta2.ventaGratis, false);
});
