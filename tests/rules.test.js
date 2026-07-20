const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../rules.js');

const {
    computeMarketPrice,
    determineWinner,
    evaluateGameEnd,
    getCompetitionFactor,
    getMarketMultiplier,
    getMarketTrack,
    getMarketTrackIndex,
    getOfferFactor,
    getRoundFactor
} = rules;

test('calcula precio con oferta, ronda, competencia y evento', () => {
    const precio = computeMarketPrice({
        basePrice: 100,
        stockTotal: 2,
        round: 1,
        playersWithStock: 1,
        eventFactor: 1,
        variety: 'A'
    });

    assert.equal(precio, 121);
});

test('factor de ronda aumenta en 5 y 8', () => {
    assert.equal(getRoundFactor(4), 1.0);
    assert.equal(getRoundFactor(5), 1.1);
    assert.equal(getRoundFactor(8), 1.2);
});

test('factor de competencia penaliza si ambos tienen stock', () => {
    assert.equal(getCompetitionFactor(2), 0.95);
    assert.equal(getCompetitionFactor(1), 1.05);
});

test('factor de oferta reduce con stock alto', () => {
    assert.equal(getOfferFactor('E', 10), 0.7);
});

test('aplica factor de evento', () => {
    const precio = computeMarketPrice({
        basePrice: 100,
        stockTotal: 4,
        round: 1,
        playersWithStock: 2,
        eventFactor: 1.4,
        variety: 'A'
    });

    assert.equal(precio, 153);
});

test('getMarketMultiplier consulta una tabla precalculada, no una formula en caliente', () => {
    const varieties = ['A', 'B', 'E'];
    const stocks = [0, 3, 5, 7, 9, 12, 20];
    const rounds = [1, 4, 5, 7, 8, 10];
    const competitions = [0, 1, 2, 3];

    varieties.forEach((variety) => {
        stocks.forEach((stockTotal) => {
            rounds.forEach((round) => {
                competitions.forEach((playersWithStock) => {
                    const offer = getOfferFactor(variety, stockTotal);
                    const roundFactor = getRoundFactor(round);
                    const competition = getCompetitionFactor(playersWithStock);
                    const expected = offer * roundFactor * competition;

                    const actual = getMarketMultiplier(variety, stockTotal, round, playersWithStock);
                    assert.equal(actual, expected);
                });
            });
        });
    });
});

test('getMarketTrack devuelve 8 casillas crecientes por variedad', () => {
    ['A', 'B', 'E'].forEach((variety) => {
        const track = getMarketTrack(variety);
        assert.equal(track.length, 8);
        for (let i = 1; i < track.length; i += 1) {
            assert.ok(track[i] > track[i - 1], `casillas de ${variety} deben ser estrictamente crecientes`);
        }
    });
});

test('getMarketTrackIndex devuelve la casilla mas cercana al precio real', () => {
    const track = getMarketTrack('A');
    assert.equal(getMarketTrackIndex('A', track[0]), 0);
    assert.equal(getMarketTrackIndex('A', track[7]), 7);
    assert.equal(getMarketTrackIndex('A', 0), 0);
    assert.equal(getMarketTrackIndex('A', 10000), 7);
});

test('getMarketTrackIndex es estable dentro del rango tipico de computeMarketPrice', () => {
    const bases = { A: 60, B: 200, E: 400 };
    ['A', 'B', 'E'].forEach((variety) => {
        const indices = new Set();
        [0, 3, 5, 7, 9, 12, 20].forEach((stockTotal) => {
            [1, 5, 8].forEach((round) => {
                [0, 1, 2].forEach((playersWithStock) => {
                    const price = computeMarketPrice({
                        basePrice: bases[variety],
                        stockTotal,
                        round,
                        playersWithStock,
                        eventFactor: 1,
                        variety
                    });
                    indices.add(getMarketTrackIndex(variety, price));
                });
            });
        });
        // No debe colapsar todo en una unica casilla: el track tiene que reflejar
        // algo de variacion real de precio, no ser un numero fijo disfrazado.
        assert.ok(indices.size > 1, `${variety}: el track no varia con oferta/ronda/competencia`);
    });
});

test('no baja de 1', () => {
    const precio = computeMarketPrice({
        basePrice: 1,
        stockTotal: 100,
        round: 1,
        playersWithStock: 2,
        eventFactor: 0,
        variety: 'E'
    });

    assert.equal(precio, 1);
});

test('finaliza por ronda si se cumple PV o contratos', () => {
    const resultado = evaluateGameEnd({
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

test('finaliza por doble condicion sin esperar a ronda', () => {
    const resultado = evaluateGameEnd({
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

test('no finaliza si no se cumplen condiciones', () => {
    const resultado = evaluateGameEnd({
        round: 3,
        maxRounds: 8,
        targetPV: 20,
        targetContracts: 8,
        players: [
            { puntosVictoria: 10, contratosCompletados: 0, dinero: 1000 },
            { puntosVictoria: 15, contratosCompletados: 2, dinero: 1000 }
        ]
    });

    assert.equal(resultado.finaliza, false);
});

test('con maxRounds nulo solo finaliza por doble condicion', () => {
    const resultado = evaluateGameEnd({
        round: 10,
        maxRounds: null,
        targetPV: 20,
        targetContracts: 8,
        players: [
            { puntosVictoria: 20, contratosCompletados: 0, dinero: 1000 },
            { puntosVictoria: 0, contratosCompletados: 0, dinero: 1000 }
        ]
    });

    assert.equal(resultado.finaliza, false);
});

test('desempata por dinero y luego contratos', () => {
    const ganador = determineWinner([
        { nombre: 'A', puntosVictoria: 10, dinero: 2000, contratosCompletados: 1 },
        { nombre: 'B', puntosVictoria: 10, dinero: 1500, contratosCompletados: 5 }
    ]);

    assert.equal(ganador.nombre, 'A');
});

test('desempata por contratos si PV y dinero empatan', () => {
    const ganador = determineWinner([
        { nombre: 'A', puntosVictoria: 10, dinero: 2000, contratosCompletados: 1 },
        { nombre: 'B', puntosVictoria: 10, dinero: 2000, contratosCompletados: 5 }
    ]);

    assert.equal(ganador.nombre, 'B');
});
