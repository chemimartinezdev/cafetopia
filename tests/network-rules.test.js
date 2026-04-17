const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../rules.js');

const varieties = {
    A: { costePlantacion: 500 },
    B: { costePlantacion: 1000 },
    E: { costePlantacion: 3000 }
};

const processes = {
    TOSTADO_ARTESANAL: { costeProcesado: 35 },
    TOSTADO_INDUSTRIAL: { capacidadMaxima: 10, costeProcesado: 30 }
};

const roasterCosts = {
    A: 1500,
    B: 2000,
    E: 2500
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
