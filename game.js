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
    maxRondas: 8, // Provisional
    objetivoPV: 20,
    objetivoContratos: 8,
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
        dinero: 5000,
        puntosVictoria: 0,
        contratosCompletados: 0,
        reputacionClientes: { pequenos: 0, medianos: 0, grandes: 0 },
        paRestantes: 0,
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
        dinero: 5000,
        puntosVictoria: 0,
        contratosCompletados: 0,
        reputacionClientes: { pequenos: 0, medianos: 0, grandes: 0 },
        paRestantes: 0,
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
        precioVentaEmergencia: 60,  // Antes 100 - Pérdida de 20€/saco
        costeAlmacenamiento: 20  // Coste por saco por ronda
    },
    [ARABICA]: {  // 'B' - Arábica
        nombre: "Arábica",
        costePlantacion: 1000,
        tiempoCrecimiento: 2,
        produccionSacos: 3,
        precioVentaEmergencia: 200,  // Antes 250 - Pérdida de 100€/saco
        costeAlmacenamiento: 30  // Coste por saco por ronda
    },
    [GEISHA]: {  // 'E' - Geisha
        nombre: "Geisha",
        costePlantacion: 3000,
        tiempoCrecimiento: 4,
        produccionSacos: 1,
        precioVentaEmergencia: 400,  // Antes 600 - Pérdida significativa
        costeAlmacenamiento: 50  // Coste por saco por ronda
    },
    [BLEND]: {  // 'M' - Blend de la Casa (NO cultivable)
        nombre: "Blend de la Casa",
        costePlantacion: null,       // no se planta: validateAction PLANTAR lo rechaza por costePlantacion null
        tiempoCrecimiento: null,
        produccionSacos: 0,
        precioVentaEmergencia: 260,  // Entre Arabica (200) y Geisha (400); su propio mercado, menos saturado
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
        overridesVariedades: { [ARABICA]: { precioVentaEmergencia: 240 } }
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
        bonusTexto: "Geisha: plantar 3000€ → 2500€",
        lore: "Cuna genética del café: todas las variedades Arábica del mundo, la Geisha incluida, descienden de bosques etíopes. Cultivar variedades finas allí es más natural y barato.",
        overridesVariedades: { [GEISHA]: { costePlantacion: 2500 } }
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
        bonusTexto: "Arábica: crece en 1 ronda en vez de 2",
        lore: "Mayor productor de Centroamérica y de los que más rápido ha crecido en volumen en dos décadas, con ciclos de cultivo optimizados y alta densidad de plantación.",
        overridesVariedades: { [ARABICA]: { tiempoCrecimiento: 1 } }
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
            costeConstruccion: 8000,
            bonoVentaVerdePorSaco: 15   // Antes +20% venta café verde; ahora fijo en EUR/saco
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
// calibrados contra: dinero inicial 5000€, plantar Robusta 500€/Arabica
// 1000€/Geisha 3000€, contratos 150-11500€, silo 2500€, losetas 4000-8000€.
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

// ===================================
// PLANTILLAS DE CONTRATOS
// ===================================
// Cada plantilla es una "carta de contrato" impresa: cantidad, tipo de cafe y pago
// son valores fijos, no derivados de una formula en tiempo de juego (antes
// contratos.js calculaba el pago con 3 multiplicadores decimales encadenados
// (rareza x volumen x proceso) que ademas producian una escala muy descompensada
// entre variedades, p.ej. 1 saco de Geisha pagaba 9x mas que 1 saco de Robusta y
// los contratos grandes de Geisha llegaban a pagar decenas de miles de euros muy
// por encima del dinero inicial de 5000E). Los pagos de abajo estan reequilibrados
// a un rango jugable, preservando el orden relativo: Geisha > Arabica > Robusta,
// tostado > verde, mas cantidad = mas pago.
const plantillasContratos = {
    pequenos: [
        { cantidad: 1, tipo: "verde", granos: ['A', 'B', 'E'], pagos: { A: 150, B: 300, E: 900 }, nombres: ["Mercado Local", "Cafeteria Vecina", "Comprador Privado"] },
        { cantidad: 2, tipo: "verde", granos: ['A', 'B'], pagos: { A: 280, B: 550 }, nombres: ["Distribuidor Local", "Exportador Pequeño"] },
        { cantidad: 3, tipo: "tostado_artesanal", granos: ['A', 'B'], pagos: { A: 350, B: 650 }, nombres: ["Boutique Local", "Cafeteria Premium"] },
        { cantidad: 4, tipo: "verde", granos: ['A'], pagos: { A: 500 }, nombres: ["Mercado Local", "Distribuidor Local"] }
    ],
    medianos: [
        { cantidad: 5, tipo: "verde", granos: ['A', 'B', 'E'], pagos: { A: 600, B: 1600, E: 5500 }, nombres: ["Mercado Local", "Distribuidor Local"] },
        { cantidad: 6, tipo: "tostado_artesanal", granos: ['B', 'E'], pagos: { B: 2300, E: 7200 }, nombres: ["Boutique Local", "Cafeteria Premium"] },
        { cantidad: 7, tipo: "tostado_industrial", granos: ['A', 'B'], pagos: { A: 1400, B: 2900 }, nombres: ["Supermercados Regionales", "Cadenas de Cafeterias"] },
        { cantidad: 8, tipo: "verde", granos: ['A', 'B'], pagos: { A: 950, B: 2500 }, nombres: ["Distribuidor Local", "Mercado Local"] }
    ],
    grandes: [
        { cantidad: 9, tipo: "tostado_industrial", granos: ['A', 'B'], pagos: { A: 1750, B: 3600 }, nombres: ["Supermercados Internacionales", "Cadenas Globales"] },
        { cantidad: 10, tipo: "verde", granos: ['A', 'E'], pagos: { A: 1150, E: 9500 }, nombres: ["Mercado Local", "Distribuidor Local"] },
        { cantidad: 11, tipo: "tostado_artesanal", granos: ['B', 'E'], pagos: { B: 4600, E: 11500 }, nombres: ["Boutique Local", "Exportacion Gourmet"] },
        { cantidad: 12, tipo: "tostado_industrial", granos: ['A'], pagos: { A: 2300 }, nombres: ["Supermercados USA", "Cadenas Globales"] }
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
// que sean solo 3 carriles imprimibles por jugador. Bonos calibrados como el pago
// medio real de cada categoria en plantillasContratos, redondeado a multiplos de 50.
const reputacionConfig = {
    casillasPorCarril: 4,
    bonoPorCategoria: { pequenos: 450, medianos: 2750, grandes: 4900 }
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

