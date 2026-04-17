// sync.js - Validacion y sincronizacion de acciones del juego

class GameSync {
    constructor(networkInstance) {
        this.network = networkInstance;
    }

    // ===================================
    // VALIDACION DE ACCIONES
    // ===================================

    validateAction(actionType, actionData, playerIndex) {
        if (!window.rules?.validateAction) {
            console.warn('⚠️ rules.validateAction no disponible');
            return true;
        }

        const context = {
            contracts: window.contratosDisponibles || [],
            gameState: window.gameState || {},
            isHost: !!this.network?.isHost,
            playerIndex,
            players: window.jugadores || [],
            processes: window.procesos || {},
            roasterCosts: window.costeTostadoras || {},
            varieties: window.variedades || {}
        };

        return window.rules.validateAction(actionType, actionData, context);
    }

    // ===================================
    // CHECKSUM PARA DETECCION DE DESINCRONIZACION
    // ===================================

    generateChecksum(gameState, jugadores) {
        const stateString = JSON.stringify({
            jugadorActual: gameState?.jugadorActual ?? 0,
            paRestantes: (jugadores || []).map((jugador) => jugador?.paRestantes ?? 0),
            pvs: (jugadores || []).map((jugador) => jugador?.puntosVictoria ?? 0),
            ronda: gameState?.rondaActual ?? 0
        });

        let hash = 0;
        for (let i = 0; i < stateString.length; i += 1) {
            const char = stateString.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash |= 0;
        }

        return hash.toString(16);
    }

    verifyChecksum(remoteChecksum) {
        const localChecksum = this.generateChecksum(window.gameState, window.jugadores);

        if (localChecksum !== remoteChecksum) {
            console.warn('⚠️ Checksums no coinciden - posible desincronizacion');
            console.log('Local:', localChecksum, 'Remoto:', remoteChecksum);
            return false;
        }

        return true;
    }
}

window.GameSync = GameSync;
