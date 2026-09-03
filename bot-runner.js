// bot-runner.js - Conecta el cerebro puro de bot.js con la partida real en el navegador.
// No contiene heuristicas de decision (eso vive en bot.js); solo construye el context,
// pide una accion y la ejecuta por el mismo camino que usaria un jugador humano local
// (networkAction, que en modo local delega a executeActionLocally).
//
// El bot solo juega en modo local: Cafetopia es de 2 jugadores, y en una partida
// online ambos slots ya los ocupan los humanos (host + quien se une por codigo), asi
// que no hay hueco donde insertar un bot ahi.

(function () {
    let botActivo = false;
    let botPlayerIndex = null;
    let botNivel = 'medio';
    let ejecutando = false;

    function construirContext() {
        const player = window.jugadores?.[botPlayerIndex];
        return {
            almacenamientoConfig: window.almacenamientoConfig || {},
            contracts: window.contratosDisponibles || [],
            gameState: window.gameState || {},
            infraestructuraConfig: window.infraestructuraConfig || {},
            investigacionVariedadesConfig: window.investigacionVariedadesConfig || {},
            mejorasInfraestructuraConfig: window.mejorasInfraestructuraConfig || {},
            isHost: !!window.gameNetwork?.isHost,
            marketPrices: window.gameState?.preciosMercado || {},
            nivel: botNivel,
            player,
            playerIndex: botPlayerIndex,
            players: window.jugadores || [],
            processes: window.procesos || {},
            roasterCosts: window.costeTostadoras || {},
            varieties: window.variedades || {}
        };
    }

    function esperarMs(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    async function ejecutarAccion(candidata) {
        const { actionType, actionData } = candidata;
        // networkAction delega a executeActionLocally cuando gameMode es 'local',
        // que es el unico modo en el que activarBot() se usa (ver nota de cabecera).
        return window.networkAction
            ? window.networkAction(actionType, actionData)
            : window.executeActionLocally?.(actionType, actionData);
    }

    async function jugarTurnoDelBot() {
        if (!botActivo || ejecutando) return;
        if (window.gameState?.jugadorActual !== botPlayerIndex) return;
        if (window.gameState?.partidaFinalizada) return;

        ejecutando = true;
        try {
            // Un turno puede encadenar varias acciones (cada una gasta 1 PA); seguimos
            // jugando mientras el bot siga siendo el jugador activo y tenga PA.
            while (
                botActivo &&
                window.gameState?.jugadorActual === botPlayerIndex &&
                !window.gameState?.partidaFinalizada &&
                (window.jugadores?.[botPlayerIndex]?.paRestantes || 0) > 0
            ) {
                const context = construirContext();
                const candidata = window.bot?.decidirAccion(context);

                if (!candidata) {
                    await ejecutarAccion({ actionType: 'PASAR_TURNO', actionData: {} });
                } else {
                    await ejecutarAccion(candidata);
                }

                // gastarPAyCambiarTurno cambia de turno via setTimeout(500ms); esperamos
                // un poco mas para no adelantarnos al propio estado del juego.
                await esperarMs(700);
            }
        } finally {
            ejecutando = false;
        }
    }

    function activarBot(playerIndex, nivel) {
        botActivo = true;
        botPlayerIndex = playerIndex;
        botNivel = window.bot?.NIVELES?.includes(nivel) ? nivel : 'medio';

        const actualizarIUOriginal = window.actualizarIU;
        window.actualizarIU = function actualizarIUConBot() {
            if (actualizarIUOriginal) actualizarIUOriginal();
            void jugarTurnoDelBot();
        };

        void jugarTurnoDelBot();
    }

    function desactivarBot() {
        botActivo = false;
        botPlayerIndex = null;
    }

    window.activarBot = activarBot;
    window.desactivarBot = desactivarBot;
})();
