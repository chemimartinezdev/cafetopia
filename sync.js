// sync.js - Validacion y sincronizacion de acciones del juego

(function (global) {

class GameSync {
    constructor(networkInstance) {
        this.network = networkInstance;
    }

    // ===================================
    // VALIDACION DE ACCIONES
    // ===================================

    validateAction(actionType, actionData, playerIndex, isActorHost = !!this.network?.isHost) {
        if (!global.rules?.validateAction) {
            console.warn('⚠️ rules.validateAction no disponible');
            return true;
        }

        const context = {
            almacenamientoConfig: global.almacenamientoConfig || {},
            contracts: global.contratosDisponibles || [],
            gameState: global.gameState || {},
            infraestructuraConfig: global.infraestructuraConfig || {},
            investigacionVariedadesConfig: global.investigacionVariedadesConfig || {},
            mejorasInfraestructuraConfig: global.mejorasInfraestructuraConfig || {},
            isHost: !!isActorHost,
            playerIndex,
            players: global.jugadores || [],
            processes: global.procesos || {},
            roasterCosts: global.costeTostadoras || {},
            varieties: global.variedades || {}
        };

        return global.rules.validateAction(actionType, actionData, context);
    }

    // ===================================
    // CHECKSUM PARA DETECCION DE DESINCRONIZACION
    // ===================================

    generateChecksum(gameState, jugadores) {
        const stateString = JSON.stringify({
            activos: (jugadores || []).map((jugador) => jugador?.activos ?? {}),
            almacenamiento: (jugadores || []).map((jugador) => jugador?.almacenamiento ?? {}),
            dinero: (jugadores || []).map((jugador) => jugador?.dinero ?? 0),
            inventario: (jugadores || []).map((jugador) => jugador?.inventario ?? {}),
            jugadorActual: gameState?.jugadorActual ?? 0,
            mejoras: (jugadores || []).map((jugador) => jugador?.mejoras ?? {}),
            paRestantes: (jugadores || []).map((jugador) => jugador?.paRestantes ?? 0),
            parcelas: (jugadores || []).map((jugador) => jugador?.parcelas ?? []),
            prestamos: (jugadores || []).map((jugador) => !!jugador?.prestamoTomado),
            ventasGratis: (jugadores || []).map((jugador) => jugador?.ventasGratisUsadas ?? 0),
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
        const localChecksum = this.generateChecksum(global.gameState, global.jugadores);

        if (localChecksum !== remoteChecksum) {
            console.warn('⚠️ Checksums no coinciden - posible desincronizacion');
            console.log('Local:', localChecksum, 'Remoto:', remoteChecksum);
            return false;
        }

        return true;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = GameSync;
}

if (global) {
    global.GameSync = GameSync;
}

})(typeof window !== 'undefined' ? window : globalThis);
