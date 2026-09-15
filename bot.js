// bot.js - IA de un jugador, logica pura (sin DOM), compartida entre juego y tests.
// Decide una accion (actionType, actionData) dado el estado del juego, usando el mismo
// vocabulario que rules.validateAction. No ejecuta nada por si mismo: quien lo llama
// (bot-runner.js en el navegador, o un test) es responsable de aplicar la accion elegida.

(function (global) {
    const rules = (typeof module !== 'undefined' && module.exports)
        ? require('./rules.js')
        : global.rules;

    const NIVELES = ['muy_facil', 'facil', 'medio', 'dificil', 'muy_dificil'];

    function getInventoryKey(tipo, grano) {
        return `${tipo}_${grano}`;
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    // ===================================
    // GENERACION DE ACCIONES CANDIDATAS
    // ===================================
    // Cada candidata trae ya su actionType/actionData listos para ejecutar, mas
    // metadatos (dinero, sacos, etc) que las heuristicas de puntuacion usan para
    // decidir sin tener que recalcular nada.

    function candidatasPlantar(context) {
        const { player, varieties } = context;
        const variedadesJugador = rules.getVariedadesJugador(player, varieties);
        return Object.keys(varieties)
            // costePlantacion null => no cultivable (BLEND): no genera candidata de plantar
            .filter((tipo) => variedadesJugador[tipo].costePlantacion != null)
            .map((tipo) => {
                const variedad = variedadesJugador[tipo];
                return {
                    actionType: 'PLANTAR',
                    actionData: { tipo },
                    variedad,
                    coste: variedad.costePlantacion || 0
                };
            });
    }

    function candidatasVender(context) {
        const { player, varieties, marketPrices, multVentaTostado } = context;
        const ventaGratisPorTurno = Number.isFinite(context.ventaGratisPorTurno) ? context.ventaGratisPorTurno : 1;
        const esGratis = (player.ventasGratisUsadas || 0) < ventaGratisPorTurno;
        const cats = ['verde', 'tostado_artesanal', 'tostado_industrial'];
        const out = [];
        Object.keys(varieties).forEach((tipo) => {
            cats.forEach((categoria) => {
                if (tipo === 'M' && categoria !== 'verde') return;
                const stock = player.inventario?.[getInventoryKey(categoria, tipo)] || 0;
                const precioVerde = marketPrices?.[tipo] ?? 0;
                const precioUnitario = rules.getPrecioVentaMercado
                    ? rules.getPrecioVentaMercado(categoria, precioVerde, multVentaTostado)
                    : (categoria === 'verde' ? precioVerde : Math.round(precioVerde * (multVentaTostado || 1.3)));
                out.push({
                    actionType: 'VENDER',
                    actionData: { tipo, cantidad: stock, categoria },
                    stock,
                    precioUnitario,
                    ingresoTotal: stock * precioUnitario,
                    ventaGratis: esGratis   // la 1a venta del turno no cuesta PA
                });
            });
        });
        return out;
    }

    function candidatasPedirPrestamo(context) {
        if (context.player?.prestamoTomado) return [];
        return [{ actionType: 'PEDIR_PRESTAMO', actionData: {} }];
    }

    function candidatasComprarTostadora(context) {
        const { player, varieties, roasterCosts } = context;
        const costesJugador = rules.getCosteTostadorasJugador(player, roasterCosts);
        return Object.keys(varieties).map((tipo) => ({
            actionType: 'COMPRAR_TOSTADORA',
            actionData: { tipo },
            coste: rules.getRoasterCost(tipo, costesJugador)
        }));
    }

    function candidatasProcesarCafe(context) {
        const { player, players, playerIndex, varieties, processes } = context;
        const procesosJugador = rules.getProcesosJugador(player, processes);
        const candidatas = [];
        Object.keys(varieties).forEach((tipoGrano) => {
            const stock = player.inventario?.[getInventoryKey('verde', tipoGrano)] || 0;
            if (stock <= 0) return;
            // Si no tiene la tostadora propia pero un rival si, procesar sale mas caro
            // (coste de procesado + tarifa de alquiler que cobra el dueño, que depende
            // del grano y del proceso: alquilerConfig.tostadora[grano][proceso]).
            const propia = rules.hasRoaster(player, tipoGrano);
            const alquila = !propia && rules.getRivalConInstalacion(players, playerIndex, 'tostadora', tipoGrano) !== -1;
            Object.keys(processes).forEach((tipoProceso) => {
                const process = procesosJugador[tipoProceso];
                if (process.esBlend) return; // el blend es una accion propia (MEZCLAR_BLEND), no PROCESAR_CAFE
                const capacidad = rules.getProcessingCapacity(process, stock);
                if (capacidad <= 0) return;
                const tarifaAlquiler = context.alquilerConfig?.tostadora?.[tipoGrano]?.[tipoProceso] ?? 0;
                const coste = rules.getProcessingCost(process, capacidad) + (alquila ? tarifaAlquiler : 0);
                candidatas.push({
                    actionType: 'PROCESAR_CAFE',
                    actionData: { tipoGrano, tipoProceso, cantidad: capacidad },
                    process,
                    cantidad: capacidad,
                    coste,
                    alquilaTostadora: alquila
                });
            });
        });
        return candidatas;
    }

    function candidatasCumplirContrato(context) {
        const { contracts } = context;
        return (contracts || []).map((contrato) => ({
            actionType: 'CUMPLIR_CONTRATO',
            actionData: { contratoId: contrato.id },
            contrato
        }));
    }

    function candidatasComprarSilo() {
        return [{ actionType: 'COMPRAR_SILO', actionData: {} }];
    }

    function candidatasConstruirLoseta(context) {
        const { player, infraestructuraConfig } = context;
        if (!infraestructuraConfig) return [];
        const grid = player.activos?.infraestructura?.grid || [];
        const tipos = Object.keys(infraestructuraConfig.tipos || {});
        const candidatas = [];

        grid.forEach((ocupada, casilla) => {
            if (ocupada) return;
            const vecinos = rules.getGridVecinos(casilla, infraestructuraConfig.tamanoGrid);
            const vecinosOcupados = vecinos.filter((indice) => grid[indice]).length;
            const bonoAdyacencia = vecinosOcupados * (infraestructuraConfig.bonoAdyacencia || 0);

            tipos.forEach((tipo) => {
                const tipoConfig = infraestructuraConfig.tipos[tipo];
                candidatas.push({
                    actionType: 'CONSTRUIR_LOSETA',
                    actionData: { tipo, casilla },
                    tipoConfig,
                    coste: tipoConfig.costeConstruccion,
                    bonoAdyacencia
                });
            });
        });

        return candidatas;
    }

    function candidatasInvestigarVariedad(context) {
        const cfg = context.investigacionVariedadesConfig;
        if (!cfg || !cfg.mejoras) return [];
        return cfg.mejoras.map((mejora) => ({
            actionType: 'INVESTIGAR_VARIEDAD',
            actionData: { mejoraId: mejora.id },
            mejora,
            coste: cfg.coste
        }));
    }

    function candidatasMejorarInfraestructura(context) {
        const cfg = context.mejorasInfraestructuraConfig;
        if (!cfg || !cfg.mejoras) return [];
        return cfg.mejoras.map((mejora) => ({
            actionType: 'MEJORAR_INFRAESTRUCTURA',
            actionData: { mejoraId: mejora.id },
            mejora,
            coste: mejora.coste
        }));
    }

    function candidatasMezclarBlend(context) {
        const { player, processes } = context;
        const receta = (processes || {}).BLEND_CASA;
        if (!receta || !receta.granosEntrada) return [];
        const lotesMax = Math.min(...Object.keys(receta.granosEntrada).map((g) =>
            Math.floor((player.inventario?.[getInventoryKey('verde', g)] || 0) / receta.granosEntrada[g])));
        if (!Number.isFinite(lotesMax) || lotesMax < 1) return [];
        const coste = receta.loteEntradaTotal * lotesMax * receta.costeProcesado;
        return [{ actionType: 'MEZCLAR_BLEND', actionData: { lotes: lotesMax }, lotes: lotesMax, coste }];
    }

    function candidatasPasarTurno() {
        return [{ actionType: 'PASAR_TURNO', actionData: {} }];
    }

    // Devuelve solo las candidatas que rules.validateAction acepta para este jugador
    // ahora mismo: es el unico punto de verdad sobre "que puede hacer el bot".
    function generarAccionesLegales(context) {
        const todas = [
            ...candidatasPlantar(context),
            ...candidatasVender(context),
            ...candidatasComprarTostadora(context),
            ...candidatasProcesarCafe(context),
            ...candidatasCumplirContrato(context),
            ...candidatasComprarSilo(),
            ...candidatasPedirPrestamo(context),
            ...candidatasConstruirLoseta(context),
            ...candidatasInvestigarVariedad(context),
            ...candidatasMejorarInfraestructura(context),
            ...candidatasMezclarBlend(context),
            ...candidatasPasarTurno()
        ];

        const validationContext = {
            almacenamientoConfig: context.almacenamientoConfig,
            contracts: context.contracts,
            gameState: context.gameState,
            infraestructuraConfig: context.infraestructuraConfig,
            investigacionVariedadesConfig: context.investigacionVariedadesConfig,
            mejorasInfraestructuraConfig: context.mejorasInfraestructuraConfig,
            isHost: context.isHost,
            playerIndex: context.playerIndex,
            players: context.players,
            processes: context.processes,
            roasterCosts: context.roasterCosts,
            varieties: context.varieties,
            ventaGratisPorTurno: context.ventaGratisPorTurno,
            alquilerConfig: context.alquilerConfig
        };

        return todas.filter((candidata) =>
            rules.validateAction(candidata.actionType, candidata.actionData, validationContext)
        );
    }

    // ===================================
    // NIVEL 1 - MUY FACIL
    // ===================================
    // Elige al azar entre todas las acciones legales, sin ponderar nada. Con
    // frecuencia desperdicia PA en la peor opcion disponible (p.ej. plantar Geisha
    // sin poder pagarla mas tarde, o vender con el mercado deprimido).

    function decidirMuyFacil(accionesLegales, random) {
        if (accionesLegales.length === 0) return null;
        const indice = Math.floor(random() * accionesLegales.length);
        return accionesLegales[indice];
    }

    // ===================================
    // NIVEL 2 - FACIL
    // ===================================
    // Heuristica minima, sin comparar precios ni considerar contratos: planta la
    // variedad mas barata que pueda pagar y vende todo el stock que tenga, en ese
    // orden de preferencia. Nunca invierte en tostadoras ni silos.

    function decidirFacil(accionesLegales) {
        const plantar = accionesLegales
            .filter((a) => a.actionType === 'PLANTAR')
            .sort((a, b) => a.coste - b.coste)[0];
        if (plantar) return plantar;

        const vender = accionesLegales
            .filter((a) => a.actionType === 'VENDER')
            .sort((a, b) => b.stock - a.stock)[0];
        if (vender) return vender;

        const pasar = accionesLegales.find((a) => a.actionType === 'PASAR_TURNO');
        return pasar || null;
    }

    // ===================================
    // NIVEL 3 - MEDIO
    // ===================================
    // Ya compara precio de mercado antes de vender (evita malvender con precio
    // deprimido si tiene otra opcion) y cumple contratos cuando puede, pero no
    // invierte en tostadoras/silos ni planifica mas de una accion por delante.

    function decidirMedio(accionesLegales, context) {
        // Rescate: si va muy corto de caja y puede pedir el prestamo, lo hace antes que nada.
        if (rules.getMoney(context.player) < 800) {
            const prestamo = accionesLegales.find((a) => a.actionType === 'PEDIR_PRESTAMO');
            if (prestamo) return prestamo;
        }

        // sept. 2026: gana quien mas dinero -> el bot valora el contrato por su pago,
        // ya no por el prestigio (que dejo de decidir la partida).
        const contrato = accionesLegales
            .filter((a) => a.actionType === 'CUMPLIR_CONTRATO')
            .sort((a, b) => b.contrato.pago - a.contrato.pago)[0];
        if (contrato) return contrato;

        // Venta gratuita del turno con 0 PA: dinero limpio, se aprovecha ya.
        if ((context.player.paRestantes ?? 0) < 1) {
            const ventaGratis = accionesLegales
                .filter((a) => a.actionType === 'VENDER' && a.ventaGratis && a.stock > 0)
                .sort((a, b) => b.ingresoTotal - a.ingresoTotal)[0];
            if (ventaGratis) return ventaGratis;
        }

        const ventasRentables = accionesLegales
            .filter((a) => a.actionType === 'VENDER' && a.precioUnitario >= (context.varieties[a.actionData.tipo]?.precioVentaEmergencia ?? 0))
            .sort((a, b) => b.ingresoTotal - a.ingresoTotal);
        if (ventasRentables.length > 0) return ventasRentables[0];

        const plantar = accionesLegales
            .filter((a) => a.actionType === 'PLANTAR')
            .sort((a, b) => (b.variedad.produccionSacos / b.variedad.tiempoCrecimiento) - (a.variedad.produccionSacos / a.variedad.tiempoCrecimiento))[0];
        if (plantar) return plantar;

        const cualquierVenta = accionesLegales.filter((a) => a.actionType === 'VENDER')[0];
        if (cualquierVenta) return cualquierVenta;

        const pasar = accionesLegales.find((a) => a.actionType === 'PASAR_TURNO');
        return pasar || null;
    }

    // ===================================
    // NIVEL 4 - DIFICIL
    // ===================================
    // Misma familia de puntuacion por valor esperado que el nivel 5, pero sin los
    // matices de planificacion mas fina (presion de almacen, ahorro para Geisha
    // cuando sobra dinero): prioriza contratos, luego procesar, vender y plantar
    // por su valor bruto.

    function puntuarAccionDificil(candidata, context) {
        const { player } = context;

        switch (candidata.actionType) {
            case 'CUMPLIR_CONTRATO': {
                // sept. 2026: los contratos siguen siendo la prioridad (base 100000)
                // por su pago en €; el prestigio ya no cuenta (no decide la partida).
                return 100000 + candidata.contrato.pago;
            }

            case 'PROCESAR_CAFE': {
                if (rules.getMoney(player) - candidata.coste < 0) return -Infinity;
                const margenEstimado = candidata.cantidad * 40 - candidata.coste;
                return 4000 + margenEstimado;
            }

            case 'VENDER': {
                if (candidata.stock <= 0) return -Infinity;
                // La 1a venta del turno no cuesta PA: aprovecharla es "dinero gratis".
                const bonoGratis = candidata.ventaGratis ? 3000 : 0;
                return candidata.ingresoTotal + bonoGratis;
            }

            case 'PEDIR_PRESTAMO': {
                // Rescate, no jugada: solo si va corto de caja. El interes (600€) se
                // paga al final, asi que pedirlo "por si acaso" es perder dinero.
                const cfg = context.prestamoConfig || { devolucion: 3600 };
                if (rules.getMoney(player) >= 1500) return -Infinity;
                return 90000 - (cfg.devolucion - (cfg.importe || 3000));
            }

            case 'COMPRAR_TOSTADORA': {
                const stockVerde = player.inventario?.[getInventoryKey('verde', candidata.actionData.tipo)] || 0;
                if (stockVerde <= 0) return -Infinity;
                if (rules.getMoney(player) - candidata.coste < 0) return -Infinity;
                return 2000 + stockVerde * 10 - candidata.coste / 10;
            }

            case 'PLANTAR': {
                if (rules.getMoney(player) - candidata.coste < 0) return -Infinity;
                const eficiencia = candidata.variedad.produccionSacos / candidata.variedad.tiempoCrecimiento;
                return 800 + eficiencia * 100;
            }

            case 'COMPRAR_SILO':
                return -Infinity;

            case 'CONSTRUIR_LOSETA':
                return -Infinity;

            case 'INVESTIGAR_VARIEDAD':
                return -Infinity;

            case 'MEJORAR_INFRAESTRUCTURA':
                return -Infinity;

            case 'MEZCLAR_BLEND':
                return -Infinity;

            case 'PASAR_TURNO':
                return -1;

            default:
                return -Infinity;
        }
    }

    function decidirDificil(accionesLegales, context) {
        if (accionesLegales.length === 0) return null;
        let mejor = null;
        let mejorPuntuacion = -Infinity;
        accionesLegales.forEach((candidata) => {
            const puntuacion = puntuarAccionDificil(candidata, context);
            if (puntuacion > mejorPuntuacion) {
                mejorPuntuacion = puntuacion;
                mejor = candidata;
            }
        });
        if (mejorPuntuacion === -Infinity) return null;
        return mejor;
    }

    // ===================================
    // NIVEL 5 - MUY DIFICIL
    // ===================================
    // Puntua cada accion legal por valor esperado inmediato (dinero + PV generado o
    // ahorrado) con un horizonte corto: prioriza contratos rentables, vende solo si
    // el precio actual compensa frente a esperar, e invierte (tostadora/silo) si el
    // coste se amortiza con el inventario/actividad ya en curso.

    function puntuarAccionMuyDificil(candidata, context) {
        const { player, gameState } = context;

        switch (candidata.actionType) {
            case 'CUMPLIR_CONTRATO': {
                // Los contratos son la fuente mas fiable y grande de dinero: siempre
                // se priorizan (base 100000). El prestigio ya no se puntua (sept. 2026:
                // gana quien mas dinero, los PV son solo informativos).
                return 100000 + candidata.contrato.pago;
            }

            case 'VENDER': {
                if (candidata.stock <= 0) return -Infinity;
                // Vender temprano en la ronda dispara el factor de competencia hacia
                // abajo para el rival; el bot prefiere vender cuando su stock es alto
                // (para no perderlo por almacenamiento) o el precio unitario es bueno.
                const capacidadTotal = player.almacenamiento?.capacidadTotal ?? 20;
                const presionAlmacen = candidata.stock >= capacidadTotal * 0.6 ? 2000 : 0;
                // La 1a venta del turno no cuesta PA: si no le queda PA, es dinero
                // limpio que no compite con nada; si le queda, sigue siendo preferible.
                const bonoGratis = candidata.ventaGratis
                    ? ((player.paRestantes ?? 0) < 1 ? 50000 : 2500)
                    : 0;
                return candidata.ingresoTotal + presionAlmacen + bonoGratis;
            }

            case 'PEDIR_PRESTAMO': {
                // Solo como rescate: si va corto de caja y hay algo caro que quiere
                // hacer. El interes (600€) hace que pedirlo sin necesidad sea perder.
                const cfg = context.prestamoConfig || { importe: 3000, devolucion: 3600 };
                const dinero = rules.getMoney(player);
                if (dinero >= 1500) return -Infinity;
                const interes = (cfg.devolucion || 3600) - (cfg.importe || 3000);
                return 95000 - interes + (dinero < 500 ? 2000 : 0);
            }

            case 'PROCESAR_CAFE': {
                // Procesar convierte grano barato en café que vale mas en contratos;
                // se valora por el margen aproximado (coste evitado de comprar tostado
                // vs coste de procesado), preferido sobre vender grano verde crudo.
                if (rules.getMoney(player) - candidata.coste < 0) return -Infinity;
                const margenEstimado = candidata.cantidad * 40 - candidata.coste;
                return 5000 + margenEstimado;
            }

            case 'COMPRAR_TOSTADORA': {
                // Solo compensa si hay grano verde de esa variedad esperando procesarse.
                const stockVerde = player.inventario?.[getInventoryKey('verde', candidata.actionData.tipo)] || 0;
                if (stockVerde <= 0) return -Infinity;
                if (rules.getMoney(player) - candidata.coste < 0) return -Infinity;
                return 3000 + stockVerde * 10 - candidata.coste / 10;
            }

            case 'PLANTAR': {
                // Prioriza variedades baratas y rapidas salvo que sobre mucho dinero,
                // en cuyo caso Geisha compensa por su alto pago en contratos.
                const dineroLibre = rules.getMoney(player) - candidata.coste;
                if (dineroLibre < 0) return -Infinity;
                const eficiencia = candidata.variedad.produccionSacos / candidata.variedad.tiempoCrecimiento;
                const bonusRiqueza = dineroLibre > 5000 ? candidata.coste / 20 : 0;
                return 1000 + eficiencia * 100 + bonusRiqueza;
            }

            case 'COMPRAR_SILO': {
                let sacosTotal = 0;
                Object.keys(player.inventario || {}).forEach((key) => {
                    if (key.startsWith('verde_')) sacosTotal += player.inventario[key];
                });
                const capacidadTotal = player.almacenamiento?.capacidadTotal ?? 20;
                if (sacosTotal < capacidadTotal * 0.7) return -Infinity;
                return 800;
            }

            case 'CONSTRUIR_LOSETA': {
                // Solo compensa con bastante dinero libre (inversion grande, 4000-8000€);
                // se prefiere la casilla con bono de adyacencia si hay varias disponibles.
                const dineroLibre = rules.getMoney(player) - candidata.coste;
                if (dineroLibre < 2000) return -Infinity;
                return 600 + candidata.bonoAdyacencia;
            }

            case 'INVESTIGAR_VARIEDAD': {
                // Solo con dinero de sobra tras el coste. Prioriza mejoras de saco
                // (impacto recurrente en cada cosecha) sobre las de coste/tiempo puntual.
                // Se puntua por encima de PLANTAR/VENDER: una mejora permanente rinde
                // toda la partida, no solo esta ronda.
                const dineroLibre = rules.getMoney(player) - candidata.coste;
                if (dineroLibre < 3000) return -Infinity;
                const bonus = candidata.mejora.campo === 'produccionSacos' ? 1200
                    : candidata.mejora.campo === 'tiempoCrecimiento' ? 900 : 500;
                return 2000 + bonus;
            }

            case 'MEJORAR_INFRAESTRUCTURA': {
                // Inversion permanente, valorada por encima de plantar/vender pero por
                // debajo de contratos/procesar. Las familias mas fiables (silos/losetas/
                // tostadoras) pesan mas; la defensa de eventos solo si compensa el gasto.
                const dineroLibre = rules.getMoney(player) - candidata.coste;
                if (dineroLibre < 3000) return -Infinity;
                const familia = candidata.mejora.familia;
                const bonus = familia === 'silos' ? 900
                    : familia === 'losetas' ? 800
                    : familia === 'tostadoras' ? 700
                    : 400; // eventos
                return 1800 + bonus;
            }

            case 'MEZCLAR_BLEND': {
                // Solo si el precio de mercado del Blend supera el coste de la mezcla
                // por saco producido, y hay stock de sobra de los granos de entrada.
                const precioBlend = context.marketPrices?.M || 0;
                const receta = context.processes?.BLEND_CASA;
                if (!receta) return -Infinity;
                const costePorSaco = (receta.loteEntradaTotal * receta.costeProcesado) / receta.loteSalida;
                if (precioBlend <= costePorSaco) return -Infinity;
                return 900 + (precioBlend - costePorSaco) * candidata.lotes;
            }

            case 'PASAR_TURNO':
                return -1;

            default:
                return -Infinity;
        }
    }

    function decidirMuyDificil(accionesLegales, context) {
        if (accionesLegales.length === 0) return null;
        let mejor = null;
        let mejorPuntuacion = -Infinity;
        accionesLegales.forEach((candidata) => {
            const puntuacion = puntuarAccionMuyDificil(candidata, context);
            if (puntuacion > mejorPuntuacion) {
                mejorPuntuacion = puntuacion;
                mejor = candidata;
            }
        });
        if (mejorPuntuacion === -Infinity) return null;
        return mejor;
    }

    // ===================================
    // PUNTO DE ENTRADA
    // ===================================

    function crearRandom(seed) {
        if (!Number.isFinite(seed)) return Math.random;
        let estado = seed % 2147483647;
        if (estado <= 0) estado += 2147483646;
        return function random() {
            estado = (estado * 16807) % 2147483647;
            return (estado - 1) / 2147483646;
        };
    }

    function decidirAccion(context) {
        const nivel = NIVELES.includes(context.nivel) ? context.nivel : 'medio';
        const accionesLegales = generarAccionesLegales(context);
        const random = crearRandom(context.seed);

        switch (nivel) {
            case 'muy_facil':
                return decidirMuyFacil(accionesLegales, random);
            case 'facil':
                return decidirFacil(accionesLegales);
            case 'medio':
                return decidirMedio(accionesLegales, context);
            case 'dificil':
                return decidirDificil(accionesLegales, context);
            case 'muy_dificil':
                return decidirMuyDificil(accionesLegales, context);
            default:
                return decidirMedio(accionesLegales, context);
        }
    }

    const bot = {
        NIVELES,
        generarAccionesLegales,
        decidirAccion
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = bot;
    }

    if (global) {
        global.bot = bot;
    }
})(typeof window !== 'undefined' ? window : globalThis);
