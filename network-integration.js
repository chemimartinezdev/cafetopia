// network-integration.js - Integracion Socket.io con el juego

let gameNetwork = null;
let gameSync = null;

function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
}

function replaceArrayContents(target, source) {
    if (!Array.isArray(target)) return;
    target.length = 0;
    (source || []).forEach((item) => target.push(item));
}

function buildSerializableState() {
    return {
        contratosCompletados: deepClone(window.contratosCompletados || []),
        contratosDisponibles: deepClone(window.contratosDisponibles || []),
        gameState: deepClone(window.gameState || {}),
        jugadores: deepClone(window.jugadores || [])
    };
}

// ===================================
// INICIALIZACION
// ===================================

function initializeNetwork() {
    console.log('Inicializando Socket.io...');

    gameNetwork = new GameNetworkSocketIO();

    const serverUrl = `${window.location.protocol}//${window.location.host}`;
    console.log('Conectando a:', serverUrl);
    gameNetwork.connect(serverUrl);

    gameNetwork.onGameCreated((data) => {
        console.log('Partida creada:', data.gameId);
        mostrarPantallaEspera(data.gameId);
    });

    gameNetwork.onPlayerJoined((data) => {
        console.log('Jugador unido:', data.playerName);
        iniciarPartidaMultijugador(data.playerName);
        gameNetwork.sendStateSync(buildSerializableState());
    });

    gameNetwork.onGameJoined((data) => {
        console.log('Unido a partida:', data.gameId);
        iniciarPartidaMultijugador(data.opponentName);
    });

    gameNetwork.onGameAction((data) => {
        void aplicarAccionRecibida(data);
    });

    gameNetwork.onStateSync((state) => {
        aplicarSincronizacionEstado(state);
    });

    gameNetwork.onOpponentDisconnected(() => {
        manejarDesconexion();
    });

    gameNetwork.onError((message) => {
        alert(`Error: ${message}`);
    });

    if (window.GameSync) {
        gameSync = new GameSync(gameNetwork);
    }

    window.gameNetwork = gameNetwork;
    window.gameSync = gameSync;

    mostrarLobby();

    console.log('Sistema de red listo');
}

// ===================================
// FUNCIONES DE LOBBY
// ===================================

function mostrarLobby() {
    const lobbyHTML = `
        <div id="lobby-overlay" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.8); display: flex; align-items: center; justify-content: center; z-index: 10000;">
            <div style="background: white; padding: 40px; border-radius: 15px; max-width: 500px; text-align: center;">
                <h2 style="margin-bottom: 30px;">CAFETOPIA - Multijugador</h2>
                <div id="lobby-menu">
                    <button onclick="iniciarModoLocal()" style="width: 100%; padding: 15px; margin: 10px 0; font-size: 16px; cursor: pointer;">
                        Jugar Local (2 jugadores, mismo PC)
                    </button>
                    <button onclick="crearPartida()" style="width: 100%; padding: 15px; margin: 10px 0; font-size: 16px; cursor: pointer;">
                        Crear Partida Online
                    </button>
                    <button onclick="unirsePartida()" style="width: 100%; padding: 15px; margin: 10px 0; font-size: 16px; cursor: pointer;">
                        Unirse a Partida
                    </button>
                    <button onclick="iniciarModoBot()" style="width: 100%; padding: 15px; margin: 10px 0; font-size: 16px; cursor: pointer;">
                        Jugar contra el Bot
                    </button>
                </div>
                <div id="lobby-espera" style="display: none;">
                    <h3>Esperando jugador...</h3>
                    <p>Comparte este codigo:</p>
                    <div style="font-family: monospace; font-size: 32px; font-weight: bold; padding: 20px; background: #f0f0f0; border-radius: 8px; margin: 20px 0;" id="codigo-partida">---</div>
                    <button onclick="copiarCodigo()" style="padding: 10px 20px; font-size: 16px; cursor: pointer;">
                        Copiar Codigo
                    </button>
                    <br><br>
                    <button onclick="cancelarEspera()" style="padding: 10px 20px; font-size: 14px; cursor: pointer;">
                        Cancelar
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', lobbyHTML);
}

function ocultarLobby() {
    const lobby = document.getElementById('lobby-overlay');
    if (lobby) {
        lobby.remove();
    }
}

function mostrarPantallaEspera(gameId) {
    document.getElementById('lobby-menu').style.display = 'none';
    document.getElementById('lobby-espera').style.display = 'block';
    document.getElementById('codigo-partida').textContent = gameId;
}

function copiarCodigo() {
    const codigo = document.getElementById('codigo-partida').textContent;
    navigator.clipboard.writeText(codigo).then(() => {
        alert('Codigo copiado al portapapeles');
    }).catch(() => {
        alert(`Codigo: ${codigo}`);
    });
}

function cancelarEspera() {
    gameNetwork.disconnect();
    ocultarLobby();
    mostrarLobby();
}

// ===================================
// ACCIONES DEL USUARIO
// ===================================

function iniciarModoLocal() {
    gameNetwork.gameMode = 'local';
    gameNetwork.isActionInitiator = true;
    ocultarLobby();

    if (typeof window.iniciarJuego === 'function') {
        window.iniciarJuego();
    }

    alert('Modo local activado. Ambos jugadores comparten el mismo teclado.');
}

function iniciarModoBot() {
    const niveles = {
        '1': 'muy_facil',
        '2': 'facil',
        '3': 'medio',
        '4': 'dificil',
        '5': 'muy_dificil'
    };
    const etiquetas = '1) Muy facil\n2) Facil\n3) Medio\n4) Dificil\n5) Muy dificil';
    const eleccion = prompt(`Elige la dificultad del bot:\n${etiquetas}`, '3');
    if (!eleccion) return;

    const nivel = niveles[eleccion.trim()];
    if (!nivel) {
        alert('Dificultad no reconocida. Usa un numero del 1 al 5.');
        return;
    }

    gameNetwork.gameMode = 'local';
    gameNetwork.isActionInitiator = true;
    ocultarLobby();

    if (typeof window.iniciarJuego === 'function') {
        window.iniciarJuego();
    }

    if (window.jugadores?.[1]) {
        window.jugadores[1].nombre = `Bot (${nivel.replace('_', ' ')})`;
    }

    window.activarBot?.(1, nivel);

    alert(`Bot activado en dificultad "${nivel.replace('_', ' ')}". Juegas contra el en modo local.`);
}

function crearPartida() {
    const nombre = prompt('Tu nombre (Jugador 1):');
    if (!nombre) return;

    gameNetwork.createGame(nombre.trim());
}

function unirsePartida() {
    const gameId = prompt('Codigo de partida:');
    if (!gameId) return;

    const nombre = prompt('Tu nombre (Jugador 2):');
    if (!nombre) return;

    gameNetwork.joinGame(gameId.trim().toUpperCase(), nombre.trim());
}

// ===================================
// INICIO DE PARTIDA MULTIJUGADOR
// ===================================

function iniciarPartidaMultijugador(nombreOponente) {
    ocultarLobby();

    if (typeof window.iniciarJuego === 'function') {
        window.iniciarJuego();
    }

    setTimeout(() => {
        const miIndice = gameNetwork.isHost ? 0 : 1;
        const oponenteIndice = gameNetwork.isHost ? 1 : 0;

        if (window.jugadores?.[miIndice]) {
            window.jugadores[miIndice].nombre = gameNetwork.playerName;
            window.jugadores[oponenteIndice].nombre = nombreOponente;

            if (typeof window.actualizarIU === 'function') {
                window.actualizarIU();
            }

            actualizarEstadoTurno();
            bloquearBotonesHost();

            const mensaje = gameNetwork.isHost
                ? 'Tu eres el host. Puedes empezar la partida.'
                : 'Esperando a que el host inicie la partida...';

            alert(`Partida iniciada.\n\nTu: ${gameNetwork.playerName}\nOponente: ${nombreOponente}\n\n${mensaje}`);
        }
    }, 100);
}

// ===================================
// NETWORK ACTION
// ===================================

async function networkAction(actionType, actionData) {
    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        return executeActionLocally(actionType, actionData);
    }

    if (!gameSync) {
        console.error('gameSync no esta inicializado');
        return executeActionLocally(actionType, actionData);
    }

    const miIndice = gameNetwork.isHost ? 0 : 1;
    const jugadorActual = window.gameState?.jugadorActual ?? 0;

    if (actionType !== 'INICIAR_RONDA' && miIndice !== jugadorActual) {
        await mostrarAlerta('No es tu turno', 'advertencia');
        return false;
    }

    if (!gameSync.validateAction(actionType, actionData, miIndice)) {
        await mostrarAlerta('No puedes realizar esta accion', 'advertencia');
        return false;
    }

    gameNetwork.isActionInitiator = true;
    const success = await executeActionLocally(actionType, actionData);

    if (!success) {
        return false;
    }

    const snapshot = {
        checksum: gameSync.generateChecksum(window.gameState, window.jugadores),
        jugadorActual: window.gameState?.jugadorActual ?? 0,
        paRestantes: window.jugadores[miIndice]?.paRestantes ?? 0,
        rondaActual: window.gameState?.rondaActual ?? 0
    };

    gameNetwork.sendAction(actionType, actionData, snapshot);
    gameNetwork.sendStateSync(buildSerializableState());

    setTimeout(() => {
        actualizarEstadoTurno();
    }, 700);

    return true;
}

async function executeActionLocally(actionType, actionData) {
    try {
        const funciones = window.funcionesOriginales || window;

        switch (actionType) {
            case 'PLANTAR':
                await funciones.plantar?.(actionData.tipo);
                return true;

            case 'VENDER':
                window.tipoVentaActual = actionData.tipo;
                window.categoriaVentaActual = actionData.categoria || 'verde';
                if (typeof funciones.ejecutarVenta === 'function') {
                    const selectCantidad = document.getElementById('cantidadVenta');
                    if (selectCantidad) {
                        // El <select> solo acepta el value si existe una <option> igual;
                        // si nadie abrio el modal de venta antes para esta cantidad (p.ej.
                        // el bot vendiendo sin interaccion humana previa), no habria
                        // ninguna opcion y la asignacion se perderia en silencio -> NaN.
                        const opcionExiste = Array.from(selectCantidad.options)
                            .some((opcion) => opcion.value === String(actionData.cantidad));
                        if (!opcionExiste) {
                            const opcion = document.createElement('option');
                            opcion.value = actionData.cantidad;
                            opcion.textContent = actionData.cantidad;
                            selectCantidad.appendChild(opcion);
                        }
                        selectCantidad.value = actionData.cantidad;
                    }
                    await funciones.ejecutarVenta();
                }
                return true;

            case 'COMPRAR_TOSTADORA':
                await funciones.comprarTostadora?.(actionData.tipo);
                return true;

            case 'PROCESAR_CAFE':
                await funciones.procesarCafe?.(
                    actionData.tipoGrano,
                    actionData.tipoProceso,
                    actionData.cantidad
                );
                return true;

            case 'CUMPLIR_CONTRATO':
                await funciones.intentarCumplirContrato?.(actionData.contratoId);
                return true;

            case 'COMPRAR_SILO':
                await funciones.comprarSilo?.();
                return true;

            case 'PEDIR_PRESTAMO':
                await funciones.pedirPrestamo?.();
                return true;

            case 'CONSTRUIR_LOSETA':
                await funciones.construirLoseta?.(actionData.tipo, actionData.casilla);
                return true;

            case 'INVESTIGAR_VARIEDAD':
                await funciones.investigarVariedad?.(actionData.mejoraId);
                return true;

            case 'MEJORAR_INFRAESTRUCTURA':
                await funciones.mejorarInfraestructura?.(actionData.mejoraId);
                return true;

            case 'MEZCLAR_BLEND':
                await funciones.mezclarBlend?.(actionData.lotes);
                return true;

            case 'PASAR_TURNO':
                await funciones.pasarTurno?.();
                return true;

            case 'INICIAR_RONDA':
                await funciones.iniciarRonda?.();
                return true;

            default:
                console.warn('Tipo de accion desconocido:', actionType);
                return false;
        }
    } catch (error) {
        console.error('Error al ejecutar accion:', error);
        return false;
    }
}

// ===================================
// APLICAR ACCIONES RECIBIDAS
// ===================================

async function aplicarAccionRecibida(message) {
    const { actionType, actionData, snapshot } = message;
    const emisorIndice = gameNetwork.isHost ? 1 : 0;
    const emisorEsHost = !gameNetwork.isHost;

    if (gameSync && !gameSync.validateAction(actionType, actionData, emisorIndice, emisorEsHost)) {
        await mostrarAlerta(
            'Tu oponente ha intentado una accion invalida. Se ha ignorado para proteger la partida.',
            'error',
            'Accion rechazada'
        );
        return;
    }

    gameNetwork.isActionInitiator = false;
    await executeActionLocally(actionType, actionData);
    gameNetwork.isActionInitiator = true;

    if (snapshot?.checksum && gameSync && !gameSync.verifyChecksum(snapshot.checksum)) {
        await mostrarAlerta(
            'Se ha detectado una desincronizacion con tu oponente. Recarga la pagina para evitar inconsistencias en la partida.',
            'error',
            'Desincronizacion detectada'
        );
    }

    setTimeout(() => {
        actualizarEstadoTurno();
    }, 700);
}

function aplicarSincronizacionEstado(state) {
    console.log('Aplicando sincronizacion de estado');

    if (state.gameState) {
        Object.assign(window.gameState, deepClone(state.gameState));
    }

    if (state.jugadores) {
        replaceArrayContents(window.jugadores, deepClone(state.jugadores));
    }

    if (state.contratosDisponibles) {
        replaceArrayContents(window.contratosDisponibles, deepClone(state.contratosDisponibles));
    }

    if (state.contratosCompletados) {
        replaceArrayContents(window.contratosCompletados, deepClone(state.contratosCompletados));
    }

    if (typeof window.actualizarIU === 'function') {
        window.actualizarIU();
    }

    if (typeof window.actualizarUIContratos === 'function') {
        window.actualizarUIContratos();
    }
}

function manejarDesconexion() {
    const continuar = confirm('Se perdio la conexion. Continuar en modo local?');

    if (continuar) {
        gameNetwork.gameMode = 'local';
        gameNetwork.isActionInitiator = true;
        alert('Modo local activado. Puedes controlar ambos jugadores.');
    }
}

// ===================================
// GESTION DE TURNOS Y OVERLAY
// ===================================

function actualizarEstadoTurno() {
    const overlay = document.getElementById('turn-overlay');
    if (!overlay) return;

    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        overlay.classList.remove('active');
        bloquearBotonesHost();
        return;
    }

    const miIndice = gameNetwork.isHost ? 0 : 1;
    const jugadorActual = window.gameState?.jugadorActual ?? 0;
    const esMiTurno = miIndice === jugadorActual;
    const todosTerminaron = window.rules?.canStartNextRound
        ? window.rules.canStartNextRound(window.jugadores)
        : (window.jugadores?.every((jugador) => jugador.paRestantes === 0) ?? false);

    if (todosTerminaron || esMiTurno) {
        overlay.classList.remove('active');
    } else {
        overlay.classList.add('active');
    }

    bloquearBotonesHost();
}

function bloquearBotonesHost() {
    const btnIniciarRonda = document.getElementById('btn-iniciar-ronda');
    if (!btnIniciarRonda) return;

    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        return;
    }

    const miIndice = gameNetwork.isHost ? 0 : 1;
    const jugadorInicial = window.gameState?.jugadorInicial ?? 0;
    const todosTerminaron = window.rules?.canStartNextRound
        ? window.rules.canStartNextRound(window.jugadores)
        : (window.jugadores?.every((jugador) => jugador.paRestantes === 0) ?? false);

    if (todosTerminaron && miIndice !== jugadorInicial) {
        btnIniciarRonda.disabled = true;
        btnIniciarRonda.style.opacity = '0.5';
        btnIniciarRonda.style.cursor = 'not-allowed';
        btnIniciarRonda.title = 'Solo el jugador inicial puede iniciar la nueva ronda';
    } else if (todosTerminaron && miIndice === jugadorInicial) {
        btnIniciarRonda.disabled = false;
        btnIniciarRonda.style.opacity = '1';
        btnIniciarRonda.style.cursor = 'pointer';
        btnIniciarRonda.title = '';
    } else if (!window.gameState?.partidaIniciada && !gameNetwork.isHost) {
        btnIniciarRonda.disabled = true;
        btnIniciarRonda.style.opacity = '0.5';
        btnIniciarRonda.style.cursor = 'not-allowed';
        btnIniciarRonda.title = 'Solo el host puede empezar la partida';
    } else if (!window.gameState?.partidaIniciada && gameNetwork.isHost) {
        btnIniciarRonda.disabled = false;
        btnIniciarRonda.style.opacity = '1';
        btnIniciarRonda.style.cursor = 'pointer';
        btnIniciarRonda.title = '';
    }
}

const actualizarIUOriginal = window.actualizarIU;
window.actualizarIU = function actualizarIURed() {
    if (actualizarIUOriginal) {
        actualizarIUOriginal();
    }
    actualizarEstadoTurno();
    bloquearBotonesHost();
};

window.networkAction = networkAction;
window.initializeNetwork = initializeNetwork;
window.iniciarModoLocal = iniciarModoLocal;
window.iniciarModoBot = iniciarModoBot;
window.crearPartida = crearPartida;
window.unirsePartida = unirsePartida;
window.copiarCodigo = copiarCodigo;
window.cancelarEspera = cancelarEspera;
window.actualizarEstadoTurno = actualizarEstadoTurno;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeNetwork);
} else {
    initializeNetwork();
}
