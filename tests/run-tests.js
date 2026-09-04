const assert = require('node:assert/strict');
const rules = require('../rules.js');

let failures = 0;

function run(name, fn) {
    try {
        fn();
        console.log(`PASS ${name}`);
    } catch (error) {
        failures += 1;
        console.error(`FAIL ${name}`);
        console.error(error.stack);
    }
}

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

function createContext(overrides = {}) {
    return {
        contracts: [],
        gameState: {
            jugadorInicial: 0,
            partidaFinalizada: false,
            partidaIniciada: true
        },
        isHost: true,
        playerIndex: 0,
        players: [createPlayer(), createPlayer()],
        processes: {
            TOSTADO_ARTESANAL: { costeProcesado: 35, loteEntrada: 5, loteSalida: 4 },
            TOSTADO_INDUSTRIAL: { costeProcesado: 30, loteEntrada: 10, loteSalida: 9, lotesMaximos: 2 }
        },
        roasterCosts: {
            A: 1500,
            B: 2000,
            E: 2500
        },
        varieties: {
            A: { costePlantacion: 500 },
            B: { costePlantacion: 1000 },
            E: { costePlantacion: 3000 }
        },
        ...overrides
    };
}

run('computeMarketPrice combina oferta, ronda, competencia y evento', () => {
    const precio = rules.computeMarketPrice({
        basePrice: 100,
        stockTotal: 2,
        round: 1,
        playersWithStock: 1,
        eventFactor: 1,
        variety: 'A'
    });
    assert.equal(precio, 121);
});

run('getRoundFactor sube en rondas 5 y 8', () => {
    assert.equal(rules.getRoundFactor(4), 1.0);
    assert.equal(rules.getRoundFactor(5), 1.1);
    assert.equal(rules.getRoundFactor(8), 1.2);
});

run('getCompetitionFactor penaliza si ambos tienen stock', () => {
    assert.equal(rules.getCompetitionFactor(2), 0.95);
    assert.equal(rules.getCompetitionFactor(1), 1.05);
});

run('getOfferFactor reduce con stock alto', () => {
    assert.equal(rules.getOfferFactor('E', 10), 0.7);
});

run('computeMarketPrice aplica factor de evento', () => {
    const precio = rules.computeMarketPrice({
        basePrice: 100,
        stockTotal: 4,
        round: 1,
        playersWithStock: 2,
        eventFactor: 1.4,
        variety: 'A'
    });
    assert.equal(precio, 153);
});

run('computeMarketPrice no baja de 1', () => {
    const precio = rules.computeMarketPrice({
        basePrice: 1,
        stockTotal: 100,
        round: 1,
        playersWithStock: 2,
        eventFactor: 0,
        variety: 'E'
    });
    assert.equal(precio, 1);
});

run('evaluateGameEnd finaliza solo al acabar la ronda maxRounds', () => {
    const players = [
        { puntosVictoria: 20, contratosCompletados: 0, dinero: 1000 },
        { puntosVictoria: 0, contratosCompletados: 0, dinero: 1000 }
    ];
    assert.equal(rules.evaluateGameEnd({ round: 8, maxRounds: 8, players }).finaliza, true);
    assert.equal(rules.evaluateGameEnd({ round: 8, maxRounds: 8, players }).motivo, 'ronda');
    // antes de la ronda 8 no finaliza aunque un jugador tenga muchos PV/contratos
    assert.equal(rules.evaluateGameEnd({ round: 5, maxRounds: 8, players }).finaliza, false);
});

run('determineWinner gana el de mas dinero, luego contratos', () => {
    // mas dinero gana aunque tenga menos PV
    const g1 = rules.determineWinner([
        { nombre: 'A', puntosVictoria: 2, dinero: 5000, contratosCompletados: 1 },
        { nombre: 'B', puntosVictoria: 30, dinero: 3000, contratosCompletados: 8 }
    ]);
    assert.equal(g1.nombre, 'A');
    // empate en dinero -> mas contratos
    const g2 = rules.determineWinner([
        { nombre: 'A', dinero: 4000, contratosCompletados: 2 },
        { nombre: 'B', dinero: 4000, contratosCompletados: 6 }
    ]);
    assert.equal(g2.nombre, 'B');
});

run('validateAction vende usando claves reales de inventario', () => {
    const players = [
        createPlayer({ inventario: { verde_A: 3 } }),
        createPlayer()
    ];
    const context = createContext({ players });
    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 2 }, context), true);
    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 4 }, context), false);
});

run('validateAction compra tostadoras usando activos.tostadoras y costes reales', () => {
    const player = createPlayer({
        activos: { tostadoras: { A: false, B: true, E: false } },
        dinero: 2100
    });
    const context = createContext({ players: [player, createPlayer()] });

    assert.equal(rules.validateAction('COMPRAR_TOSTADORA', { tipo: 'A' }, context), true);
    assert.equal(rules.validateAction('COMPRAR_TOSTADORA', { tipo: 'B' }, context), false);
    assert.equal(rules.validateAction('COMPRAR_TOSTADORA', { tipo: 'E' }, context), false);
});

run('validateAction procesa cafe con capacidad, stock y dinero', () => {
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
});

run('validateAction solo deja iniciar ronda al jugador inicial cuando todos acabaron', () => {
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

run('canStartNextRound detecta cuando todos terminaron', () => {
    assert.equal(rules.canStartNextRound([
        createPlayer({ paRestantes: 0 }),
        createPlayer({ paRestantes: 0 })
    ]), true);

    assert.equal(rules.canStartNextRound([
        createPlayer({ paRestantes: 1 }),
        createPlayer({ paRestantes: 0 })
    ]), false);
});

run('getInventoryKey construye claves compartidas', () => {
    assert.equal(rules.getInventoryKey('verde', 'A'), 'verde_A');
    assert.equal(rules.getInventoryKey('tostado_artesanal', 'E'), 'tostado_artesanal_E');
});

run('oxigeno: PEDIR_PRESTAMO legal sin PA una sola vez', () => {
    const conStock = createContext({
        players: [createPlayer({ paRestantes: 0, prestamoTomado: false }), createPlayer()],
        ventaGratisPorTurno: 1
    });
    assert.equal(rules.validateAction('PEDIR_PRESTAMO', {}, conStock), true);

    const yaTomado = createContext({
        players: [createPlayer({ paRestantes: 0, prestamoTomado: true }), createPlayer()]
    });
    assert.equal(rules.validateAction('PEDIR_PRESTAMO', {}, yaTomado), false);
});

run('oxigeno: 1a venta del turno legal con 0 PA, la 2a no', () => {
    const base = { inventario: { verde_A: 3 }, paRestantes: 0 };
    const gratis = createContext({
        players: [createPlayer({ ...base, ventasGratisUsadas: 0 }), createPlayer()],
        ventaGratisPorTurno: 1
    });
    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 3, categoria: 'verde' }, gratis), true);

    const yaVendio = createContext({
        players: [createPlayer({ ...base, ventasGratisUsadas: 1 }), createPlayer()],
        ventaGratisPorTurno: 1
    });
    assert.equal(rules.validateAction('VENDER', { tipo: 'A', cantidad: 3, categoria: 'verde' }, yaVendio), false);
});

run('oxigeno: liquidarPrestamos resta la devolucion solo a quien lo tomo', () => {
    const players = [{ dinero: 10000, prestamoTomado: true }, { dinero: 9000, prestamoTomado: false }];
    rules.liquidarPrestamos(players, { importe: 3000, devolucion: 3600 });
    assert.equal(players[0].dinero, 6400);
    assert.equal(players[1].dinero, 9000);
});

if (failures > 0) {
    console.error(`\n${failures} test(s) failed`);
    process.exit(1);
}

console.log('\nAll tests passed');
