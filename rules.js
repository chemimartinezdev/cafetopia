// rules.js - Logica pura compartida entre juego, red y tests

(function (global) {
    const DEFAULT_ROASTER_COSTS = {
        A: 1500,
        B: 2000,
        E: 2500
    };

    // Tramos [bajo, medio, alto] de stock total por variedad para el factor de oferta.
    // Fuente unica: antes estaban duplicados literalmente en 4 funciones. Una variedad
    // no listada usa `default`. BLEND (M) usa los mismos tramos que Arabica.
    const OFFER_TRAMOS_POR_VARIEDAD = {
        A: [4, 8, 14],
        B: [3, 6, 10],
        E: [3, 6, 9],   // sept. 2026: Geisha da 2 sacos/parcela -> 2 parcelas = 4 sacos de golpe
        M: [3, 6, 10],
        default: [4, 8, 12]
    };

    function getTramosOferta(variety) {
        return OFFER_TRAMOS_POR_VARIEDAD[variety] || OFFER_TRAMOS_POR_VARIEDAD.default;
    }

    function getOfferFactor(variety, stockTotal) {
        const [bajo, medio, alto] = getTramosOferta(variety);

        if (stockTotal <= bajo) return 1.15;
        if (stockTotal <= medio) return 1.0;
        if (stockTotal <= alto) return 0.85;
        return 0.7;
    }

    function getRoundFactor(round) {
        if (round >= 8) return 1.2;
        if (round >= 5) return 1.1;
        return 1.0;
    }

    function getCompetitionFactor(playersWithStock) {
        if (playersWithStock >= 2) return 0.95;
        if (playersWithStock === 1) return 1.05;
        return 1.0;
    }

    // Tramos discretos que alimentan la tabla precalculada: no son "todas las rondas
    // posibles" sino los puntos donde getRoundFactor/getCompetitionFactor cambian de valor.
    const OFFER_TRAMOS = ['bajo', 'medio', 'alto', 'sobreoferta'];
    const ROUND_TRAMOS = [1, 5, 8];
    const COMPETITION_TRAMOS = [0, 1, 2];

    function getOfferFactorByTramo(variety, tramo) {
        const [bajo, medio, alto] = getTramosOferta(variety);
        // getOfferFactor solo depende del tramo en el que cae stockTotal, no del valor
        // exacto; stockTotal=bajo siempre reproduce el tramo "bajo" y así sucesivamente.
        const stockPorTramo = { bajo: 0, medio: bajo + 1, alto: medio + 1, sobreoferta: alto + 1 };
        return getOfferFactor(variety, stockPorTramo[tramo]);
    }

    // Tabla de multiplicador combinado (oferta x ronda x competencia), independiente
    // del basePrice y del evento. Se consulta en tiempo de juego en vez de encadenar
    // multiplicaciones: es la version "carta/tablero" de la formula de diseño de arriba.
    function buildMarketMultiplierTable(variety) {
        const table = {};
        OFFER_TRAMOS.forEach((offerTramo) => {
            table[offerTramo] = {};
            ROUND_TRAMOS.forEach((round) => {
                table[offerTramo][round] = {};
                COMPETITION_TRAMOS.forEach((playersWithStock) => {
                    const offer = getOfferFactorByTramo(variety, offerTramo);
                    const roundFactor = getRoundFactor(round);
                    const competition = getCompetitionFactor(playersWithStock);
                    table[offerTramo][round][playersWithStock] = offer * roundFactor * competition;
                });
            });
        });
        return table;
    }

    function getOfferTramo(variety, stockTotal) {
        const [bajo, medio, alto] = getTramosOferta(variety);
        if (stockTotal <= bajo) return 'bajo';
        if (stockTotal <= medio) return 'medio';
        if (stockTotal <= alto) return 'alto';
        return 'sobreoferta';
    }

    function getRoundTramo(round) {
        if (round >= 8) return 8;
        if (round >= 5) return 5;
        return 1;
    }

    function getCompetitionTramo(playersWithStock) {
        if (playersWithStock >= 2) return 2;
        if (playersWithStock === 1) return 1;
        return 0;
    }

    const marketMultiplierTableCache = {};

    function getMarketMultiplier(variety, stockTotal, round, playersWithStock) {
        if (!marketMultiplierTableCache[variety]) {
            marketMultiplierTableCache[variety] = buildMarketMultiplierTable(variety);
        }
        const table = marketMultiplierTableCache[variety];
        const offerTramo = getOfferTramo(variety, stockTotal);
        const roundTramo = getRoundTramo(round);
        const competitionTramo = getCompetitionTramo(playersWithStock);
        return table[offerTramo][roundTramo][competitionTramo];
    }

    function computeMarketPrice(params) {
        const basePrice = params.basePrice ?? 0;
        const stockTotal = params.stockTotal ?? 0;
        const round = params.round ?? 0;
        const playersWithStock = params.playersWithStock ?? 0;
        const eventFactor = Number.isFinite(params.eventFactor) ? params.eventFactor : 1;
        const variety = params.variety;

        const multiplier = getMarketMultiplier(variety, stockTotal, round, playersWithStock);

        return Math.max(1, Math.round(basePrice * multiplier * eventFactor));
    }

    // ===================================
    // TRACK DE PRECIOS FISICO (8 casillas por variedad)
    // ===================================
    // El precio real (computeMarketPrice) sigue siendo el numero exacto en euros que
    // se paga al vender; este track es solo la version "carta/tablero" de ese numero,
    // para que en mesa fisica haya un marcador que se mueva por casillas legibles en
    // vez de tener que leer un valor con decimales encadenados. Los limites cubren el
    // rango real observado (oferta x ronda x competencia, sin evento) para basePrice
    // 160/530/1600/1000 (Robusta/Arabica/Geisha/Blend): multiplicador de 0.665x
    // (sobreoferta+competencia max) a 1.449x (oferta baja+ronda tardia+sin competencia).
    const MARKET_TRACK_CASILLAS = {
        A: [105, 125, 145, 160, 180, 200, 215, 235],
        B: [350, 410, 460, 500, 540, 590, 650, 770],
        E: [1060, 1250, 1400, 1550, 1700, 1900, 2100, 2320],  // sept. 2026 (v2): basePrice Geisha 1600
        M: [665, 780, 880, 970, 1060, 1170, 1300, 1450]       // Blend, basePrice 1000 (entre B y E)
    };

    function getMarketTrack(variety) {
        return MARKET_TRACK_CASILLAS[variety] || MARKET_TRACK_CASILLAS.A;
    }

    // Devuelve el indice (0-7) de la casilla mas cercana al precio real, para
    // posicionar el marcador del track. No cambia el precio de venta, solo su lectura.
    function getMarketTrackIndex(variety, price) {
        const casillas = getMarketTrack(variety);
        let mejorIndice = 0;
        let mejorDistancia = Infinity;
        casillas.forEach((valor, indice) => {
            const distancia = Math.abs(valor - price);
            if (distancia < mejorDistancia) {
                mejorDistancia = distancia;
                mejorIndice = indice;
            }
        });
        return mejorIndice;
    }

    // Precio de venta al mercado por saco segun categoria de inventario. El verde se
    // vende al precio de mercado tal cual; el tostado (artesanal/industrial) a
    // precio_verde * multTostado (red de seguridad, peor que un contrato).
    function getPrecioVentaMercado(categoria, precioVerde, multTostado) {
        const base = Math.max(0, precioVerde || 0);
        if (categoria === 'verde') return Math.max(1, Math.round(base));
        return Math.max(1, Math.round(base * (multTostado || 1.3)));
    }

    function getPV(player) {
        return Number.isFinite(player?.puntosVictoria) ? player.puntosVictoria : (player?.pv ?? 0);
    }

    function getMoney(player) {
        return Number.isFinite(player?.dinero) ? player.dinero : 0;
    }

    function getContracts(player) {
        return Number.isFinite(player?.contratosCompletados) ? player.contratosCompletados : 0;
    }

    function getInventoryKey(tipo, grano) {
        return `${tipo}_${grano}`;
    }

    function getRoasterMap(player) {
        if (!player) return {};
        return player.activos?.tostadoras || player.tostadoras || {};
    }

    function hasRoaster(player, variety) {
        return !!getRoasterMap(player)[variety];
    }

    function getRoasterCost(variety, roasterCosts) {
        const costs = roasterCosts || DEFAULT_ROASTER_COSTS;
        return costs[variety] || DEFAULT_ROASTER_COSTS[variety] || DEFAULT_ROASTER_COSTS.A;
    }

    // Mejoras permanentes del jugador (investigadas en el Laboratorio / compradas en
    // el Taller). Son la 2A fuente de overrides, SEPARADA del pais: el pais reemplaza
    // el valor base, las mejoras SUMAN un delta encima (nunca compiten). Un jugador
    // sin mejoras (campo ausente) usa la estructura vacia por defecto.
    const MEJORAS_VACIAS = {
        variedades: {}, procesos: {}, roasterCosts: {},
        infra: {}, eventos: {}, hechas: {}, blendDesbloqueado: false
    };

    function getMejorasJugador(player) {
        return player?.mejoras || MEJORAS_VACIAS;
    }

    // Suma los deltas de `deltas` (por campo) sobre `objetivo` (objeto ya fusionado
    // base+pais), respetando un piso minimo por campo. No muta ni base ni pais: opera
    // sobre la copia que ya devuelve el spread.
    function aplicarDeltasVariedad(objetivo, deltas, pisos) {
        if (!deltas) return objetivo;
        Object.keys(deltas).forEach((campo) => {
            const piso = pisos[campo] ?? 0;
            const base = Number.isFinite(objetivo[campo]) ? objetivo[campo] : 0;
            objetivo[campo] = Math.max(piso, base + deltas[campo]);
        });
        return objetivo;
    }

    // Fusiona la tabla base de variedades/procesos/costes de tostadora con los
    // overrides parciales del pais del jugador (jugador.paisConfig) y, encima, los
    // deltas de las mejoras del jugador (jugador.mejoras). Nunca muta la tabla base:
    // cada campo no mencionado conserva el valor base. Sin pais ni mejoras -> base tal cual.
    const PISOS_VARIEDAD = { costePlantacion: 0, tiempoCrecimiento: 1, produccionSacos: 1, precioVentaEmergencia: 1, costeAlmacenamiento: 0 };
    const PISOS_PROCESO = { costeProcesado: 0, loteEntrada: 1, loteSalida: 1, lotesMaximos: 1, paRequeridos: 1 };

    function getVariedadesJugador(player, baseVarieties) {
        const base = baseVarieties || {};
        const overrides = player?.paisConfig?.overridesVariedades || {};
        const deltas = getMejorasJugador(player).variedades || {};
        const resultado = {};
        Object.keys(base).forEach((tipo) => {
            const fusion = { ...base[tipo], ...(overrides[tipo] || {}) };
            resultado[tipo] = aplicarDeltasVariedad(fusion, deltas[tipo], PISOS_VARIEDAD);
        });
        return resultado;
    }

    function getProcesosJugador(player, baseProcesses) {
        const base = baseProcesses || {};
        const overrides = player?.paisConfig?.overridesProcesos || {};
        const deltas = getMejorasJugador(player).procesos || {};
        const resultado = {};
        Object.keys(base).forEach((tipoProceso) => {
            const fusion = { ...base[tipoProceso], ...(overrides[tipoProceso] || {}) };
            resultado[tipoProceso] = aplicarDeltasVariedad(fusion, deltas[tipoProceso], PISOS_PROCESO);
        });
        return resultado;
    }

    function getCosteTostadorasJugador(player, baseRoasterCosts) {
        const base = baseRoasterCosts || DEFAULT_ROASTER_COSTS;
        const overrides = player?.paisConfig?.overridesCosteTostadoras || {};
        const deltas = getMejorasJugador(player).roasterCosts || {};
        const resultado = { ...base, ...overrides };
        Object.keys(deltas).forEach((tipo) => {
            const valor = Number.isFinite(resultado[tipo]) ? resultado[tipo] : 0;
            resultado[tipo] = Math.max(0, valor + deltas[tipo]);
        });
        return resultado;
    }

    // Numero de lotes completos de una receta que caben en el stock disponible,
    // respetando el tope de lotes por accion si la receta lo define (p.ej. industrial
    // limitado a 2 lotes). Una receta sin loteEntrada procesa stock suelto (fallback
    // para procesos legacy sin definir en cartas).
    function getMaxBatches(process, stock) {
        if (!process) return 0;
        const loteEntrada = process.loteEntrada || 1;
        const porStock = Math.floor((stock || 0) / loteEntrada);
        const limite = Number.isFinite(process.lotesMaximos) ? process.lotesMaximos : Infinity;
        return Math.max(0, Math.min(porStock, limite));
    }

    // Sacos verdes maximos que se pueden meter en la accion de procesado (multiplo
    // exacto de loteEntrada), no una cantidad suelta como antes.
    function getProcessingCapacity(process, stock) {
        if (!process) return 0;
        const loteEntrada = process.loteEntrada || 1;
        return getMaxBatches(process, stock) * loteEntrada;
    }

    function getProcessingCost(process, quantity) {
        if (!process || !Number.isFinite(quantity)) return 0;
        return (process.costeProcesado || 0) * quantity;
    }

    // Sacos tostados producidos al procesar `quantity` sacos verdes: quantity debe ser
    // multiplo exacto de loteEntrada (se valida en validateAction/PROCESAR_CAFE).
    function getProcessingOutput(process, quantity) {
        if (!process || !Number.isFinite(quantity) || quantity <= 0) return 0;
        const loteEntrada = process.loteEntrada || 1;
        const loteSalida = Number.isFinite(process.loteSalida) ? process.loteSalida : loteEntrada;
        const lotes = quantity / loteEntrada;
        return Math.round(lotes * loteSalida);
    }

    // Capacidad extra por silo: base (almacenamientoConfig.capacidadPorSilo) + delta de
    // las mejoras del Taller del jugador (jugador.mejoras.infra.capacidadPorSilo).
    function getCapacidadPorSilo(player, base) {
        const b = Number.isFinite(base) ? base : 15;
        return b + (getMejorasJugador(player).infra?.capacidadPorSilo || 0);
    }

    // Limite de silos efectivo: base + delta de mejoras (con tope si el Taller define maxVeces).
    function getLimiteSilos(player, base) {
        const b = Number.isFinite(base) ? base : 5;
        return b + (getMejorasJugador(player).infra?.limiteSilos || 0);
    }

    // Config de un tipo de loseta con los deltas del Taller aplicados a su campo de
    // efecto: p.ej. CAFETERIA.bonoVentaVerdePorSaco 15 + delta 15 = 30. No muta la base.
    function getInfraTipoConfig(player, tipo, baseTipoConfig) {
        const base = baseTipoConfig || {};
        const delta = getMejorasJugador(player).infra?.[tipo] || {};
        const resultado = { ...base };
        Object.keys(delta).forEach((campo) => {
            const v = Number.isFinite(resultado[campo]) ? resultado[campo] : 0;
            resultado[campo] = v + delta[campo];
        });
        return resultado;
    }

    // Aplica la mitigacion de eventos del jugador a un efecto de evento negativo:
    // efectoBase es el delta de la carta (p.ej. -2 sacos de Plagas), mitigacion es
    // cuanto lo reduce la defensa del Taller (p.ej. plagas: 1). Solo mitiga efectos
    // negativos, nunca los vuelve positivos.
    function getEventoEfectoMitigado(player, efectoBase, eventoId) {
        const base = Number.isFinite(efectoBase) ? efectoBase : 0;
        if (base >= 0) return base;
        const mitig = (eventoId && getMejorasJugador(player).eventos?.[eventoId]) || 0;
        return Math.min(0, base + mitig);
    }

    // Indices de las casillas vecinas ortogonales (arriba/abajo/izquierda/derecha,
    // nunca diagonal) de `casilla` en una cuadricula cuadrada de tamanoGrid x
    // tamanoGrid, indexada por filas (0 = esquina superior izquierda). Se usa tanto
    // para validar/calcular el bono de adyacencia al construir una loseta como para
    // que el bot pueda puntuar casillas sin duplicar la logica.
    function getGridVecinos(casilla, tamanoGrid) {
        if (!Number.isInteger(casilla) || !Number.isInteger(tamanoGrid) || tamanoGrid <= 0) {
            return [];
        }
        const fila = Math.floor(casilla / tamanoGrid);
        const columna = casilla % tamanoGrid;
        const vecinos = [];
        if (fila > 0) vecinos.push(casilla - tamanoGrid);
        if (fila < tamanoGrid - 1) vecinos.push(casilla + tamanoGrid);
        if (columna > 0) vecinos.push(casilla - 1);
        if (columna < tamanoGrid - 1) vecinos.push(casilla + 1);
        return vecinos;
    }

    function canStartNextRound(players) {
        return (players || []).every((player) => (player?.paRestantes ?? 0) === 0);
    }

    // Recalibracion sept. 2026: la partida termina SIEMPRE al acabar la ronda
    // maxRounds (8). Fuera el objetivo de 20 PV y la "victoria doble" inmediata --
    // gana quien mas dinero tenga (ver determineWinner). Los PV siguen existiendo
    // como dato informativo pero no deciden nada.
    function evaluateGameEnd(params) {
        const round = params.round ?? 0;
        const maxRounds = Number.isFinite(params.maxRounds) ? params.maxRounds : null;
        if (maxRounds && round >= maxRounds) {
            return { finaliza: true, motivo: 'ronda' };
        }
        return { finaliza: false };
    }

    // Valor de liquidacion del inventario: sacos por el precio de mercado del verde de
    // su variedad (el tostado no tiene precio propio, se valora al del verde). Solo se
    // usa como ultimo desempate; si no hay preciosMercado, devuelve 0.
    function getInventoryValue(player, preciosMercado) {
        if (!player?.inventario || !preciosMercado) return 0;
        return Object.keys(player.inventario).reduce((total, key) => {
            const sacos = player.inventario[key] || 0;
            if (sacos <= 0) return total;
            const grano = key.split('_').pop();
            return total + sacos * (preciosMercado[grano] || 0);
        }, 0);
    }

    // Alquiler forzoso de instalaciones (oxigeno economico sept. 2026): devuelve el
    // indice del PRIMER rival de `playerIndex` que tiene la instalacion pedida, o -1.
    //   instalacion 'tostadora' -> requiere `variety` (mira player.activos.tostadoras[variety])
    //   instalacion 'cafeteria' -> mira player.activos.infraestructura.grid incluye 'CAFETERIA'
    // El jugador que consulta se salta (no se alquila a si mismo).
    function getRivalConInstalacion(players, playerIndex, instalacion, variety) {
        const lista = players || [];
        for (let i = 0; i < lista.length; i += 1) {
            if (i === playerIndex) continue;
            const rival = lista[i];
            if (!rival) continue;
            if (instalacion === 'tostadora' && hasRoaster(rival, variety)) return i;
            if (instalacion === 'cafeteria') {
                const grid = rival.activos?.infraestructura?.grid || [];
                if (grid.includes('CAFETERIA')) return i;
            }
        }
        return -1;
    }

    // Liquidacion de prestamos al final de la partida: resta `devolucion` al dinero de
    // cada jugador que tomo su prestamo unico (jugador.prestamoTomado). Se llama UNA
    // sola vez, en finalizarPartida, ANTES de determineWinner -> el ganador se decide
    // sobre el dinero neto. Muta players in-place y devuelve la lista.
    function liquidarPrestamos(players, prestamoConfig) {
        const devolucion = Number.isFinite(prestamoConfig?.devolucion) ? prestamoConfig.devolucion : 0;
        (players || []).forEach((player) => {
            if (player && player.prestamoTomado && !player.prestamoLiquidado) {
                player.dinero = getMoney(player) - devolucion;
                player.prestamoLiquidado = true;
            }
        });
        return players;
    }

    function determineWinner(players, preciosMercado) {
        return (players || []).reduce((mejor, actual) => {
            if (!mejor) return actual;
            if (getMoney(actual) > getMoney(mejor)) return actual;
            if (getMoney(actual) < getMoney(mejor)) return mejor;
            if (getContracts(actual) > getContracts(mejor)) return actual;
            if (getContracts(actual) < getContracts(mejor)) return mejor;
            if (getInventoryValue(actual, preciosMercado) > getInventoryValue(mejor, preciosMercado)) return actual;
            return mejor;
        }, null);
    }

    function validateAction(actionType, actionData, context) {
        const players = context?.players || [];
        const playerIndex = context?.playerIndex ?? 0;
        const player = players[playerIndex];
        const gameState = context?.gameState || {};
        // Tablas base (globales, compartidas) resueltas para el pais de este jugador
        // en concreto: dos jugadores con paises distintos ven costes/producciones
        // distintos a partir de las mismas tablas base sin que estas se muten.
        const varieties = getVariedadesJugador(player, context?.varieties || {});
        const processes = getProcesosJugador(player, context?.processes || {});
        const contracts = context?.contracts || [];
        const roasterCosts = getCosteTostadorasJugador(player, context?.roasterCosts || DEFAULT_ROASTER_COSTS);

        if (gameState.partidaFinalizada) {
            return false;
        }

        if (actionType === 'INICIAR_RONDA') {
            if (!gameState.partidaIniciada) {
                return !!context?.isHost;
            }
            return canStartNextRound(players) && playerIndex === (gameState.jugadorInicial ?? 0);
        }

        if (!player) {
            return false;
        }

        // Acciones que NO consumen PA (oxigeno economico sept. 2026): se validan antes
        // del guard de PA, igual que INICIAR_RONDA.
        //   PEDIR_PRESTAMO: prestamo unico de emergencia, una vez por partida.
        //   VENDER "gratis": la 1a venta al mercado del turno (ventasGratisUsadas <
        //     ventaGratisPorTurno). Las siguientes ventas del turno si gastan PA -> caen
        //     al guard normal de abajo.
        const ventaGratisPorTurno = Number.isFinite(context?.ventaGratisPorTurno) ? context.ventaGratisPorTurno : 1;
        if (actionType === 'PEDIR_PRESTAMO') {
            return !player.prestamoTomado;
        }
        const ventaSeriaGratis = actionType === 'VENDER'
            && (player.ventasGratisUsadas ?? 0) < ventaGratisPorTurno;

        const paDisponibles = player.paRestantes ?? 0;
        if (paDisponibles < 1 && !ventaSeriaGratis) {
            return false;
        }

        switch (actionType) {
            case 'PLANTAR': {
                const variedad = varieties[actionData?.tipo];
                // costePlantacion null => variedad no cultivable (BLEND): solo se
                // obtiene con la receta de mezcla, nunca plantando.
                return !!variedad && variedad.costePlantacion != null &&
                    getMoney(player) >= variedad.costePlantacion;
            }

            case 'VENDER': {
                // El guard de PA de arriba ya deja pasar la 1a venta del turno con 0 PA
                // (ventaSeriaGratis). Con PA disponible, cualquier venta es valida.
                const tipo = actionData?.tipo;
                const categoria = actionData?.categoria || 'verde';
                const cantidad = actionData?.cantidad ?? 0;
                if (!['verde', 'tostado_artesanal', 'tostado_industrial'].includes(categoria)) return false;
                if (tipo === 'M' && categoria !== 'verde') return false;  // el Blend no se tuesta
                const stock = player.inventario?.[getInventoryKey(categoria, tipo)] || 0;
                return Number.isFinite(cantidad) && cantidad > 0 && stock >= cantidad;
            }

            case 'COMPRAR_TOSTADORA': {
                const tipo = actionData?.tipo;
                if (hasRoaster(player, tipo)) {
                    return false;
                }
                return getMoney(player) >= getRoasterCost(tipo, roasterCosts);
            }

            case 'PROCESAR_CAFE': {
                const tipoGrano = actionData?.tipoGrano;
                const tipoProceso = actionData?.tipoProceso;
                const cantidad = actionData?.cantidad ?? 0;
                const process = processes[tipoProceso];
                const stock = player.inventario?.[getInventoryKey('verde', tipoGrano)] || 0;
                const capacidad = getProcessingCapacity(process, stock);
                const loteEntrada = process?.loteEntrada || 1;
                // Puede tostar con tostadora propia o, si no la tiene, ALQUILANDO la del
                // rival (oxigeno economico sept. 2026): en ese caso el coste incluye la
                // tarifa fija de alquiler (alquilerConfig.tostadora[grano][proceso]), que
                // cobra el dueño. Depende del grano y de si el proceso es artesanal o
                // industrial (v2 sept. 2026: antes era una tarifa plana de 250€).
                const tostadoraPropia = hasRoaster(player, tipoGrano);
                const tarifaAlquiler = context?.alquilerConfig?.tostadora?.[tipoGrano]?.[tipoProceso] ?? 0;
                const rivalConTostadora = tostadoraPropia ? -1
                    : getRivalConInstalacion(players, playerIndex, 'tostadora', tipoGrano);
                const puedeTostar = tostadoraPropia || rivalConTostadora !== -1;
                const coste = getProcessingCost(process, cantidad) + (tostadoraPropia ? 0 : tarifaAlquiler);

                return !!process &&
                    puedeTostar &&
                    Number.isFinite(cantidad) &&
                    cantidad > 0 &&
                    cantidad <= capacidad &&
                    cantidad % loteEntrada === 0 &&
                    getMoney(player) >= coste;
            }

            case 'CUMPLIR_CONTRATO': {
                const contrato = contracts.find((item) => item.id === actionData?.contratoId);
                if (!contrato) {
                    return false;
                }
                const key = getInventoryKey(contrato.tipo, contrato.grano);
                const stock = player.inventario?.[key] || 0;
                return stock >= (contrato.cantidadRequerida || 0);
            }

            case 'COMPRAR_SILO': {
                const silosActuales = player.activos?.silos || 0;
                const limiteSilos = getLimiteSilos(player, context?.almacenamientoConfig?.limiteSilos ?? 5);
                const costeSilo = context?.almacenamientoConfig?.costeSilo ?? 2500;
                return silosActuales < limiteSilos && getMoney(player) >= costeSilo;
            }

            case 'CONSTRUIR_LOSETA': {
                const infraConfig = context?.infraestructuraConfig || {};
                const tipoConfig = (infraConfig.tipos || {})[actionData?.tipo];
                const grid = player.activos?.infraestructura?.grid || [];
                const losetasConstruidas = grid.filter(Boolean).length;
                const casilla = actionData?.casilla;
                const limiteLosetas = infraConfig.limiteLosetas ?? 2;

                return !!tipoConfig &&
                    losetasConstruidas < limiteLosetas &&
                    Number.isInteger(casilla) &&
                    casilla >= 0 &&
                    casilla < grid.length &&
                    !grid[casilla] &&
                    getMoney(player) >= tipoConfig.costeConstruccion;
            }

            case 'INVESTIGAR_VARIEDAD': {
                const cfg = context?.investigacionVariedadesConfig || {};
                const mejora = (cfg.mejoras || []).find((m) => m.id === actionData?.mejoraId);
                if (!mejora) return false;
                const grid = player.activos?.infraestructura?.grid || [];
                if (!grid.includes('LABORATORIO')) return false;
                const yaHecha = player.mejoras?.hechas?.[mejora.id] || 0;
                if (mejora.unico && yaHecha >= 1) return false;
                // coste por mejora si lo define, si no el coste comun de la config
                return getMoney(player) >= (mejora.coste ?? cfg.coste ?? 0);
            }

            case 'MEJORAR_INFRAESTRUCTURA': {
                const cfg = context?.mejorasInfraestructuraConfig || {};
                const mejora = (cfg.mejoras || []).find((m) => m.id === actionData?.mejoraId);
                if (!mejora) return false;
                const grid = player.activos?.infraestructura?.grid || [];
                if (!grid.includes('TALLER')) return false;
                if (mejora.requiereLoseta && !grid.includes(mejora.requiereLoseta)) return false;
                const hechas = player.mejoras?.hechas?.[mejora.id] || 0;
                if (mejora.unico && hechas >= 1) return false;
                if (mejora.maxVeces && hechas >= mejora.maxVeces) return false;
                return getMoney(player) >= (mejora.coste || 0);
            }

            case 'MEZCLAR_BLEND': {
                const receta = (processes || {}).BLEND_CASA;
                if (!receta) return false;
                const grid = player.activos?.infraestructura?.grid || [];
                if (!grid.includes('LABORATORIO')) return false;
                if (!player.mejoras?.blendDesbloqueado) return false;
                const lotes = actionData?.lotes ?? 0;
                if (!Number.isInteger(lotes) || lotes <= 0) return false;
                const entrada = receta.granosEntrada || {};
                const tieneStock = Object.keys(entrada).every((g) =>
                    (player.inventario?.[getInventoryKey('verde', g)] || 0) >= entrada[g] * lotes);
                const coste = (receta.loteEntradaTotal || 0) * lotes * (receta.costeProcesado || 0);
                return tieneStock && getMoney(player) >= coste;
            }

            case 'PASAR_TURNO':
                return true;

            default:
                return false;
        }
    }

    const rules = {
        canStartNextRound,
        computeMarketPrice,
        determineWinner,
        evaluateGameEnd,
        getCompetitionFactor,
        getContracts,
        getInventoryKey,
        getInventoryValue,
        buildMarketMultiplierTable,
        getMarketMultiplier,
        getMarketTrack,
        getMarketTrackIndex,
        getMoney,
        getOfferFactor,
        getPrecioVentaMercado,
        getPV,
        getGridVecinos,
        getMaxBatches,
        getProcessingCapacity,
        getProcessingCost,
        getProcessingOutput,
        getRoasterCost,
        getRoundFactor,
        getRoasterMap,
        getMejorasJugador,
        getVariedadesJugador,
        getProcesosJugador,
        getCosteTostadorasJugador,
        getCapacidadPorSilo,
        getLimiteSilos,
        getInfraTipoConfig,
        getEventoEfectoMitigado,
        getRivalConInstalacion,
        liquidarPrestamos,
        hasRoaster,
        validateAction
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = rules;
    }

    if (global) {
        global.rules = rules;
    }
})(typeof window !== 'undefined' ? window : globalThis);
