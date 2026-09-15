// game.js
// ===================================
// 0. CONSTANTES DE VARIEDADES
// ===================================
// Identificadores de tipos de café (NO MODIFICAR - usados en todo el código)
const ROBUSTA = 'A';
const ARABICA = 'B';
const GEISHA = 'E';
const BLEND = 'M';   // 'M' de Mezcla. NO se planta: solo se obtiene con la receta BLEND_CASA (desbloqueada en el Laboratorio)

// Exportar globalmente para uso en otros archivos
window.ROBUSTA = ROBUSTA;
window.ARABICA = ARABICA;
window.GEISHA = GEISHA;
window.BLEND = BLEND;

// ===================================
// 1. ESTADO GLOBAL DEL JUEGO
// ===================================
const gameState = {
    rondaActual: 0,
    partidaIniciada: false,
    partidaFinalizada: false,
    maxRondas: 12, // La partida termina SIEMPRE al acabar esta ronda; gana quien mas dinero
    preciosMercado: {}, // Se recalcula al inicio de cada ronda
    eventoRonda: null,
    modificadoresRonda: {},
    mazoEventos: [],        // Mazo de eventos barajado al empezar la partida (ids de eventosRonda)
    eventoIndice: 0,        // Puntero: proxima carta del mazo a sacar
    semillaPartida: null,   // Semilla aleatoria de la partida; el host la fija y se sincroniza
    precioBaseMercado: 100, // Precio base inicial por saco (Nivel A)
    costeAlmacenamiento: 50, // Coste por saco no vendido/procesado
    puntosVictoriaGanancia: 1, // 1 PV por cada unidad de beneficio (ej. 1000€)
    jugadorActual: 0, // Índice del jugador activo (0 o 1)
    jugadorInicial: 0 // Jugador que inicia la ronda actual
};

// Exportar gameState globalmente
window.gameState = gameState;

// ===================================
// 2. DATOS DE LOS JUGADORES
// ===================================
let jugadores = [
    {
        nombre: "Chemi",
        paisConfig: null,  // Se asigna al elegir pais antes de la primera ronda (ver paisesConfig)
        dinero: 6000,      // Recalibracion sept. 2026 (oxigeno economico): 5000 -> 6000 de colchon inicial
        puntosVictoria: 0,
        contratosCompletados: 0,
        reputacionClientes: { pequenos: 0, medianos: 0, grandes: 0 },
        paRestantes: 0,
        prestamoTomado: false,   // Prestamo unico de emergencia (prestamoConfig). Se cobra la devolucion al final
        ventasGratisUsadas: 0,   // Ventas 0-PA usadas en el turno actual (VENTA_GRATIS_POR_TURNO). Reset en cambiarTurno / iniciarRonda
        inventario: {
            verde_A: 0, // Grano Verde Nivel A (Robusta)
            verde_B: 0, // Grano Verde Nivel B (Arábica)
            verde_E: 0, // Grano Verde Nivel E (Geisha)
            verde_M: 0, // Blend de la Casa (mezcla, no se tuesta en esta version)
            tostado_artesanal_A: 0,
            tostado_artesanal_B: 0,
            tostado_artesanal_E: 0,
            tostado_industrial_A: 0,
            tostado_industrial_B: 0,
            tostado_industrial_E: 0
        },
        parcelas: [],
        activos: {
            tostadoras: {
                A: false,
                B: false,
                E: false
            },
            silos: 0,  // Número de silos comprados (+15 sacos cada uno)
            infraestructura: {
                grid: Array(9).fill(null)  // Cuadricula 3x3: cada casilla null o el tipo de loseta construida
            }
        },
        // Mejoras permanentes (Laboratorio / Taller). 2A fuente de overrides, aparte
        // del pais: los helpers de rules.js SUMAN estos deltas sobre base+pais. Se
        // sincroniza sola (buildSerializableState clona window.jugadores entero) y va
        // en el checksum (sync.generateChecksum incluye 'mejoras').
        mejoras: {
            variedades: {},   // deltas: { A: { produccionSacos: 2 } }
            procesos: {},      // deltas: { TOSTADO_INDUSTRIAL: { loteSalida: 1 } }
            roasterCosts: {},  // deltas: { A: -300 }
            infra: {},          // deltas: { capacidadPorSilo: 3, CAFETERIA: { bonoVentaVerdePorSaco: 15 } }
            eventos: {},         // mitigacion: { plagas: 1, huelga: 2 }
            hechas: {},          // contador por id de mejora (unico / maxVeces / UI)
            blendDesbloqueado: false
        },
        almacenamiento: {
            capacidadBase: 20,  // Capacidad gratis inicial
            capacidadTotal: 20  // Se recalcula: base + (silos * 15)
        }
    },
    {
        nombre: "Pablo",
        paisConfig: null,  // Se asigna al elegir pais antes de la primera ronda (ver paisesConfig)
        dinero: 6000,      // Recalibracion sept. 2026 (oxigeno economico): 5000 -> 6000 de colchon inicial
        puntosVictoria: 0,
        contratosCompletados: 0,
        reputacionClientes: { pequenos: 0, medianos: 0, grandes: 0 },
        paRestantes: 0,
        prestamoTomado: false,   // Prestamo unico de emergencia (prestamoConfig). Se cobra la devolucion al final
        ventasGratisUsadas: 0,   // Ventas 0-PA usadas en el turno actual (VENTA_GRATIS_POR_TURNO). Reset en cambiarTurno / iniciarRonda
        inventario: {
            verde_A: 0,
            verde_B: 0,
            verde_E: 0,
            verde_M: 0,
            tostado_artesanal_A: 0,
            tostado_artesanal_B: 0,
            tostado_artesanal_E: 0,
            tostado_industrial_A: 0,
            tostado_industrial_B: 0,
            tostado_industrial_E: 0
        },
        parcelas: [],
        activos: {
            tostadoras: {
                A: false,
                B: false,
                E: false
            },
            silos: 0,  // Número de silos comprados (+15 sacos cada uno)
            infraestructura: {
                grid: Array(9).fill(null)  // Cuadricula 3x3: cada casilla null o el tipo de loseta construida
            }
        },
        mejoras: {
            variedades: {},
            procesos: {},
            roasterCosts: {},
            infra: {},
            eventos: {},
            hechas: {},
            blendDesbloqueado: false
        },
        almacenamiento: {
            capacidadBase: 20,  // Capacidad gratis inicial
            capacidadTotal: 20  // Se recalcula: base + (silos * 15)
        }
    }
];

// Exportar jugadores globalmente
window.jugadores = jugadores;

// ===================================
// 3. DATOS CONSTANTES (COSTE/TIEMPO)
// ===================================

// Definición de las variedades de grano (Cultivo)
const variedades = {
    [ROBUSTA]: {  // 'A' - Robusta
        nombre: "Robusta",
        costePlantacion: 500,
        tiempoCrecimiento: 1,
        produccionSacos: 5,
        // Recalibracion sept. 2026 (v2): el multiplicador de mercado (oferta x ronda x
        // competencia) puede bajar hasta 0.665x en sobreoferta extrema, o ~0.81x en
        // condiciones normales. 160€ base asegura +20-30% de margen sobre el coste real
        // (100€/saco = 500/5) en el caso normal, sin disparar el peor caso extremo.
        precioVentaEmergencia: 160,  // antes 60 - daba perdida (100€ coste vs 60€ venta)
        costeAlmacenamiento: 20  // Coste por saco por ronda
    },
    [ARABICA]: {  // 'B' - Arábica
        nombre: "Arábica",
        costePlantacion: 1000,
        tiempoCrecimiento: 2,
        produccionSacos: 3,
        // coste real 333€/saco (1000/3); 530€ base asegura +20-30% en caso normal.
        precioVentaEmergencia: 530,  // antes 200 - daba perdida (333€ coste vs 200€ venta)
        costeAlmacenamiento: 30  // Coste por saco por ronda
    },
    [GEISHA]: {  // 'E' - Geisha
        nombre: "Geisha",
        // Recalibracion sept. 2026: Geisha era inviable en contratos (1 saco/parcela,
        // 4 rondas, 3000€). Ahora 2 sacos/parcela y 3 rondas -> coste/saco 1000€
        // (2000/2), producir 5 = 3 plantaciones = 6000€ y cerrable en 12 rondas.
        costePlantacion: 2000,       // antes 3000
        tiempoCrecimiento: 3,        // antes 4
        produccionSacos: 2,          // antes 1
        // coste real 1000€/saco (2000/2); 1600€ base asegura +20-30% en caso normal.
        precioVentaEmergencia: 1600, // antes 300 - daba perdida enorme (1000€ coste vs 300€ venta)
        costeAlmacenamiento: 40      // antes 50
    },
    [BLEND]: {  // 'M' - Blend de la Casa (NO cultivable)
        nombre: "Blend de la Casa",
        costePlantacion: null,       // no se planta: validateAction PLANTAR lo rechaza por costePlantacion null
        tiempoCrecimiento: null,
        produccionSacos: 0,
        // No se planta: coste real son los ingredientes (2 Robusta + 1 Arabica ~=178€/saco)
        // mas la barrera de entrada (Laboratorio + investigar receta, 2000€). Se mantiene
        // el orden Robusta < Arabica < Blend < Geisha para que la inversion en Blend
        // rinda claramente por encima de plantar Arabica.
        precioVentaEmergencia: 1000, // Entre Arabica (530) y Geisha (1600)
        costeAlmacenamiento: 35      // Entre Arabica (30) y Geisha (50); cuenta para el exceso de almacen
    }
};

// Exportar variedades globalmente
window.variedades = variedades;

const costeTostadoras = {
    [ROBUSTA]: 1500,  // 'A'
    [ARABICA]: 2000,  // 'B'
    [GEISHA]: 2500    // 'E'
};

// Exportar costeTostadoras globalmente
window.costeTostadoras = costeTostadoras;

// ===================================
// TABLEROS DE JUGADOR ASIMETRICOS (PAISES)
// ===================================
// Cada pais es una "carta de tablero" con 1-2 overrides tematicos fuertes sobre las
// tablas base (variedades/procesos/costeTostadoras), no un perfil completo con
// muchos ajustes menores: mas facil de leer en una carta fisica y de razonar al
// elegir tablero. Las tablas base nunca se mutan -- rules.getVariedadesJugador /
// getProcesosJugador / getCosteTostadorasJugador fusionan base+overrides bajo
// demanda para el jugador que este consultando. Los overrides son parciales: solo
// los campos mencionados cambian, el resto de cada variedad/proceso sigue siendo
// el valor base.
// Cada pais lleva ademas `bandera` (imagen en /public), `bonusTexto` (resumen corto
// del override para la UI) y `lore` (razon historica real, resumida de
// 2026_07_20_PAISES_LORE.md) -- se muestran en el hover del modal de seleccion de pais.
const paisesConfig = {
    BRASIL: {
        nombre: "Brasil",
        bandera: "flag_brasil.png",
        bonusTexto: "Robusta: plantar 500€ → 400€",
        lore: "Mayor productor mundial desde el siglo XIX, cuando llevó el cultivo a escala industrial. Sembrar café ahí es más barato por volumen.",
        overridesVariedades: { [ROBUSTA]: { costePlantacion: 400 } }
    },
    VIETNAM: {
        nombre: "Vietnam",
        bandera: "flag_vietnam.png",
        bonusTexto: "Empiezas con la tostadora de Robusta ya construida (ahorras 1500€)",
        lore: "Pasó de productor marginal a segundo exportador mundial en unas décadas, casi todo Robusta para café industrial e instantáneo. Infraestructura de tueste lista desde el minuto uno.",
        // La tostadora es por variedad, no por proceso (ambos procesos comparten
        // la tostadora de una variedad) -- Vietnam empieza con la de Robusta ya
        // construida (ahorra 1500€), coherente con ser el mayor productor mundial
        // de Robusta y poder tostarla industrialmente desde la ronda 1.
        tostadoraGratisInicial: ROBUSTA
    },
    COLOMBIA: {
        nombre: "Colombia",
        bandera: "flag_colombia.png",
        bonusTexto: "Arábica: +40€/saco al vender en el mercado de emergencia",
        lore: "Construyó su identidad cafetera entera alrededor del Arábica lavado de alta calidad, con marca país reconocida mundialmente. Ese prestigio se paga mejor.",
        overridesVariedades: { [ARABICA]: { precioVentaEmergencia: 570 } }  // base 530 + 40
    },
    INDONESIA: {
        nombre: "Indonesia",
        bandera: "flag_indonesia.png",
        bonusTexto: "Tostado Industrial: −5€/saco procesado",
        lore: "Histórico productor de Robusta y de cafés de proceso húmedo particular, con una industria de procesado a gran volumen muy consolidada para exportación e instantáneo.",
        overridesProcesos: { TOSTADO_INDUSTRIAL: { costeProcesado: 25 } }
    },
    ETIOPIA: {
        nombre: "Etiopía",
        bandera: "flag_etiopia.png",
        bonusTexto: "Geisha: plantar 2000€ → 1600€",
        lore: "Cuna genética del café: todas las variedades Arábica del mundo, la Geisha incluida, descienden de bosques etíopes. Cultivar variedades finas allí es más natural y barato.",
        // Recalibracion sept. 2026 (v2): el bonusTexto original ("3000->2500") y el
        // override (2500) quedaron desfasados cuando el costePlantacion base de Geisha
        // bajo de 3000 a 2000 (ver GEISHA en variedades) - Etiopia terminaba ENCARECIENDO
        // la Geisha 500€ en vez de abaratarla. Mismo descuento relativo (400€) sobre el base actual.
        overridesVariedades: { [GEISHA]: { costePlantacion: 1600 } }
    },
    UGANDA: {
        nombre: "Uganda",
        bandera: "flag_uganda.png",
        bonusTexto: "Robusta: 5 → 6 sacos por parcela",
        lore: "Uno de los mayores exportadores de Robusta de África, con altitud y suelo volcánico especialmente favorables para esta variedad. Más producción por parcela plantada.",
        overridesVariedades: { [ROBUSTA]: { produccionSacos: 6 } }
    },
    INDIA: {
        nombre: "India",
        bandera: "flag_india.png",
        bonusTexto: "Tostadora de Arábica: 2000€ → 1700€",
        lore: "Café cultivado bajo sombra junto a especias (el \"Monsooned Malabar\"), con una industria artesanal de tueste de largo recorrido y menor coste de montaje.",
        overridesCosteTostadoras: { [ARABICA]: 1700 }
    },
    HONDURAS: {
        nombre: "Honduras",
        bandera: "flag_honduras.png",
        // Balance sept. 2026: tiempoCrecimiento 2->1 duplicaba los ciclos de cosecha de
        // Arabica por ronda sin coste alguno (bonus de "tiempo", el recurso mas escaso
        // del juego), muy por encima del resto de paises (descuentos puntuales o +20%
        // de produccion). Se sube costePlantacion 1000->2000€ para igualar el coste
        // efectivo por saco-ronda al de la Arabica base (1000€/2 rondas = 2000€/1 ronda
        // al mismo ritmo de sacos/ronda): sigue siendo mas RAPIDA (interesante si el
        // dinero no es el limitante), pero ya no es objetivamente mejor.
        bonusTexto: "Arábica: crece en 1 ronda en vez de 2 (cuesta 2000€ en vez de 1000€)",
        lore: "Mayor productor de Centroamérica y de los que más rápido ha crecido en volumen en dos décadas, con ciclos de cultivo optimizados y alta densidad de plantación.",
        overridesVariedades: { [ARABICA]: { tiempoCrecimiento: 1, costePlantacion: 2000 } }
    }
};

window.paisesConfig = paisesConfig;

// ===================================
// SISTEMA DE ALMACENAMIENTO
// ===================================
const almacenamientoConfig = {
    capacidadBase: 20,        // Capacidad gratis inicial
    costeSilo: 2500,          // Coste de cada silo
    capacidadPorSilo: 15,     // +15 sacos por silo
    limiteSilos: 5,           // Máximo 5 silos por jugador
    excesoMaximoGratis: 10    // Hasta 10 sacos de exceso pagan tarifa, más de 10 → venta forzada
};

// Exportar configuración
window.almacenamientoConfig = almacenamientoConfig;

// ===================================
// LOSETAS DE INFRAESTRUCTURA
// ===================================
// Cada edificio ocupa exactamente 1 casilla de una cuadricula personal 3x3 (9
// casillas), en vez de solo "comprar y activar un flag" — es la version fisica de
// las inversiones que ya proponia el README (Cafeteria, Centro de procesamiento,
// Almacen ampliado), con sus efectos originales en % traducidos a bonos fijos en
// euros (mismo patron que el evento "Pico de demanda", +20€/saco). Limite de 2
// losetas por jugador, aunque el grid tenga 9 casillas libres, para dejar hueco a
// futuros tipos sin tocar el limite. Construir una loseta junto a otra ya ocupada
// (vecino ortogonal, no diagonal) da un bono unico de adyacencia en el momento de
// construir — no se recalcula ronda a ronda.
const infraestructuraConfig = {
    tamanoGrid: 3,              // Cuadricula 3x3 = 9 casillas
    limiteLosetas: 4,           // Maximo 4 edificios por jugador (Lab + Taller + 3 originales no caben en 2)
    bonoAdyacencia: 150,        // EUR fijos al construir junto a otra loseta ocupada
    tipos: {
        CAFETERIA: {
            nombre: "Cafetería Propia",
            // Balance sept. 2026 (2a vuelta): a 8000€ el coste original NO se amortizaba
            // en la partida solo con la renta (7 cobros x 500€ = 3500€, menos de la
            // mitad) pese a lo que decia el comentario viejo. Bajado a 2000€: las 7
            // rentas posibles (rondas 2-8) cubren el coste exacto en 4 rondas, y el
            // bono por saco vendido queda como beneficio neto extra encima.
            costeConstruccion: 2000,
            bonoVentaVerdePorSaco: 15,  // Antes +20% venta café verde; ahora fijo en EUR/saco
            // Ingreso pasivo: +500€ automaticos al iniciar cada ronda >=2 si tienes la
            // loseta. La mejora cafeteria_plus del Taller NO dobla la renta (solo
            // bonoVentaVerdePorSaco).
            rentaPorRonda: 500
        },
        CENTRO_PROCESAMIENTO: {
            nombre: "Centro de Procesamiento",
            costeConstruccion: 6000,
            descuentoProcesadoPorSaco: 10  // Antes -15% coste procesado; ahora fijo en EUR/saco
        },
        ALMACEN_AMPLIADO: {
            nombre: "Almacén Ampliado",
            costeConstruccion: 4000,
            bonoCapacidadSacos: 50      // Ya era entero en el README, sin cambios
        },
        // Laboratorio y Taller no tienen efecto pasivo: su "efecto" es habilitar una
        // accion (INVESTIGAR_VARIEDAD / MEJORAR_INFRAESTRUCTURA). El gate es
        // tieneLoseta(jugador, 'LABORATORIO' | 'TALLER'). Se colocan en el grid como
        // cualquier otra loseta (ocupan casilla, cuentan para el limite, dan bono de
        // adyacencia).
        LABORATORIO: {
            nombre: "Laboratorio de Variedades",
            costeConstruccion: 5000,
            desbloqueaInvestigacion: true
        },
        TALLER: {
            nombre: "Taller de Ingeniería",
            costeConstruccion: 5000,
            desbloqueaMejoras: true
        }
    }
};

window.infraestructuraConfig = infraestructuraConfig;

// ===================================
// INVESTIGACION DE VARIEDADES (Laboratorio)
// ===================================
// Cada mejora es una "carta de investigacion": coste fijo en €, 1 PA, repetible
// (salvo las marcadas `unico`). Aplica un DELTA entero permanente sobre una variedad
// del jugador, que se acumula en jugador.mejoras.variedades y lo SUMA
// rules.getVariedadesJugador encima de base+pais (nunca reemplaza). Numeros
// calibrados contra: dinero inicial 6000€, plantar Robusta 500€/Arabica
// 1000€/Geisha 2000€, contratos 150-11500€, silo 2500€, losetas 2000-6000€.
// Coste 1200€/mejora ≈ pago de un contrato pequeno-mediano: tras construir el
// Laboratorio (5000€) el jugador necesita ingresos de contratos antes de investigar.
const investigacionVariedadesConfig = {
    coste: 1200,
    paRequeridos: 1,
    mejoras: [
        { id: 'robusta_saco',   variedad: 'A', campo: 'produccionSacos',       delta: 1,    nombre: "Robusta resistente",     descripcion: "+1 saco por parcela de Robusta" },
        { id: 'arabica_saco',   variedad: 'B', campo: 'produccionSacos',       delta: 1,    nombre: "Arábica productiva",     descripcion: "+1 saco por parcela de Arábica" },
        { id: 'geisha_barata',  variedad: 'E', campo: 'costePlantacion',       delta: -400, nombre: "Vivero de Geisha",       descripcion: "-400€ al plantar Geisha" },
        { id: 'arabica_rapida', variedad: 'B', campo: 'tiempoCrecimiento',     delta: -1,   nombre: "Arábica de ciclo corto", descripcion: "Arábica crece 1 ronda menos", unico: true },
        { id: 'robusta_precio', variedad: 'A', campo: 'precioVentaEmergencia', delta: 10,   nombre: "Marca de Robusta",       descripcion: "+10€/saco al vender Robusta en emergencia" },
        // No aplica un delta de variedad: pone jugador.mejoras.blendDesbloqueado = true.
        { id: 'desarrollar_blend', efecto: 'blend', coste: 2000, unico: true, nombre: "Desarrollar el Blend de la Casa", descripcion: "Desbloquea la receta de mezcla (2 Robusta + 1 Arábica → 3 Blend)" }
    ]
};

window.investigacionVariedadesConfig = investigacionVariedadesConfig;

// ===================================
// MEJORAS DE INFRAESTRUCTURA (Taller)
// ===================================
// Con la loseta TALLER construida, el jugador puede comprar mejoras de infraestructura.
// Cada una es una "carta" con coste fijo + 1 PA. `efecto` es un arbol de deltas que se
// SUMA en jugador.mejoras (rules.getInfraTipoConfig / getCapacidadPorSilo /
// getProcesosJugador / getCosteTostadorasJugador los leen). Cuatro familias:
//   - silos: capacidad por silo / limite de silos por encima del tope base
//   - tostadoras: abaratar compra o mejorar el ratio de una receta
//   - losetas: doblar el efecto de una loseta ya construida (requiereLoseta)
//   - eventos: mitigar el efecto negativo de una carta de evento (Plagas -2->-1, etc.)
// `unico` = 1 sola vez; `maxVeces` = tope de compras; sin flag = repetible libre.
// Calibracion: 1000-2500€/mejora sobre el Taller (5000€); realista 3-5 mejoras/partida.
const mejorasInfraestructuraConfig = {
    paRequeridos: 1,
    mejoras: [
        // --- silos ---
        { id: 'silo_capacidad', familia: 'silos', coste: 1500, repetible: true,
          efecto: { infra: { capacidadPorSilo: 3 } },
          nombre: "Silos de alta densidad", descripcion: "+3 sacos por silo (sobre los 15 base)" },
        { id: 'silo_limite', familia: 'silos', coste: 2500, maxVeces: 3,
          efecto: { infra: { limiteSilos: 1 } },
          nombre: "Concesión de terreno", descripcion: "+1 al máximo de silos (base 5, tope 8)" },
        // --- tostadoras ---
        { id: 'tostadora_barata', familia: 'tostadoras', coste: 1000, unico: true,
          efecto: { roasterCosts: { A: -300, B: -300, E: -300 } },
          nombre: "Compra al por mayor", descripcion: "-300€ en cada tostadora aún no comprada" },
        { id: 'receta_industrial', familia: 'tostadoras', coste: 2000, unico: true,
          efecto: { procesos: { TOSTADO_INDUSTRIAL: { loteSalida: 1 } } },
          nombre: "Calibrado de tueste industrial", descripcion: "Tostado industrial: 9 → 10 sacos por lote" },
        { id: 'receta_artesanal', familia: 'tostadoras', coste: 2000, unico: true,
          efecto: { procesos: { TOSTADO_ARTESANAL: { costeProcesado: -10 } } },
          nombre: "Optimización artesanal", descripcion: "Tostado artesanal: -10€/saco procesado" },
        // --- losetas ---
        { id: 'cafeteria_plus', familia: 'losetas', coste: 1800, unico: true, requiereLoseta: 'CAFETERIA',
          efecto: { infra: { CAFETERIA: { bonoVentaVerdePorSaco: 15 } } },
          nombre: "Ampliación de cafetería", descripcion: "Cafetería Propia: +15€/saco (total 30€)" },
        { id: 'centro_plus', familia: 'losetas', coste: 1800, unico: true, requiereLoseta: 'CENTRO_PROCESAMIENTO',
          efecto: { infra: { CENTRO_PROCESAMIENTO: { descuentoProcesadoPorSaco: 10 } } },
          nombre: "Línea de procesado extra", descripcion: "Centro de Procesamiento: -10€/saco (total 20€)" },
        { id: 'almacen_plus', familia: 'losetas', coste: 1800, unico: true, requiereLoseta: 'ALMACEN_AMPLIADO',
          efecto: { infra: { ALMACEN_AMPLIADO: { bonoCapacidadSacos: 50 } } },
          nombre: "Segunda nave", descripcion: "Almacén Ampliado: +50 sacos (total 100)" },
        // --- defensa contra eventos ---
        { id: 'def_plagas', familia: 'eventos', coste: 1500, unico: true,
          efecto: { eventos: { plagas: 1 } },
          nombre: "Control fitosanitario", descripcion: "Plagas: pierdes 1 saco de Robusta en vez de 2" },
        { id: 'def_huelga', familia: 'eventos', coste: 2000, unico: true,
          efecto: { eventos: { huelga: 2 } },
          nombre: "Convenio laboral", descripcion: "Huelga: el tostado industrial pierde 3 sacos en vez de 5" }
    ]
};

window.mejorasInfraestructuraConfig = mejorasInfraestructuraConfig;

// Definición de los procesos de transformación como "recetas de carta": cada una
// convierte un lote fijo de sacos verdes en un lote fijo de sacos tostados (nunca una
// fraccion redondeada de una cantidad arbitraria). En mesa fisica esto es literalmente
// una carta: "5 sacos verdes -> 4 sacos tostados, coste 35E/saco verde, requiere
// tostadora". Anadir un proceso nuevo (p.ej. fermentado) es imprimir una carta mas con
// su propio loteEntrada/loteSalida, sin tocar ninguna formula.
// Ambos procesos PIERDEN sacos al tostar (el tueste real siempre pierde masa por
// evaporacion, nunca la gana): artesanal pierde mas (cuidado artesanal, menor volumen)
// que industrial (mas eficiente en volumen, pero sigue perdiendo masa).
const procesos = {
    TOSTADO_ARTESANAL: {
        nombre: "Tostado Artesanal",
        costeInversion: 2000,  // Comprar tostadora
        costeProcesado: 35,    // Coste por saco verde de entrada
        tiempoProcesado: 1,
        loteEntrada: 5,        // Sacos verdes consumidos por lote
        loteSalida: 4,         // Sacos tostados producidos por lote (ratio 0.8, pierde 20%)
        lotesMaximos: null,    // Sin tope de lotes por accion
        paRequeridos: 1
    },
    TOSTADO_INDUSTRIAL: {
        nombre: "Tostado Industrial",
        costeInversion: 5000,
        costeProcesado: 30,
        tiempoProcesado: 1,
        loteEntrada: 10,       // Sacos verdes consumidos por lote
        loteSalida: 9,         // Sacos tostados producidos por lote (ratio 0.9, pierde 10%)
        lotesMaximos: 2,       // Hasta 2 lotes por accion (20 sacos verdes max)
        paRequeridos: 1
    },
    // Receta de MEZCLA (no de tueste): combina granos verdes de varias variedades en
    // sacos "verde_M". A diferencia del tueste, mezclar NO pierde masa (3 -> 3). No
    // requiere tostadora; requiere haber desbloqueado el blend en el Laboratorio
    // (jugador.mejoras.blendDesbloqueado). Es una accion propia (MEZCLAR_BLEND /
    // mezclarBlend), NO pasa por procesarCafe -- por eso `granosEntrada` con varios
    // granos y `salidaKey` distinto de la entrada no rompen ningun supuesto.
    BLEND_CASA: {
        nombre: "Blend de la Casa",
        esBlend: true,
        requiereLaboratorio: true,
        granosEntrada: { A: 2, B: 1 },   // por lote: 2 verde_A + 1 verde_B
        loteEntradaTotal: 3,             // suma de granosEntrada, para helpers/UI
        loteSalida: 3,                   // 3 sacos verde_M por lote (sin perdida)
        salidaKey: 'verde_M',
        costeProcesado: 20,              // EUR por saco de entrada (60 EUR/lote)
        lotesMaximos: null,
        paRequeridos: 1
    }
};
//    CERTIFICADO: { nombre: "Certificado (Extra)", costeInversion: 2000, tiempoProcesado: 1, loteEntrada: X, loteSalida: Y }

window.procesos = procesos;

// Multiplicador para vender cafe TOSTADO al mercado (sobre el precio del verde de esa
// variedad). Red de seguridad: peor que cualquier contrato, pero evita quedarse con
// tostado invendible. El verde se vende al precio de mercado tal cual.
const MULT_VENTA_TOSTADO = 1.3;
window.MULT_VENTA_TOSTADO = MULT_VENTA_TOSTADO;

// ===================================
// OXIGENO ECONOMICO (recalibracion sept. 2026)
// ===================================
// La partida tiene 24 PA en total (3/ronda x 8) y el turno pasa tras cada accion, asi
// que cada PA en montar el negocio no genera ingreso y la quiebra es facil. Estas
// palancas dan aire sin trivializar: los numeros viven aqui para poder recalibrar sin
// tocar logica (plan B si la partida se vuelve trivial: renta 500->300, prestamo
// 3600->3900, dinero inicial 6000->5500).

// Venta gratuita: la 1a VENDER al mercado de cada turno no cuesta PA (las siguientes
// si). Se cuenta en jugador.ventasGratisUsadas y se resetea en cambiarTurno / iniciarRonda.
const VENTA_GRATIS_POR_TURNO = 1;
window.VENTA_GRATIS_POR_TURNO = VENTA_GRATIS_POR_TURNO;

// Prestamo de emergencia: una vez por partida, 0 PA. Recibes `importe` ya; al terminar
// la ronda maxRondas se resta `devolucion` (interes 20%) ANTES de determinar el ganador
// (rules.liquidarPrestamos, llamado en finalizarPartida). Colchon anti-quiebra, no jugada.
const prestamoConfig = { importe: 3000, devolucion: 3600 };
window.prestamoConfig = prestamoConfig;

// Alquiler forzoso de instalaciones del rival: si el rival tiene la tostadora (de una
// variedad) o la Cafeteria y tu no, puedes usarla pagando una tarifa fija POR USO que
// va integra al dueño. No hay negociacion: el dueño no puede negarse ni fijar precio.
//   - tostadora: se suma al coste de PROCESAR_CAFE (ademas del coste de procesado normal).
//     La tarifa depende del GRANO (proporcional al coste de montar esa tostadora: Robusta
//     1500€ · Arabica 2000€ · Geisha 2500€) y del PROCESO (artesanal > industrial, porque
//     el tostado artesanal paga mas por saco en los contratos que el industrial - ver
//     plantillasContratos: Arabica artesanal ~1017€/saco vs industrial ~893-972€/saco).
//   - cafeteria: al vender VERDE cobras el bonoVentaVerdePorSaco base (15€/saco) pero
//     pagas esta tarifa al dueño (neto positivo a partir de ~10 sacos).
const alquilerConfig = {
    tostadora: {
        [ROBUSTA]: { TOSTADO_INDUSTRIAL: 250, TOSTADO_ARTESANAL: 350 },
        [ARABICA]: { TOSTADO_INDUSTRIAL: 350, TOSTADO_ARTESANAL: 500 },
        [GEISHA]:  { TOSTADO_INDUSTRIAL: 450, TOSTADO_ARTESANAL: 600 }
    },
    cafeteria: 150
};
window.alquilerConfig = alquilerConfig;

// ===================================
// PLANTILLAS DE CONTRATOS
// ===================================
// Cada plantilla es una "carta de contrato" impresa: cantidad, tipo de cafe y pago
// son valores fijos, no derivados de una formula en tiempo de juego.
//
// REGLA DE PAGO (recalibracion sept. 2026, sustituye a la de julio que dejo muchos
// contratos con margen negativo). Formula de DISENO -- NO se ejecuta en juego, los
// pagos de abajo ya estan calculados y redondeados a multiplos de 50:
//
//   pago = coste_saco(grano, tipo) * cantidad * 2  +  300 * PV_del_contrato
//
//   coste_saco VERDE = costePlantacion / produccionSacos
//       Robusta  500/5 = 100 · Arabica 1000/3 ~= 333 · Geisha 2000/2 = 1000
//   coste_saco TOSTADO ARTESANAL = (coste_verde + 35) * 1.25   (merma 20%, 5->4)
//       Robusta ~= 169 · Arabica ~= 460 · Geisha ~= 1294
//   coste_saco TOSTADO INDUSTRIAL = (coste_verde + 30) * 1.111  (merma 10%, 10->9)
//       Robusta ~= 144 · Arabica ~= 403
//
//   PV_del_contrato: formula en contratos.js (crearContrato), INTACTA --
//       cant<=2 -> 1 ; grandes -> 3+floor(cant/4) ; resto -> 2+floor(cant/3)
//
// Invariantes: multiplos de 50 · Geisha>Arabica>Robusta · tostado>verde ·
// mas cantidad = mas pago · margen (pago - coste) >= 0.
const plantillasContratos = {
    pequenos: [
        { cantidad: 1, tipo: "verde", granos: ['A', 'B', 'E'], pagos: { A: 500, B: 950, E: 2600 }, nombres: ["Mercado Local", "Cafeteria Vecina", "Comprador Privado"] },
        { cantidad: 2, tipo: "verde", granos: ['A', 'B'], pagos: { A: 700, B: 1650 }, nombres: ["Distribuidor Local", "Exportador Pequeño"] },
        { cantidad: 3, tipo: "tostado_artesanal", granos: ['A', 'B'], pagos: { A: 1600, B: 3350 }, nombres: ["Boutique Local", "Cafeteria Premium"] },
        { cantidad: 4, tipo: "verde", granos: ['A'], pagos: { A: 1400 }, nombres: ["Mercado Local", "Distribuidor Local"] }
    ],
    medianos: [
        { cantidad: 5, tipo: "verde", granos: ['A', 'B', 'E'], pagos: { A: 1600, B: 3950, E: 10600 }, nombres: ["Mercado Local", "Distribuidor Local"] },
        { cantidad: 6, tipo: "tostado_artesanal", granos: ['B', 'E'], pagos: { B: 6100, E: 16150 }, nombres: ["Boutique Local", "Cafeteria Premium"] },
        { cantidad: 7, tipo: "tostado_industrial", granos: ['A', 'B'], pagos: { A: 2600, B: 6250 }, nombres: ["Supermercados Regionales", "Cadenas de Cafeterias"] },
        { cantidad: 8, tipo: "verde", granos: ['A', 'B'], pagos: { A: 2200, B: 5950 }, nombres: ["Distribuidor Local", "Mercado Local"] }
    ],
    grandes: [
        { cantidad: 9, tipo: "tostado_industrial", granos: ['A', 'B'], pagos: { A: 4100, B: 8750 }, nombres: ["Supermercados Internacionales", "Cadenas Globales"] },
        { cantidad: 10, tipo: "verde", granos: ['A', 'E'], pagos: { A: 3500, E: 21500 }, nombres: ["Mercado Local", "Distribuidor Local"] },
        { cantidad: 11, tipo: "tostado_artesanal", granos: ['B', 'E'], pagos: { B: 11600, E: 30000 }, nombres: ["Boutique Local", "Exportacion Gourmet"] },
        { cantidad: 12, tipo: "tostado_industrial", granos: ['A'], pagos: { A: 5250 }, nombres: ["Supermercados USA", "Cadenas Globales"] }
    ]
};

window.plantillasContratos = plantillasContratos;

// ===================================
// REPUTACION DE CLIENTES
// ===================================
// Carril de casillas por categoria de contrato (pequenos/medianos/grandes), no un
// contador numerico comparado contra umbrales: cada contrato cumplido de una
// categoria avanza 1 casilla su carril; al llenar el carril se cobra un bono fijo en
// euros y el carril vuelve a 0. Es la version fisica de "fidelizar clientes" del
// mismo tipo de cliente (categoria), no de 13 clientes individuales distintos, para
// que sean solo 3 carriles imprimibles por jugador. Bonos = media de los pagos nuevos
// (recalibracion sept. 2026) por categoria, SIN contar los contratos de Geisha (son
// atipicos y desproporcionados). Redondeado a multiplos de 50.
const reputacionConfig = {
    casillasPorCarril: 4,
    bonoPorCategoria: { pequenos: 900, medianos: 4100, grandes: 6650 }
};

window.reputacionConfig = reputacionConfig;

// ===================================
// EVENTOS DE RONDA
// ===================================

// Cada evento es una carta con un efecto absoluto y simple (sacos, euros o PA de
// mas/menos), no un porcentaje: en mesa fisica "pierdes 2 sacos" se lee y se aplica
// directo, mientras que "-30% produccion" obliga a calcular sobre una cantidad
// variable cada vez. Los valores estan calibrados para aproximar el impacto medio
// que tenian los multiplicadores originales sobre una cosecha/venta tipica.
const eventosRonda = [
    {
        id: 'plagas',
        nombre: 'Plagas',
        descripcion: '-2 sacos en tu proxima cosecha de Robusta',
        badge: 'PL',
        color: '#c05b5b',
        efectos: { produccionBonus: { [ROBUSTA]: -2 } }
    },
    {
        id: 'lluvias',
        nombre: 'Lluvias',
        descripcion: '+1 saco extra en tu proxima cosecha de Arábica',
        badge: 'LL',
        color: '#4a90a4',
        efectos: { produccionBonus: { [ARABICA]: 1 } }
    },
    {
        id: 'pico_demanda',
        nombre: 'Pico de demanda',
        descripcion: '+20€ por cada saco vendido esta ronda',
        badge: 'PD',
        color: '#d18b2a',
        efectos: { precioMercadoBonus: 20 }
    },
    {
        id: 'festival',
        nombre: 'Festival',
        descripcion: '+1 PA para todos esta ronda',
        badge: 'FV',
        color: '#6f8f4e',
        efectos: { bonusPA: 1 }
    },
    {
        id: 'huelga',
        nombre: 'Huelga',
        descripcion: 'El tostado industrial produce 5 sacos menos esta ronda',
        badge: 'HG',
        color: '#6b6b6b',
        efectos: { rendimientoIndustrialBonus: -5 }
    }
];

window.eventosRonda = eventosRonda;

