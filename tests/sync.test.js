const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../rules.js');
const GameSync = require('../sync.js');

function createPlayer(overrides = {}) {
    return {
        activos: {
            tostadoras: { A: false, B: false, E: false },
            silos: 0,
            infraestructura: { grid: Array(9).fill(null) }
        },
        dinero: 5000,
        inventario: {
            verde_A: 0,
            verde_B: 0,
            verde_E: 0
        },
        parcelas: [],
        paRestantes: 3,
        puntosVictoria: 0,
        ...overrides
    };
}

test('el checksum cambia si diverge el inventario aunque el resto del estado coincida', () => {
    const gameSync = new GameSync(null);
    const gameState = { jugadorActual: 0, rondaActual: 1 };

    const jugadoresLocal = [createPlayer({ inventario: { verde_A: 3, verde_B: 0, verde_E: 0 } }), createPlayer()];
    const jugadoresRemoto = [createPlayer({ inventario: { verde_A: 5, verde_B: 0, verde_E: 0 } }), createPlayer()];

    const checksumLocal = gameSync.generateChecksum(gameState, jugadoresLocal);
    const checksumRemoto = gameSync.generateChecksum(gameState, jugadoresRemoto);

    assert.notEqual(checksumLocal, checksumRemoto);
});

test('el checksum cambia si diverge el dinero o los activos aunque PA/PV/ronda coincidan', () => {
    const gameSync = new GameSync(null);
    const gameState = { jugadorActual: 0, rondaActual: 2 };

    const base = [createPlayer(), createPlayer()];
    const conMenosDinero = [createPlayer({ dinero: 4000 }), createPlayer()];
    const conTostadora = [createPlayer({ activos: { tostadoras: { A: true, B: false, E: false }, silos: 0, infraestructura: { grid: Array(9).fill(null) } } }), createPlayer()];

    const checksumBase = gameSync.generateChecksum(gameState, base);
    assert.notEqual(checksumBase, gameSync.generateChecksum(gameState, conMenosDinero));
    assert.notEqual(checksumBase, gameSync.generateChecksum(gameState, conTostadora));
});

test('el checksum cambia si divergen las mejoras o la capacidad de almacen de un jugador', () => {
    const gameSync = new GameSync(null);
    const gameState = { jugadorActual: 0, rondaActual: 3 };

    const base = [createPlayer(), createPlayer()];
    const conMejora = [createPlayer({ mejoras: { variedades: { A: { produccionSacos: 1 } } } }), createPlayer()];
    const conMasCapacidad = [createPlayer({ almacenamiento: { capacidadBase: 20, capacidadTotal: 38 } }), createPlayer()];

    const checksumBase = gameSync.generateChecksum(gameState, base);
    assert.notEqual(checksumBase, gameSync.generateChecksum(gameState, conMejora));
    assert.notEqual(checksumBase, gameSync.generateChecksum(gameState, conMasCapacidad));
});

test('verifyChecksum detecta una desincronizacion de inventario contra el estado global', () => {
    const gameState = { jugadorActual: 0, rondaActual: 1 };
    const jugadoresLocal = [createPlayer({ inventario: { verde_A: 3, verde_B: 0, verde_E: 0 } }), createPlayer()];
    const jugadoresRemoto = [createPlayer({ inventario: { verde_A: 5, verde_B: 0, verde_E: 0 } }), createPlayer()];

    global.gameState = gameState;
    global.jugadores = jugadoresLocal;

    try {
        const gameSync = new GameSync(null);
        const checksumRemoto = gameSync.generateChecksum(gameState, jugadoresRemoto);

        assert.equal(gameSync.verifyChecksum(checksumRemoto), false);
        assert.equal(gameSync.verifyChecksum(gameSync.generateChecksum(gameState, jugadoresLocal)), true);
    } finally {
        delete global.gameState;
        delete global.jugadores;
    }
});

test('validateAction rechaza una accion recibida que no cumple las reglas reales', () => {
    global.rules = rules;
    global.gameState = { jugadorInicial: 0, partidaFinalizada: false, partidaIniciada: true };
    global.jugadores = [createPlayer({ inventario: { verde_A: 2, verde_B: 0, verde_E: 0 } }), createPlayer()];
    global.contratosDisponibles = [];

    try {
        const gameSync = new GameSync({ isHost: true });

        assert.equal(
            gameSync.validateAction('VENDER', { tipo: 'A', cantidad: 10 }, 0, false),
            false,
            'no deberia poder vender mas stock del que tiene'
        );

        assert.equal(
            gameSync.validateAction('VENDER', { tipo: 'A', cantidad: 2 }, 0, false),
            true,
            'una venta valida dentro del stock disponible debe aceptarse'
        );
    } finally {
        delete global.rules;
        delete global.gameState;
        delete global.jugadores;
        delete global.contratosDisponibles;
    }
});
