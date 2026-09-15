const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../rules.js');

const varieties = {
    A: { costePlantacion: 500 },
    B: { costePlantacion: 1000 },
    E: { costePlantacion: 3000 },
    M: { costePlantacion: null, precioVentaEmergencia: 260 }
};

const processes = {
    TOSTADO_ARTESANAL: { costeProcesado: 35, loteEntrada: 5, loteSalida: 4 },
    TOSTADO_INDUSTRIAL: { costeProcesado: 30, loteEntrada: 10, loteSalida: 9, lotesMaximos: 2 },
    BLEND_CASA: { esBlend: true, granosEntrada: { A: 2, B: 1 }, loteEntradaTotal: 3, loteSalida: 3, costeProcesado: 20 }
};

const roasterCosts = {
    A: 1500,
    B: 2000,
    E: 2500
};

const infraestructuraConfig = {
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
            tostadoras: { A: false, B: false, E: false }
        },
        contratosCompletados: 0,
        dinero: 5000,
        inventario: {
            tostado_artesanal_A: 0,
            tostado_artesanal_B: 0,
            tostado_artesanal_E: 0,
            tostado_industrial_A: 0,
            tostado_industrial_B: 0,
            tostado_industrial_E: 0,
            verde_A: 0,
            verde_B: 0,
            verde_E: 0
        },
        paRestantes: 3,
        puntosVictoria: 0,
        ...overrides
    };
}

const investigacionVariedadesConfig = {
    coste: 1200,
    paRequeridos: 1,
    mejoras: [
        { id: 'robusta_saco', variedad: 'A', campo: 'produccionSacos', delta: 1 },
        { id: 'arabica_rapida', variedad: 'B', campo: 'tiempoCrecimiento', delta: -1, unico: true }
    ]
};

const mejorasInfraestructuraConfig = {
    paRequeridos: 1,
    mejoras: [
        { id: 'silo_capacidad', familia: 'silos', coste: 1500, repetible: true, efecto: { infra: { capacidadPorSilo: 3 } } },
        { id: 'cafeteria_plus', familia: 'losetas', coste: 1800, unico: true, requiereLoseta: 'CAFETERIA', efecto: { infra: { CAFETERIA: { bonoVentaVerdePorSaco: 15 } } } }
    ]
};

function createContext(overrides = {}) {
    return {
        contracts: [],
        gameState: {
            jugadorInicial: 0,
            partidaFinalizada: false,
            partidaIniciada: true
        },
        almacenamientoConfig: { limiteSilos: 5, costeSilo: 2500 },
        infraestructuraConfig,
        investigacionVariedadesConfig,
        mejorasInfraestructuraConfig,
        isHost: true,
        playerIndex: 0,
        players: [createPlayer(), createPlayer()],
        processes,
        roasterCosts,
        varieties,
        ...overrides
    };
}

test('valida ventas usando las claves reales del inventario', () => {
    const players = [
        createPlayer({ inventario: { verde_A: 3 } }),
        createPlayer()
    ];
    const context = createContext({ players });

    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 2 }, context), true);
    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 4 }, context), false);
    // sin categoria -> se asume 'verde' (retrocompatible)
    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 3 }, context), true);
});

test('valida venta de cafe tostado al mercado (categoria en actionData)', () => {
    const player = createPlayer({ inventario: { tostado_artesanal_A: 4, tostado_industrial_B: 0, verde_A: 0 } });
    const ctx = createContext({ players: [player, createPlayer()] });

    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 4, categoria: 'tostado_artesanal' }, ctx), true);
    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 5, categoria: 'tostado_artesanal' }, ctx), false);
    // sin stock de industrial
    assert.equal(rules.validateAction('VENDER', { tipo: 'B', cantidad: 1, categoria: 'tostado_industrial' }, ctx), false);
    // el Blend no se tuesta
    assert.equal(rules.validateAction('VENDER', { tipo: 'M', cantidad: 1, categoria: 'tostado_artesanal' }, ctx), false);
    // categoria inexistente
    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 1, categoria: 'basura' }, ctx), false);
});

test('valida tostadoras usando activos.tostadoras y costes reales', () => {
    const player = createPlayer({
        activos: { tostadoras: { A: false, B: true, E: false } },
        dinero: 2100
    });
    const context = createContext({ players: [player, createPlayer()] });

    assert.equal(rules.validateAction('COMPRAR_TOSTADORA', { tipo: 'A' }, context), true);
    assert.equal(rules.validateAction('COMPRAR_TOSTADORA', { tipo: 'B' }, context), false);
    assert.equal(rules.validateAction('COMPRAR_TOSTADORA', { tipo: 'E' }, context), false);
});

test('valida procesado con capacidad, stock y dinero', () => {
    const player = createPlayer({
        activos: { tostadoras: { A: true, B: false, E: false } },
        dinero: 1000,
        inventario: { verde_A: 25 }
    });
    const context = createContext({ players: [player, createPlayer()] });

    // loteEntrada 10, lotesMaximos 2 -> tope de 20 sacos aunque haya 25 en stock
    assert.equal(
        rules.validateAction(
            'PROCESAR_CAFE',
            { tipoGrano: 'A', tipoProceso: 'TOSTADO_INDUSTRIAL', cantidad: 20 },
            context
        ),
        true
    );

    assert.equal(
        rules.validateAction(
            'PROCESAR_CAFE',
            { tipoGrano: 'A', tipoProceso: 'TOSTADO_INDUSTRIAL', cantidad: 25 },
            context
        ),
        false
    );

    // cantidad que no es multiplo exacto del lote de entrada tambien es invalida
    assert.equal(
        rules.validateAction(
            'PROCESAR_CAFE',
            { tipoGrano: 'A', tipoProceso: 'TOSTADO_INDUSTRIAL', cantidad: 15 },
            context
        ),
        false
    );
});

test('valida construccion de losetas por dinero, casilla libre y limite de losetas', () => {
    const grid = Array(9).fill(null);
    const player = createPlayer({
        dinero: 8000,
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid } }
    });
    const context = createContext({ players: [player, createPlayer()] });

    // Casilla libre, dinero suficiente -> valido
    assert.equal(
        rules.validateAction('CONSTRUIR_LOSETA', { tipo: 'CAFETERIA', casilla: 0 }, context),
        true
    );

    // Dinero insuficiente para el Centro de Procesamiento (6000€) con solo 5000€
    const playerPobre = createPlayer({
        dinero: 5000,
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid: Array(9).fill(null) } }
    });
    assert.equal(
        rules.validateAction(
            'CONSTRUIR_LOSETA',
            { tipo: 'CENTRO_PROCESAMIENTO', casilla: 0 },
            createContext({ players: [playerPobre, createPlayer()] })
        ),
        false
    );

    // Casilla ya ocupada -> invalido
    const gridOcupado = Array(9).fill(null);
    gridOcupado[0] = 'CAFETERIA';
    const playerConLoseta = createPlayer({
        dinero: 8000,
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid: gridOcupado } }
    });
    assert.equal(
        rules.validateAction(
            'CONSTRUIR_LOSETA',
            { tipo: 'ALMACEN_AMPLIADO', casilla: 0 },
            createContext({ players: [playerConLoseta, createPlayer()] })
        ),
        false
    );

    // Con 3 losetas construidas y limite 4, la 4a es valida
    const grid3 = Array(9).fill(null);
    grid3[0] = 'CAFETERIA';
    grid3[1] = 'ALMACEN_AMPLIADO';
    grid3[2] = 'CENTRO_PROCESAMIENTO';
    const player3 = createPlayer({
        dinero: 8000,
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid: grid3 } }
    });
    assert.equal(
        rules.validateAction(
            'CONSTRUIR_LOSETA',
            { tipo: 'CAFETERIA', casilla: 3 },
            createContext({ players: [player3, createPlayer()] })
        ),
        true
    );

    // Limite de 4 losetas alcanzado -> invalido aunque la casilla este libre
    const gridLleno = Array(9).fill(null);
    gridLleno[0] = 'CAFETERIA';
    gridLleno[1] = 'ALMACEN_AMPLIADO';
    gridLleno[2] = 'CENTRO_PROCESAMIENTO';
    gridLleno[3] = 'CAFETERIA';
    const playerLleno = createPlayer({
        dinero: 8000,
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid: gridLleno } }
    });
    assert.equal(
        rules.validateAction(
            'CONSTRUIR_LOSETA',
            { tipo: 'CENTRO_PROCESAMIENTO', casilla: 4 },
            createContext({ players: [playerLleno, createPlayer()] })
        ),
        false
    );
});

test('valida INVESTIGAR_VARIEDAD: requiere LABORATORIO, dinero y respeta las mejoras unicas', () => {
    const gridConLab = Array(9).fill(null); gridConLab[0] = 'LABORATORIO';
    const player = createPlayer({
        dinero: 5000,
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid: gridConLab } },
        mejoras: { variedades: {}, hechas: {} }
    });
    const context = createContext({ players: [player, createPlayer()] });

    assert.equal(rules.validateAction('INVESTIGAR_VARIEDAD', { mejoraId: 'robusta_saco' }, context), true);

    // sin laboratorio -> invalido
    const sinLab = createPlayer({ dinero: 5000, mejoras: { variedades: {}, hechas: {} } });
    assert.equal(
        rules.validateAction('INVESTIGAR_VARIEDAD', { mejoraId: 'robusta_saco' },
            createContext({ players: [sinLab, createPlayer()] })),
        false
    );

    // mejora unica ya investigada -> invalido
    const conUnica = createPlayer({
        dinero: 5000,
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid: gridConLab } },
        mejoras: { variedades: {}, hechas: { arabica_rapida: 1 } }
    });
    assert.equal(
        rules.validateAction('INVESTIGAR_VARIEDAD', { mejoraId: 'arabica_rapida' },
            createContext({ players: [conUnica, createPlayer()] })),
        false
    );
});

test('valida MEJORAR_INFRAESTRUCTURA: requiere TALLER y la loseta base para las *_plus', () => {
    const gridTaller = Array(9).fill(null); gridTaller[0] = 'TALLER';
    const player = createPlayer({
        dinero: 5000,
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid: gridTaller } },
        mejoras: { infra: {}, hechas: {} }
    });
    const ctx = createContext({ players: [player, createPlayer()] });
    assert.equal(rules.validateAction('MEJORAR_INFRAESTRUCTURA', { mejoraId: 'silo_capacidad' }, ctx), true);
    // cafeteria_plus necesita la loseta CAFETERIA
    assert.equal(rules.validateAction('MEJORAR_INFRAESTRUCTURA', { mejoraId: 'cafeteria_plus' }, ctx), false);

    const gridTallerCafe = Array(9).fill(null); gridTallerCafe[0] = 'TALLER'; gridTallerCafe[1] = 'CAFETERIA';
    const player2 = createPlayer({
        dinero: 5000,
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid: gridTallerCafe } },
        mejoras: { infra: {}, hechas: {} }
    });
    assert.equal(
        rules.validateAction('MEJORAR_INFRAESTRUCTURA', { mejoraId: 'cafeteria_plus' },
            createContext({ players: [player2, createPlayer()] })),
        true
    );
});

test('COMPRAR_SILO usa el limite ampliado por la mejora del Taller', () => {
    const grid = Array(9).fill(null); grid[0] = 'TALLER';
    const player = createPlayer({
        dinero: 5000,
        activos: { tostadoras: { A: false, B: false, E: false }, silos: 5, infraestructura: { grid } },
        mejoras: { infra: { limiteSilos: 2 }, hechas: {} }
    });
    assert.equal(
        rules.validateAction('COMPRAR_SILO', {}, createContext({ players: [player, createPlayer()] })),
        true
    );
});

test('valida MEZCLAR_BLEND: requiere LABORATORIO + blendDesbloqueado + stock de ambos granos', () => {
    const grid = Array(9).fill(null); grid[0] = 'LABORATORIO';
    const player = createPlayer({
        dinero: 5000,
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid } },
        mejoras: { blendDesbloqueado: true, hechas: {}, variedades: {} },
        inventario: { verde_A: 6, verde_B: 3, verde_E: 0, verde_M: 0 }
    });
    const ctx = createContext({ players: [player, createPlayer()] });
    assert.equal(rules.validateAction('MEZCLAR_BLEND', { lotes: 3 }, ctx), true);
    // 4 lotes necesitan 8 verde_A, solo hay 6
    assert.equal(rules.validateAction('MEZCLAR_BLEND', { lotes: 4 }, ctx), false);

    // sin blendDesbloqueado
    const sinBlend = createPlayer({
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid } },
        mejoras: { blendDesbloqueado: false, hechas: {}, variedades: {} },
        inventario: { verde_A: 6, verde_B: 3 }
    });
    assert.equal(
        rules.validateAction('MEZCLAR_BLEND', { lotes: 1 }, createContext({ players: [sinBlend, createPlayer()] })),
        false
    );
});

test('valida PLANTAR rechaza el BLEND (costePlantacion null)', () => {
    const player = createPlayer({ dinero: 99999 });
    const ctx = createContext({ players: [player, createPlayer()] });
    assert.equal(rules.validateAction('PLANTAR', { tipo: 'M' }, ctx), false);
    assert.equal(rules.validateAction('PLANTAR', { tipo: 'A' }, ctx), true);
});

test('getGridVecinos calcula vecinos ortogonales en una cuadricula 3x3', () => {
    // Casilla 0 (esquina superior izquierda): solo vecinos derecha (1) y abajo (3)
    assert.deepEqual(rules.getGridVecinos(0, 3).sort(), [1, 3]);
    // Casilla 4 (centro): 4 vecinos ortogonales
    assert.deepEqual(rules.getGridVecinos(4, 3).sort(), [1, 3, 5, 7]);
    // Casilla 8 (esquina inferior derecha): solo vecinos arriba (5) e izquierda (7)
    assert.deepEqual(rules.getGridVecinos(8, 3).sort(), [5, 7]);
});

test('solo deja iniciar ronda al jugador inicial cuando todos acabaron', () => {
    const players = [
        createPlayer({ paRestantes: 0 }),
        createPlayer({ paRestantes: 0 })
    ];
    const gameState = {
        jugadorInicial: 1,
        partidaFinalizada: false,
        partidaIniciada: true
    };

    assert.equal(rules.validateAction('INICIAR_RONDA', {}, createContext({
        gameState,
        isHost: false,
        playerIndex: 1,
        players
    })), true);

    assert.equal(rules.validateAction('INICIAR_RONDA', {}, createContext({
        gameState,
        isHost: true,
        playerIndex: 0,
        players
    })), false);
});

test('detecta si todos los jugadores terminaron la ronda', () => {
    assert.equal(rules.canStartNextRound([
        createPlayer({ paRestantes: 0 }),
        createPlayer({ paRestantes: 0 })
    ]), true);

    assert.equal(rules.canStartNextRound([
        createPlayer({ paRestantes: 1 }),
        createPlayer({ paRestantes: 0 })
    ]), false);
});

test('construye la clave de inventario compartida', () => {
    assert.equal(rules.getInventoryKey('verde', 'A'), 'verde_A');
    assert.equal(rules.getInventoryKey('tostado_artesanal', 'E'), 'tostado_artesanal_E');
});

// ===================================
// Oxigeno economico (recalibracion sept. 2026)
// ===================================

test('valida PEDIR_PRESTAMO: una vez si, dos veces no; no requiere PA', () => {
    const player = createPlayer({ prestamoTomado: false, paRestantes: 0 });
    const ctx = createContext({ players: [player, createPlayer()] });
    assert.equal(rules.validateAction('PEDIR_PRESTAMO', {}, ctx), true);

    const yaTomado = createContext({ players: [createPlayer({ prestamoTomado: true }), createPlayer()] });
    assert.equal(rules.validateAction('PEDIR_PRESTAMO', {}, yaTomado), false);
});

test('valida venta gratuita con 0 PA (ventasGratisUsadas en el player)', () => {
    const conStock = { inventario: { verde_A: 3, verde_B: 0, verde_E: 0 }, paRestantes: 0 };
    const ctxGratis = createContext({
        players: [createPlayer({ ...conStock, ventasGratisUsadas: 0 }), createPlayer()],
        ventaGratisPorTurno: 1
    });
    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 3, categoria: 'verde' }, ctxGratis), true);

    const ctxYaVendio = createContext({
        players: [createPlayer({ ...conStock, ventasGratisUsadas: 1 }), createPlayer()],
        ventaGratisPorTurno: 1
    });
    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 3, categoria: 'verde' }, ctxYaVendio), false);
});

test('valida PROCESAR_CAFE alquilando la tostadora del rival', () => {
    const bot0 = createPlayer({ inventario: { verde_A: 10, verde_B: 0, verde_E: 0 } });
    const rival = createPlayer({ activos: { tostadoras: { A: true, B: false, E: false } } });
    const ctx = createContext({
        players: [bot0, rival],
        alquilerConfig: {
            tostadora: {
                A: { TOSTADO_INDUSTRIAL: 250, TOSTADO_ARTESANAL: 350 },
                B: { TOSTADO_INDUSTRIAL: 350, TOSTADO_ARTESANAL: 500 },
                E: { TOSTADO_INDUSTRIAL: 450, TOSTADO_ARTESANAL: 600 }
            },
            cafeteria: 150
        }
    });
    assert.equal(
        rules.validateAction('PROCESAR_CAFE', { tipoGrano: 'A', tipoProceso: 'TOSTADO_ARTESANAL', cantidad: 10 }, ctx),
        true
    );
    // sin rival con tostadora -> ilegal
    const ctxSolo = createContext({ players: [bot0, createPlayer()] });
    assert.equal(
        rules.validateAction('PROCESAR_CAFE', { tipoGrano: 'A', tipoProceso: 'TOSTADO_ARTESANAL', cantidad: 10 }, ctxSolo),
        false
    );
});
