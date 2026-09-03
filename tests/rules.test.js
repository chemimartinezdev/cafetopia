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

const BASE_VARIETIES = {
    A: { nombre: 'Robusta', costePlantacion: 500, tiempoCrecimiento: 1, produccionSacos: 5, precioVentaEmergencia: 60, costeAlmacenamiento: 20 },
    B: { nombre: 'Arábica', costePlantacion: 1000, tiempoCrecimiento: 2, produccionSacos: 3, precioVentaEmergencia: 200, costeAlmacenamiento: 30 },
    E: { nombre: 'Geisha', costePlantacion: 3000, tiempoCrecimiento: 4, produccionSacos: 1, precioVentaEmergencia: 400, costeAlmacenamiento: 50 }
};

const BASE_PROCESSES = {
    TOSTADO_ARTESANAL: { costeProcesado: 35, loteEntrada: 5, loteSalida: 4 },
    TOSTADO_INDUSTRIAL: { costeProcesado: 30, loteEntrada: 10, loteSalida: 9, lotesMaximos: 2 }
};

const BASE_ROASTER_COSTS = { A: 1500, B: 2000, E: 2500 };

test('getVariedadesJugador sin pais devuelve la tabla base sin cambios', () => {
    const jugador = { paisConfig: null };
    const resultado = rules.getVariedadesJugador(jugador, BASE_VARIETIES);
    assert.deepEqual(resultado, BASE_VARIETIES);
    // No debe ser la misma referencia (nunca se muta la tabla base)
    assert.notEqual(resultado.A, BASE_VARIETIES.A);
});

test('getVariedadesJugador fusiona el override parcial sin pisar otros campos', () => {
    const jugador = { paisConfig: { overridesVariedades: { A: { costePlantacion: 400 } } } };
    const resultado = rules.getVariedadesJugador(jugador, BASE_VARIETIES);
    assert.equal(resultado.A.costePlantacion, 400);
    // El resto de campos de Robusta se conservan de la base
    assert.equal(resultado.A.produccionSacos, BASE_VARIETIES.A.produccionSacos);
    assert.equal(resultado.A.tiempoCrecimiento, BASE_VARIETIES.A.tiempoCrecimiento);
    // Variedades sin override quedan identicas a la base
    assert.deepEqual(resultado.B, BASE_VARIETIES.B);
    assert.deepEqual(resultado.E, BASE_VARIETIES.E);
});

test('getVariedadesJugador suma los deltas de mejoras sobre la base', () => {
    const jugador = { paisConfig: null, mejoras: { variedades: { A: { produccionSacos: 2, precioVentaEmergencia: 10 } } } };
    const resultado = rules.getVariedadesJugador(jugador, BASE_VARIETIES);
    assert.equal(resultado.A.produccionSacos, BASE_VARIETIES.A.produccionSacos + 2);
    assert.equal(resultado.A.precioVentaEmergencia, BASE_VARIETIES.A.precioVentaEmergencia + 10);
    // campos no tocados intactos
    assert.equal(resultado.A.costePlantacion, BASE_VARIETIES.A.costePlantacion);
    assert.deepEqual(resultado.B, BASE_VARIETIES.B);
});

test('getVariedadesJugador suma delta de mejora ENCIMA del override de pais', () => {
    const jugador = {
        paisConfig: { overridesVariedades: { A: { produccionSacos: 6 } } },  // Uganda
        mejoras: { variedades: { A: { produccionSacos: 2 } } }
    };
    const resultado = rules.getVariedadesJugador(jugador, BASE_VARIETIES);
    assert.equal(resultado.A.produccionSacos, 8);  // 6 (pais) + 2 (mejora)
});

test('getVariedadesJugador respeta el piso: tiempoCrecimiento nunca baja de 1', () => {
    const jugador = { paisConfig: null, mejoras: { variedades: { B: { tiempoCrecimiento: -5 } } } };
    const resultado = rules.getVariedadesJugador(jugador, BASE_VARIETIES);
    assert.equal(resultado.B.tiempoCrecimiento, 1);
});

test('getVariedadesJugador sin campo mejoras se comporta como antes', () => {
    const jugador = { paisConfig: null };
    assert.deepEqual(rules.getVariedadesJugador(jugador, BASE_VARIETIES), BASE_VARIETIES);
});

test('getProcesosJugador suma delta de mejora (loteSalida) sobre base+pais', () => {
    const jugador = { paisConfig: null, mejoras: { procesos: { TOSTADO_INDUSTRIAL: { loteSalida: 1 } } } };
    const resultado = rules.getProcesosJugador(jugador, BASE_PROCESSES);
    assert.equal(resultado.TOSTADO_INDUSTRIAL.loteSalida, BASE_PROCESSES.TOSTADO_INDUSTRIAL.loteSalida + 1);
    assert.deepEqual(resultado.TOSTADO_ARTESANAL, BASE_PROCESSES.TOSTADO_ARTESANAL);
});

test('getCosteTostadorasJugador suma delta de mejora con piso 0', () => {
    const jugador = { paisConfig: null, mejoras: { roasterCosts: { A: -300, B: -99999 } } };
    const resultado = rules.getCosteTostadorasJugador(jugador, BASE_ROASTER_COSTS);
    assert.equal(resultado.A, BASE_ROASTER_COSTS.A - 300);
    assert.equal(resultado.B, 0);  // piso
    assert.equal(resultado.E, BASE_ROASTER_COSTS.E);
});

test('getProcesosJugador fusiona el override parcial sin pisar otros campos', () => {
    const jugador = { paisConfig: { overridesProcesos: { TOSTADO_INDUSTRIAL: { costeProcesado: 25 } } } };
    const resultado = rules.getProcesosJugador(jugador, BASE_PROCESSES);
    assert.equal(resultado.TOSTADO_INDUSTRIAL.costeProcesado, 25);
    assert.equal(resultado.TOSTADO_INDUSTRIAL.loteEntrada, BASE_PROCESSES.TOSTADO_INDUSTRIAL.loteEntrada);
    assert.deepEqual(resultado.TOSTADO_ARTESANAL, BASE_PROCESSES.TOSTADO_ARTESANAL);
});

test('getCosteTostadorasJugador fusiona el override manteniendo el resto de costes base', () => {
    const jugador = { paisConfig: { overridesCosteTostadoras: { B: 1700 } } };
    const resultado = rules.getCosteTostadorasJugador(jugador, BASE_ROASTER_COSTS);
    assert.equal(resultado.B, 1700);
    assert.equal(resultado.A, BASE_ROASTER_COSTS.A);
    assert.equal(resultado.E, BASE_ROASTER_COSTS.E);
});

test('validateAction PLANTAR usa el coste de plantacion del pais del jugador, no el base', () => {
    const jugadorBrasil = {
        paisConfig: { overridesVariedades: { A: { costePlantacion: 400 } } },
        dinero: 450,
        paRestantes: 3,
        activos: {},
        inventario: {}
    };
    const context = {
        players: [jugadorBrasil],
        playerIndex: 0,
        gameState: { partidaFinalizada: false },
        varieties: BASE_VARIETIES,
        processes: BASE_PROCESSES,
        roasterCosts: BASE_ROASTER_COSTS,
        contracts: []
    };

    // 450€ alcanza para el coste de Brasil (400€) pero no para el base (500€)
    assert.equal(rules.validateAction('PLANTAR', { tipo: 'A' }, context), true);

    const jugadorSinPais = { ...jugadorBrasil, paisConfig: null };
    assert.equal(
        rules.validateAction('PLANTAR', { tipo: 'A' }, { ...context, players: [jugadorSinPais] }),
        false
    );
});
