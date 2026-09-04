const test = require('node:test');
const assert = require('node:assert/strict');

// Sanidad economica de la tabla de contratos. game.js no es requerible (usa window),
// asi que replicamos aqui los datos relevantes; si divergen de game.js, este test
// deja de tener sentido -> mantener sincronizados a mano al recalibrar.

const VARIEDADES = {
    A: { costePlantacion: 500, produccionSacos: 5 },
    B: { costePlantacion: 1000, produccionSacos: 3 },
    E: { costePlantacion: 2000, produccionSacos: 2 }
};

const PROCESOS = {
    tostado_artesanal: { costeProcesado: 35, ratio: 1.25 },   // 5 -> 4, pierde 20%
    tostado_industrial: { costeProcesado: 30, ratio: 1 / 0.9 } // 10 -> 9, pierde 10%
};

// copia de plantillasContratos de game.js
const PLANTILLAS = {
    pequenos: [
        { cantidad: 1, tipo: "verde", pagos: { A: 500, B: 950, E: 2600 } },
        { cantidad: 2, tipo: "verde", pagos: { A: 700, B: 1650 } },
        { cantidad: 3, tipo: "tostado_artesanal", pagos: { A: 1600, B: 3350 } },
        { cantidad: 4, tipo: "verde", pagos: { A: 1400 } }
    ],
    medianos: [
        { cantidad: 5, tipo: "verde", pagos: { A: 1600, B: 3950, E: 10600 } },
        { cantidad: 6, tipo: "tostado_artesanal", pagos: { B: 6100, E: 16150 } },
        { cantidad: 7, tipo: "tostado_industrial", pagos: { A: 2600, B: 6250 } },
        { cantidad: 8, tipo: "verde", pagos: { A: 2200, B: 5950 } }
    ],
    grandes: [
        { cantidad: 9, tipo: "tostado_industrial", pagos: { A: 4100, B: 8750 } },
        { cantidad: 10, tipo: "verde", pagos: { A: 3500, E: 21500 } },
        { cantidad: 11, tipo: "tostado_artesanal", pagos: { B: 11600, E: 30000 } },
        { cantidad: 12, tipo: "tostado_industrial", pagos: { A: 5250 } }
    ]
};

function costeSaco(grano, tipo) {
    const verde = VARIEDADES[grano].costePlantacion / VARIEDADES[grano].produccionSacos;
    if (tipo === 'verde') return verde;
    const p = PROCESOS[tipo];
    return (verde + p.costeProcesado) * p.ratio;
}

function forEachContrato(fn) {
    Object.entries(PLANTILLAS).forEach(([categoria, plantillas]) => {
        plantillas.forEach((pl) => {
            Object.entries(pl.pagos).forEach(([grano, pago]) => {
                fn({ categoria, cantidad: pl.cantidad, tipo: pl.tipo, grano, pago });
            });
        });
    });
}

test('ningun contrato paga menos que el coste estimado de producirlo', () => {
    forEachContrato(({ cantidad, tipo, grano, pago }) => {
        const coste = costeSaco(grano, tipo) * cantidad;
        assert.ok(
            pago >= coste,
            `${grano} ${tipo} x${cantidad}: pago ${pago} < coste ${Math.round(coste)}`
        );
    });
});

test('todos los pagos son multiplos de 50', () => {
    forEachContrato(({ pago }) => assert.equal(pago % 50, 0));
});

test('orden de pago por grano: Geisha > Arabica > Robusta (mismo tipo y cantidad)', () => {
    Object.values(PLANTILLAS).flat().forEach((pl) => {
        const g = pl.pagos;
        if (g.A != null && g.B != null) assert.ok(g.B > g.A, `x${pl.cantidad}: B ${g.B} <= A ${g.A}`);
        if (g.B != null && g.E != null) assert.ok(g.E > g.B, `x${pl.cantidad}: E ${g.E} <= B ${g.B}`);
        if (g.A != null && g.E != null) assert.ok(g.E > g.A, `x${pl.cantidad}: E ${g.E} <= A ${g.A}`);
    });
});

test('mas cantidad = mas pago (mismo grano/tipo)', () => {
    // verde Robusta: c1 500, c2 700, c4 1400, c5 1600, c8 2200, c10 3500
    const verdeA = [500, 700, 1400, 1600, 2200, 3500];
    for (let i = 1; i < verdeA.length; i++) assert.ok(verdeA[i] > verdeA[i - 1]);
    // tostado industrial Robusta: c7 2600, c9 4100, c12 5250
    const indA = [2600, 4100, 5250];
    for (let i = 1; i < indA.length; i++) assert.ok(indA[i] > indA[i - 1]);
});

test('Geisha es viable: producir 5 sacos = 3 plantaciones = 6000 euros', () => {
    assert.equal(Math.ceil(5 / VARIEDADES.E.produccionSacos), 3);
    assert.equal(3 * VARIEDADES.E.costePlantacion, 6000);
    // y el contrato de 5 Geisha verde da mas que eso
    assert.ok(PLANTILLAS.medianos[0].pagos.E > 6000);
});

// ===================================
// Oxigeno economico (recalibracion sept. 2026)
// ===================================

// Replica de las consts de game.js (mantener sincronizadas a mano al recalibrar).
const PRESTAMO = { importe: 3000, devolucion: 3600 };
const RENTA_CAFETERIA = 500;
const COSTE_CAFETERIA = 8000;
const MAX_RONDAS = 8;
const ALQUILER = { tostadora: 250, cafeteria: 150 };

test('el prestamo tiene interes positivo (no es dinero gratis)', () => {
    assert.ok(PRESTAMO.devolucion > PRESTAMO.importe);
    const interes = PRESTAMO.devolucion - PRESTAMO.importe;
    assert.ok(interes >= 300 && interes <= 900, `interes ${interes} fuera de rango razonable`);
});

test('la renta de la Cafeteria se amortiza dentro de la partida', () => {
    // renta cobrada en las rondas 2..8 = 7 cobros
    const rentaTotal = RENTA_CAFETERIA * (MAX_RONDAS - 1);
    assert.ok(rentaTotal < COSTE_CAFETERIA, 'la renta sola no deberia pagar la loseta entera (seria demasiado)');
    assert.ok(rentaTotal >= COSTE_CAFETERIA * 0.4, `renta total ${rentaTotal} amortiza menos del 40% de la loseta`);
});

test('alquilar la tostadora del rival: la tarifa que pagas es la que cobra el dueño (suma cero)', () => {
    const dueno = { dinero: 1000 };
    const inquilino = { dinero: 1000 };
    const costeProcesado = 5 * 35;  // 1 lote artesanal
    inquilino.dinero -= costeProcesado + ALQUILER.tostadora;
    dueno.dinero += ALQUILER.tostadora;
    // el dinero que sale del inquilino por la tarifa == el que entra al dueño
    assert.equal(dueno.dinero, 1000 + ALQUILER.tostadora);
    assert.equal(inquilino.dinero, 1000 - costeProcesado - ALQUILER.tostadora);
});

test('la tarifa de alquiler es menor que montar la tostadora propia', () => {
    // alquilar debe ser un parche caro por uso, nunca mejor que comprar la maquina
    const tostadoraMasBarata = 1500;  // Robusta
    assert.ok(ALQUILER.tostadora < tostadoraMasBarata);
});
