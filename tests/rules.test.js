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
    ['A', 'B', 'E', 'M'].forEach((variety) => {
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
    const bases = { A: 160, B: 530, E: 1600 };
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

test('evaluateGameEnd finaliza al alcanzar la ronda maxRounds', () => {
    const players = [
        { puntosVictoria: 20, contratosCompletados: 0, dinero: 1000 },
        { puntosVictoria: 0, contratosCompletados: 0, dinero: 1000 }
    ];
    const r = evaluateGameEnd({ round: 8, maxRounds: 8, players });
    assert.equal(r.finaliza, true);
    assert.equal(r.motivo, 'ronda');
});

test('evaluateGameEnd NO finaliza antes de la ronda maxRounds (aunque haya PV/contratos altos)', () => {
    const players = [
        { puntosVictoria: 30, contratosCompletados: 9, dinero: 1000 },
        { puntosVictoria: 0, contratosCompletados: 0, dinero: 1000 }
    ];
    assert.equal(evaluateGameEnd({ round: 5, maxRounds: 8, players }).finaliza, false);
});

test('evaluateGameEnd con maxRounds nulo nunca finaliza', () => {
    assert.equal(evaluateGameEnd({ round: 20, maxRounds: null, players: [] }).finaliza, false);
});

test('determineWinner: gana el de mas dinero aunque tenga menos PV', () => {
    const ganador = determineWinner([
        { nombre: 'A', puntosVictoria: 2, dinero: 5000, contratosCompletados: 1 },
        { nombre: 'B', puntosVictoria: 30, dinero: 3000, contratosCompletados: 8 }
    ]);
    assert.equal(ganador.nombre, 'A');
});

test('determineWinner: empate en dinero -> desempata por contratos', () => {
    const ganador = determineWinner([
        { nombre: 'A', dinero: 4000, contratosCompletados: 2 },
        { nombre: 'B', dinero: 4000, contratosCompletados: 6 }
    ]);
    assert.equal(ganador.nombre, 'B');
});

test('determineWinner: empate en dinero y contratos -> desempata por valor de inventario', () => {
    const preciosMercado = { A: 100, B: 200, E: 300 };
    const ganador = determineWinner([
        { nombre: 'A', dinero: 4000, contratosCompletados: 3, inventario: { verde_A: 2 } },   // 200
        { nombre: 'B', dinero: 4000, contratosCompletados: 3, inventario: { verde_E: 3 } }    // 900
    ], preciosMercado);
    assert.equal(ganador.nombre, 'B');
});

test('getPrecioVentaMercado: verde tal cual, tostado x multiplicador', () => {
    assert.equal(rules.getPrecioVentaMercado('verde', 200, 1.3), 200);
    assert.equal(rules.getPrecioVentaMercado('tostado_artesanal', 100, 1.3), 130);
    assert.equal(rules.getPrecioVentaMercado('tostado_industrial', 200, 1.3), 260);
    assert.equal(rules.getPrecioVentaMercado('verde', 0, 1.3), 1);  // piso 1
});

const BASE_VARIETIES = {
    A: { nombre: 'Robusta', costePlantacion: 500, tiempoCrecimiento: 1, produccionSacos: 5, precioVentaEmergencia: 60, costeAlmacenamiento: 20 },
    B: { nombre: 'Arábica', costePlantacion: 1000, tiempoCrecimiento: 2, produccionSacos: 3, precioVentaEmergencia: 200, costeAlmacenamiento: 30 },
    E: { nombre: 'Geisha', costePlantacion: 2000, tiempoCrecimiento: 3, produccionSacos: 2, precioVentaEmergencia: 300, costeAlmacenamiento: 40 }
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

// Balance sept. 2026: Honduras (Arabica crece en 1 ronda en vez de 2) no debe salir
// mas barata por saco-ronda que la Arabica base -- si no, es objetivamente mejor que
// jugar sin pais, a diferencia del resto de bonus (descuentos puntuales o +produccion).
test('Honduras: coste por saco-ronda de Arabica no es mejor que la base', () => {
    const honduras = { paisConfig: { overridesVariedades: { B: { tiempoCrecimiento: 1, costePlantacion: 2000 } } } };
    const base = rules.getVariedadesJugador({ paisConfig: null }, BASE_VARIETIES).B;
    const conHonduras = rules.getVariedadesJugador(honduras, BASE_VARIETIES).B;

    const costePorSacoRondaBase = base.costePlantacion / base.produccionSacos / base.tiempoCrecimiento;
    const costePorSacoRondaHonduras = conHonduras.costePlantacion / conHonduras.produccionSacos / conHonduras.tiempoCrecimiento;

    assert.equal(conHonduras.tiempoCrecimiento, 1);        // sigue siendo mas rapida...
    assert.equal(conHonduras.produccionSacos, base.produccionSacos);
    assert.ok(costePorSacoRondaHonduras >= costePorSacoRondaBase - 0.001,
        `Honduras sale mas barata por saco-ronda (${costePorSacoRondaHonduras} < ${costePorSacoRondaBase}): sigue desequilibrada`);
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

const INVESTIGACION_CONFIG = {
    coste: 1200,
    paRequeridos: 1,
    mejoras: [
        { id: 'robusta_saco', variedad: 'A', campo: 'produccionSacos', delta: 1 },
        { id: 'arabica_rapida', variedad: 'B', campo: 'tiempoCrecimiento', delta: -1, unico: true }
    ]
};

function ctxInvestigacion(playerOverrides = {}) {
    const player = {
        paisConfig: null,
        dinero: 5000,
        paRestantes: 3,
        activos: { infraestructura: { grid: Array(9).fill(null) } },
        mejoras: { variedades: {}, hechas: {} },
        inventario: {},
        ...playerOverrides
    };
    return {
        players: [player],
        playerIndex: 0,
        gameState: { partidaFinalizada: false },
        varieties: BASE_VARIETIES,
        processes: BASE_PROCESSES,
        roasterCosts: BASE_ROASTER_COSTS,
        contracts: [],
        investigacionVariedadesConfig: INVESTIGACION_CONFIG
    };
}

test('validateAction INVESTIGAR_VARIEDAD requiere la loseta LABORATORIO en el grid', () => {
    const sinLab = ctxInvestigacion();
    assert.equal(rules.validateAction('INVESTIGAR_VARIEDAD', { mejoraId: 'robusta_saco' }, sinLab), false);

    const grid = Array(9).fill(null); grid[0] = 'LABORATORIO';
    const conLab = ctxInvestigacion({ activos: { infraestructura: { grid } } });
    assert.equal(rules.validateAction('INVESTIGAR_VARIEDAD', { mejoraId: 'robusta_saco' }, conLab), true);
});

test('validateAction INVESTIGAR_VARIEDAD rechaza una mejora unica ya investigada', () => {
    const grid = Array(9).fill(null); grid[0] = 'LABORATORIO';
    const ctx = ctxInvestigacion({
        activos: { infraestructura: { grid } },
        mejoras: { variedades: {}, hechas: { arabica_rapida: 1 } }
    });
    assert.equal(rules.validateAction('INVESTIGAR_VARIEDAD', { mejoraId: 'arabica_rapida' }, ctx), false);
    // una repetible sí se puede volver a investigar
    assert.equal(rules.validateAction('INVESTIGAR_VARIEDAD', { mejoraId: 'robusta_saco' }, ctx), true);
});

test('validateAction INVESTIGAR_VARIEDAD rechaza por dinero insuficiente', () => {
    const grid = Array(9).fill(null); grid[0] = 'LABORATORIO';
    const ctx = ctxInvestigacion({ activos: { infraestructura: { grid } }, dinero: 800 });
    assert.equal(rules.validateAction('INVESTIGAR_VARIEDAD', { mejoraId: 'robusta_saco' }, ctx), false);
});

test('validateAction INVESTIGAR_VARIEDAD rechaza un id de mejora inexistente', () => {
    const grid = Array(9).fill(null); grid[0] = 'LABORATORIO';
    const ctx = ctxInvestigacion({ activos: { infraestructura: { grid } } });
    assert.equal(rules.validateAction('INVESTIGAR_VARIEDAD', { mejoraId: 'no_existe' }, ctx), false);
});

const MEJORAS_INFRA_CONFIG = {
    paRequeridos: 1,
    mejoras: [
        { id: 'silo_capacidad', familia: 'silos', coste: 1500, repetible: true, efecto: { infra: { capacidadPorSilo: 3 } } },
        { id: 'silo_limite', familia: 'silos', coste: 2500, maxVeces: 3, efecto: { infra: { limiteSilos: 1 } } },
        { id: 'cafeteria_plus', familia: 'losetas', coste: 1800, unico: true, requiereLoseta: 'CAFETERIA', efecto: { infra: { CAFETERIA: { bonoVentaVerdePorSaco: 15 } } } },
        { id: 'receta_industrial', familia: 'tostadoras', coste: 2000, unico: true, efecto: { procesos: { TOSTADO_INDUSTRIAL: { loteSalida: 1 } } } }
    ]
};

function ctxTaller(playerOverrides = {}) {
    const grid = Array(9).fill(null); grid[0] = 'TALLER';
    const player = {
        paisConfig: null,
        dinero: 5000,
        paRestantes: 3,
        activos: { silos: 0, infraestructura: { grid } },
        mejoras: { variedades: {}, procesos: {}, roasterCosts: {}, infra: {}, eventos: {}, hechas: {} },
        inventario: {},
        ...playerOverrides
    };
    return {
        players: [player],
        playerIndex: 0,
        gameState: { partidaFinalizada: false },
        varieties: BASE_VARIETIES,
        processes: BASE_PROCESSES,
        roasterCosts: BASE_ROASTER_COSTS,
        contracts: [],
        almacenamientoConfig: { limiteSilos: 5, costeSilo: 2500 },
        mejorasInfraestructuraConfig: MEJORAS_INFRA_CONFIG
    };
}

test('getCapacidadPorSilo suma el delta de mejoras del Taller', () => {
    const player = { mejoras: { infra: { capacidadPorSilo: 3 } } };
    assert.equal(rules.getCapacidadPorSilo(player, 15), 18);
    assert.equal(rules.getCapacidadPorSilo({}, 15), 15);
});

test('getLimiteSilos suma el delta de mejoras del Taller', () => {
    const player = { mejoras: { infra: { limiteSilos: 2 } } };
    assert.equal(rules.getLimiteSilos(player, 5), 7);
});

test('getInfraTipoConfig dobla el efecto de una loseta con la mejora del Taller', () => {
    const player = { mejoras: { infra: { CAFETERIA: { bonoVentaVerdePorSaco: 15 } } } };
    const base = { nombre: 'Cafetería Propia', costeConstruccion: 2000, bonoVentaVerdePorSaco: 15 };
    assert.equal(rules.getInfraTipoConfig(player, 'CAFETERIA', base).bonoVentaVerdePorSaco, 30);
    // sin mejora, la config sale igual
    assert.equal(rules.getInfraTipoConfig({}, 'CAFETERIA', base).bonoVentaVerdePorSaco, 15);
});

test('getEventoEfectoMitigado reduce un efecto negativo sin volverlo positivo', () => {
    const player = { mejoras: { eventos: { plagas: 1, huelga: 2 } } };
    assert.equal(rules.getEventoEfectoMitigado(player, -2, 'plagas'), -1);
    assert.equal(rules.getEventoEfectoMitigado(player, -5, 'huelga'), -3);
    // mitigacion mayor que el efecto: se queda en 0, nunca positivo
    assert.equal(rules.getEventoEfectoMitigado({ mejoras: { eventos: { plagas: 5 } } }, -2, 'plagas'), 0);
    // efecto positivo (Lluvias): no se toca
    assert.equal(rules.getEventoEfectoMitigado(player, 1, 'lluvias'), 1);
});

test('getProcesosJugador aplica el delta de la mejora de receta del Taller (loteSalida 9->10)', () => {
    const player = { paisConfig: null, mejoras: { procesos: { TOSTADO_INDUSTRIAL: { loteSalida: 1 } } } };
    const r = rules.getProcesosJugador(player, BASE_PROCESSES);
    assert.equal(r.TOSTADO_INDUSTRIAL.loteSalida, BASE_PROCESSES.TOSTADO_INDUSTRIAL.loteSalida + 1);
});

test('validateAction COMPRAR_SILO respeta el limite de silos ampliado por mejoras', () => {
    const ctx = ctxTaller({
        activos: { silos: 5, infraestructura: { grid: (() => { const g = Array(9).fill(null); g[0] = 'TALLER'; return g; })() } },
        mejoras: { infra: { limiteSilos: 2 }, hechas: {} },
        dinero: 5000
    });
    // con limite base 5 seria invalido; con +2 de mejora, el 6o silo es valido
    assert.equal(rules.validateAction('COMPRAR_SILO', {}, ctx), true);
});

test('validateAction MEJORAR_INFRAESTRUCTURA requiere TALLER, loseta base para *_plus y respeta unico/maxVeces', () => {
    const conTaller = ctxTaller();
    assert.equal(rules.validateAction('MEJORAR_INFRAESTRUCTURA', { mejoraId: 'silo_capacidad' }, conTaller), true);

    // sin taller
    const sinTaller = ctxTaller({ activos: { silos: 0, infraestructura: { grid: Array(9).fill(null) } } });
    assert.equal(rules.validateAction('MEJORAR_INFRAESTRUCTURA', { mejoraId: 'silo_capacidad' }, sinTaller), false);

    // cafeteria_plus requiere la loseta CAFETERIA
    assert.equal(rules.validateAction('MEJORAR_INFRAESTRUCTURA', { mejoraId: 'cafeteria_plus' }, conTaller), false);
    const conCafeteria = ctxTaller({
        activos: { silos: 0, infraestructura: { grid: (() => { const g = Array(9).fill(null); g[0] = 'TALLER'; g[1] = 'CAFETERIA'; return g; })() } },
        mejoras: { infra: {}, hechas: {} }
    });
    assert.equal(rules.validateAction('MEJORAR_INFRAESTRUCTURA', { mejoraId: 'cafeteria_plus' }, conCafeteria), true);

    // maxVeces
    const enTope = ctxTaller({ mejoras: { infra: {}, hechas: { silo_limite: 3 } } });
    assert.equal(rules.validateAction('MEJORAR_INFRAESTRUCTURA', { mejoraId: 'silo_limite' }, enTope), false);
});

const BASE_VARIETIES_M = {
    ...BASE_VARIETIES,
    M: { nombre: 'Blend de la Casa', costePlantacion: null, tiempoCrecimiento: null, produccionSacos: 0, precioVentaEmergencia: 260, costeAlmacenamiento: 35 }
};

const BASE_PROCESSES_BLEND = {
    ...BASE_PROCESSES,
    BLEND_CASA: { nombre: 'Blend de la Casa', esBlend: true, requiereLaboratorio: true, granosEntrada: { A: 2, B: 1 }, loteEntradaTotal: 3, loteSalida: 3, salidaKey: 'verde_M', costeProcesado: 20 }
};

test('getOfferFactor usa tramos de M (= Arabica) y cae al default para variedad desconocida', () => {
    // M comparte los tramos de Arabica [3,6,10]
    assert.equal(rules.getOfferFactor('M', 3), rules.getOfferFactor('B', 3));
    assert.equal(rules.getOfferFactor('M', 12), 0.7);
    // variedad desconocida -> tramos default [4,8,12]
    assert.equal(rules.getOfferFactor('Z', 4), 1.15);
    assert.equal(rules.getOfferFactor('Z', 13), 0.7);
});

test('getMarketTrack de M tiene 8 casillas crecientes en un rango propio', () => {
    const track = rules.getMarketTrack('M');
    assert.equal(track.length, 8);
    for (let i = 1; i < track.length; i += 1) assert.ok(track[i] > track[i - 1]);
});

test('validateAction PLANTAR rechaza el BLEND (costePlantacion null)', () => {
    const ctx = {
        players: [{ paisConfig: null, dinero: 99999, paRestantes: 3, activos: {}, inventario: {}, mejoras: {} }],
        playerIndex: 0,
        gameState: { partidaFinalizada: false },
        varieties: BASE_VARIETIES_M,
        processes: BASE_PROCESSES_BLEND,
        roasterCosts: BASE_ROASTER_COSTS,
        contracts: []
    };
    assert.equal(rules.validateAction('PLANTAR', { tipo: 'M' }, ctx), false);
    assert.equal(rules.validateAction('PLANTAR', { tipo: 'A' }, ctx), true);
});

function ctxBlend(playerOverrides = {}) {
    const grid = Array(9).fill(null); grid[0] = 'LABORATORIO';
    const player = {
        paisConfig: null,
        dinero: 5000,
        paRestantes: 3,
        activos: { infraestructura: { grid } },
        mejoras: { variedades: {}, hechas: {}, blendDesbloqueado: true },
        inventario: { verde_A: 10, verde_B: 10, verde_M: 0 },
        ...playerOverrides
    };
    return {
        players: [player],
        playerIndex: 0,
        gameState: { partidaFinalizada: false },
        varieties: BASE_VARIETIES_M,
        processes: BASE_PROCESSES_BLEND,
        roasterCosts: BASE_ROASTER_COSTS,
        contracts: []
    };
}

test('validateAction MEZCLAR_BLEND requiere LABORATORIO + blendDesbloqueado + stock + dinero', () => {
    assert.equal(rules.validateAction('MEZCLAR_BLEND', { lotes: 2 }, ctxBlend()), true);

    // sin blendDesbloqueado
    assert.equal(
        rules.validateAction('MEZCLAR_BLEND', { lotes: 1 }, ctxBlend({ mejoras: { blendDesbloqueado: false, hechas: {}, variedades: {} } })),
        false
    );
    // sin laboratorio
    assert.equal(
        rules.validateAction('MEZCLAR_BLEND', { lotes: 1 }, ctxBlend({ activos: { infraestructura: { grid: Array(9).fill(null) } } })),
        false
    );
    // lotes no entero / cero
    assert.equal(rules.validateAction('MEZCLAR_BLEND', { lotes: 0 }, ctxBlend()), false);
    assert.equal(rules.validateAction('MEZCLAR_BLEND', { lotes: 1.5 }, ctxBlend()), false);
});

test('validateAction MEZCLAR_BLEND rechaza si falta uno de los dos granos de entrada', () => {
    // 2 lotes necesitan 4 verde_A + 2 verde_B; solo hay 3 de A
    const ctx = ctxBlend({ inventario: { verde_A: 3, verde_B: 10, verde_M: 0 } });
    assert.equal(rules.validateAction('MEZCLAR_BLEND', { lotes: 2 }, ctx), false);
    assert.equal(rules.validateAction('MEZCLAR_BLEND', { lotes: 1 }, ctx), true);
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

// ===================================
// Oxigeno economico (recalibracion sept. 2026)
// ===================================

function ctxOxigeno(playerOverrides = {}, extra = {}) {
    const player = {
        paisConfig: null,
        dinero: 6000,
        paRestantes: 3,
        prestamoTomado: false,
        ventasGratisUsadas: 0,
        activos: { tostadoras: { A: false, B: false, E: false }, infraestructura: { grid: Array(9).fill(null) } },
        inventario: {},
        ...playerOverrides
    };
    return {
        players: [player, extra.rival || { activos: { tostadoras: {}, infraestructura: { grid: Array(9).fill(null) } }, inventario: {} }],
        playerIndex: 0,
        gameState: { partidaFinalizada: false },
        varieties: BASE_VARIETIES,
        processes: BASE_PROCESSES,
        roasterCosts: BASE_ROASTER_COSTS,
        contracts: [],
        ventaGratisPorTurno: 1,
        alquilerConfig: {
            tostadora: {
                A: { TOSTADO_INDUSTRIAL: 250, TOSTADO_ARTESANAL: 350 },
                B: { TOSTADO_INDUSTRIAL: 350, TOSTADO_ARTESANAL: 500 },
                E: { TOSTADO_INDUSTRIAL: 450, TOSTADO_ARTESANAL: 600 }
            },
            cafeteria: 150
        },
        ...extra.context
    };
}

test('validateAction PEDIR_PRESTAMO: legal si no se ha tomado, ilegal si ya', () => {
    assert.equal(rules.validateAction('PEDIR_PRESTAMO', {}, ctxOxigeno({ prestamoTomado: false })), true);
    assert.equal(rules.validateAction('PEDIR_PRESTAMO', {}, ctxOxigeno({ prestamoTomado: true })), false);
});

test('validateAction PEDIR_PRESTAMO no requiere PA', () => {
    assert.equal(rules.validateAction('PEDIR_PRESTAMO', {}, ctxOxigeno({ paRestantes: 0 })), true);
});

test('validateAction VENDER: legal con 0 PA si es la 1a venta del turno; ilegal la 2a', () => {
    const conStock = { inventario: { verde_A: 5 }, paRestantes: 0 };
    assert.equal(
        rules.validateAction('VENDER', { tipo: 'A', categoria: 'verde', cantidad: 5 }, ctxOxigeno({ ...conStock, ventasGratisUsadas: 0 })),
        true
    );
    assert.equal(
        rules.validateAction('VENDER', { tipo: 'A', categoria: 'verde', cantidad: 5 }, ctxOxigeno({ ...conStock, ventasGratisUsadas: 1 })),
        false
    );
});

test('validateAction VENDER: con PA disponible cualquier venta es legal', () => {
    const ctx = ctxOxigeno({ inventario: { verde_A: 5 }, paRestantes: 2, ventasGratisUsadas: 1 });
    assert.equal(rules.validateAction('VENDER', { tipo: 'A', categoria: 'verde', cantidad: 5 }, ctx), true);
});

test('validateAction PROCESAR_CAFE: legal sin tostadora propia si el rival la tiene', () => {
    const rival = { activos: { tostadoras: { A: true }, infraestructura: { grid: Array(9).fill(null) } }, inventario: {} };
    const ctx = ctxOxigeno({ inventario: { verde_A: 10 } }, { rival });
    // sin tostadora propia pero rival con ella -> legal (coste incluye tarifa)
    assert.equal(rules.validateAction('PROCESAR_CAFE', { tipoGrano: 'A', tipoProceso: 'TOSTADO_ARTESANAL', cantidad: 10 }, ctx), true);
    // pero si no llega el dinero (coste 10*35 + 250 = 600), rechaza
    const ctxPobre = ctxOxigeno({ inventario: { verde_A: 10 }, dinero: 500 }, { rival });
    assert.equal(rules.validateAction('PROCESAR_CAFE', { tipoGrano: 'A', tipoProceso: 'TOSTADO_ARTESANAL', cantidad: 10 }, ctxPobre), false);
});

test('validateAction PROCESAR_CAFE: ilegal si nadie tiene la tostadora', () => {
    const ctx = ctxOxigeno({ inventario: { verde_A: 10 } });
    assert.equal(rules.validateAction('PROCESAR_CAFE', { tipoGrano: 'A', tipoProceso: 'TOSTADO_ARTESANAL', cantidad: 10 }, ctx), false);
});

test('getRivalConInstalacion devuelve el indice del rival con la instalacion, o -1', () => {
    const players = [
        { activos: { tostadoras: {}, infraestructura: { grid: Array(9).fill(null) } } },
        { activos: { tostadoras: { B: true }, infraestructura: { grid: ['CAFETERIA', null] } } }
    ];
    assert.equal(rules.getRivalConInstalacion(players, 0, 'tostadora', 'B'), 1);
    assert.equal(rules.getRivalConInstalacion(players, 0, 'tostadora', 'A'), -1);
    assert.equal(rules.getRivalConInstalacion(players, 0, 'cafeteria'), 1);
    assert.equal(rules.getRivalConInstalacion(players, 1, 'cafeteria'), -1);  // no se alquila a si mismo
});

test('liquidarPrestamos resta la devolucion solo a quien lo tomo, una sola vez', () => {
    const players = [
        { dinero: 10000, prestamoTomado: true },
        { dinero: 8000, prestamoTomado: false }
    ];
    rules.liquidarPrestamos(players, { importe: 3000, devolucion: 3600 });
    assert.equal(players[0].dinero, 6400);
    assert.equal(players[1].dinero, 8000);
    // idempotente
    rules.liquidarPrestamos(players, { importe: 3000, devolucion: 3600 });
    assert.equal(players[0].dinero, 6400);
});

test('determineWinner sobre dinero neto: el prestamo puede dar la vuelta al resultado', () => {
    const players = [
        { nombre: 'A', dinero: 12000, contratosCompletados: 3, prestamoTomado: true },
        { nombre: 'B', dinero: 9000, contratosCompletados: 3, prestamoTomado: false }
    ];
    rules.liquidarPrestamos(players, { importe: 3000, devolucion: 3600 });  // A -> 8400
    assert.equal(rules.determineWinner(players, {}).nombre, 'B');
});
