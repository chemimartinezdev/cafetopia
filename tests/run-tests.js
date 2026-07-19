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
            TOSTADO_ARTESANAL: { costeProcesado: 35 },
            TOSTADO_INDUSTRIAL: { capacidadMaxima: 10, costeProcesado: 30 }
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

run('getEffectiveYield aplica modificador industrial', () => {
    assert.equal(rules.getEffectiveYield(1.25, true, 0.5), 1);
    assert.equal(rules.getEffectiveYield(1.0, false, 0.5), 1.0);
});

run('getEffectiveYield siempre devuelve un entero', () => {
    assert.equal(rules.getEffectiveYield(3, true, 0.5), 2);
    assert.equal(Number.isInteger(rules.getEffectiveYield(3, true, 0.5)), true);
    assert.equal(Number.isInteger(rules.getEffectiveYield(7, true, 0.5)), true);
    assert.equal(Number.isInteger(rules.getEffectiveYield(5, true, 1.15)), true);
});

run('evaluateGameEnd finaliza por ronda si se cumple PV o contratos', () => {
    const resultado = rules.evaluateGameEnd({
        round: 8,
        maxRounds: 8,
        targetPV: 20,
        targetContracts: 8,
        players: [
            { puntosVictoria: 20, contratosCompletados: 0, dinero: 1000 },
            { puntosVictoria: 0, contratosCompletados: 0, dinero: 1000 }
        ]
    });
    assert.equal(resultado.finaliza, true);
    assert.equal(resultado.motivo, 'ronda');
});

run('evaluateGameEnd finaliza por doble condicion sin esperar a ronda', () => {
    const resultado = rules.evaluateGameEnd({
        round: 3,
        maxRounds: 8,
        targetPV: 20,
        targetContracts: 8,
        players: [
            { puntosVictoria: 20, contratosCompletados: 8, dinero: 1000 },
            { puntosVictoria: 0, contratosCompletados: 0, dinero: 1000 }
        ]
    });
    assert.equal(resultado.finaliza, true);
    assert.equal(resultado.motivo, 'doble');
    assert.equal(resultado.jugadorDobleIndex, 0);
});

run('determineWinner desempata por dinero y luego contratos', () => {
    const ganador = rules.determineWinner([
        { nombre: 'A', puntosVictoria: 10, dinero: 2000, contratosCompletados: 1 },
        { nombre: 'B', puntosVictoria: 10, dinero: 1500, contratosCompletados: 5 }
    ]);
    assert.equal(ganador.nombre, 'A');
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
        dinero: 500,
        inventario: { verde_A: 12 }
    });
    const context = createContext({ players: [player, createPlayer()] });

    assert.equal(
        rules.validateAction(
            'PROCESAR_CAFE',
            { tipoGrano: 'A', tipoProceso: 'TOSTADO_INDUSTRIAL', cantidad: 10 },
            context
        ),
        true
    );

    assert.equal(
        rules.validateAction(
            'PROCESAR_CAFE',
            { tipoGrano: 'A', tipoProceso: 'TOSTADO_INDUSTRIAL', cantidad: 11 },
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

if (failures > 0) {
    console.error(`\n${failures} test(s) failed`);
    process.exit(1);
}

console.log('\nAll tests passed');
