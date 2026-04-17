// rules.js - Logica pura compartida entre juego, red y tests

(function (global) {
    const DEFAULT_ROASTER_COSTS = {
        A: 1500,
        B: 2000,
        E: 2500
    };

    function getOfferFactor(variety, stockTotal) {
        const tramos = {
            A: [4, 8, 14],
            B: [3, 6, 10],
            E: [2, 4, 6]
        };
        const [bajo, medio, alto] = tramos[variety] || [4, 8, 12];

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

    function computeMarketPrice(params) {
        const basePrice = params.basePrice ?? 0;
        const stockTotal = params.stockTotal ?? 0;
        const round = params.round ?? 0;
        const playersWithStock = params.playersWithStock ?? 0;
        const eventFactor = Number.isFinite(params.eventFactor) ? params.eventFactor : 1;
        const variety = params.variety;

        const offer = getOfferFactor(variety, stockTotal);
        const roundFactor = getRoundFactor(round);
        const competition = getCompetitionFactor(playersWithStock);

        return Math.max(1, Math.round(basePrice * offer * roundFactor * competition * eventFactor));
    }

    function getEffectiveYield(baseYield, isIndustrial, industrialModifier) {
        const base = Number.isFinite(baseYield) ? baseYield : 1;
        const modifier = Number.isFinite(industrialModifier) ? industrialModifier : 1;
        return isIndustrial ? base * modifier : base;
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

    function getProcessingCapacity(process, stock) {
        if (!process) return 0;
        if (process.capacidadMaxima) {
            return Math.min(stock, process.capacidadMaxima);
        }
        return stock;
    }

    function getProcessingCost(process, quantity) {
        if (!process || !Number.isFinite(quantity)) return 0;
        return (process.costeProcesado || 0) * quantity;
    }

    function canStartNextRound(players) {
        return (players || []).every((player) => (player?.paRestantes ?? 0) === 0);
    }

    function evaluateGameEnd(params) {
        const round = params.round ?? 0;
        const maxRounds = Number.isFinite(params.maxRounds) ? params.maxRounds : null;
        const targetPV = Number.isFinite(params.targetPV) ? params.targetPV : 0;
        const targetContracts = Number.isFinite(params.targetContracts) ? params.targetContracts : 0;
        const players = params.players || [];

        const jugadoresConContratos = players.filter((player) => getContracts(player) >= targetContracts);
        const jugadoresConPV = players.filter((player) => getPV(player) >= targetPV);

        const condicionRonda = maxRounds && round >= maxRounds &&
            (jugadoresConContratos.length > 0 || jugadoresConPV.length > 0);

        const jugadorDobleIndex = players.findIndex(
            (player) => getContracts(player) >= targetContracts && getPV(player) >= targetPV
        );

        if (!condicionRonda && jugadorDobleIndex === -1) {
            return { finaliza: false };
        }

        return {
            finaliza: true,
            motivo: jugadorDobleIndex !== -1 ? 'doble' : 'ronda',
            jugadorDobleIndex: jugadorDobleIndex !== -1 ? jugadorDobleIndex : null
        };
    }

    function determineWinner(players) {
        return (players || []).reduce((mejor, actual) => {
            if (!mejor) return actual;
            if (getPV(actual) > getPV(mejor)) return actual;
            if (getPV(actual) < getPV(mejor)) return mejor;
            if (getMoney(actual) > getMoney(mejor)) return actual;
            if (getMoney(actual) < getMoney(mejor)) return mejor;
            if (getContracts(actual) > getContracts(mejor)) return actual;
            return mejor;
        }, null);
    }

    function validateAction(actionType, actionData, context) {
        const players = context?.players || [];
        const playerIndex = context?.playerIndex ?? 0;
        const player = players[playerIndex];
        const gameState = context?.gameState || {};
        const varieties = context?.varieties || {};
        const processes = context?.processes || {};
        const contracts = context?.contracts || [];
        const roasterCosts = context?.roasterCosts || DEFAULT_ROASTER_COSTS;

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

        const paDisponibles = player.paRestantes ?? 0;
        if (paDisponibles < 1) {
            return false;
        }

        switch (actionType) {
            case 'PLANTAR': {
                const variedad = varieties[actionData?.tipo];
                return !!variedad && getMoney(player) >= (variedad.costePlantacion || 0);
            }

            case 'VENDER': {
                const tipo = actionData?.tipo;
                const cantidad = actionData?.cantidad ?? 0;
                const stock = player.inventario?.[getInventoryKey('verde', tipo)] || 0;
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
                const coste = getProcessingCost(process, cantidad);

                return !!process &&
                    hasRoaster(player, tipoGrano) &&
                    Number.isFinite(cantidad) &&
                    cantidad > 0 &&
                    cantidad <= capacidad &&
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
        getEffectiveYield,
        getInventoryKey,
        getMoney,
        getOfferFactor,
        getPV,
        getProcessingCapacity,
        getProcessingCost,
        getRoasterCost,
        getRoundFactor,
        getRoasterMap,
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
