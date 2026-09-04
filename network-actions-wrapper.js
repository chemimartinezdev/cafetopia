// network-actions-wrapper.js
// Wrapper para interceptar acciones del juego y enrutarlas por la red

// ===================================
// GUARDAR FUNCIONES ORIGINALES
// ===================================

let funcionesOriginales = {};

function guardarFuncionesOriginales() {
    funcionesOriginales.plantar = window.plantar;
    funcionesOriginales.comprarTostadora = window.comprarTostadora; // Función interna sin modal
    funcionesOriginales.confirmarCompraTostadora = window.confirmarCompraTostadora; // Función con modal
    funcionesOriginales.procesarCafe = window.procesarCafe;
    funcionesOriginales.ejecutarVenta = window.ejecutarVenta;
    funcionesOriginales.intentarCumplirContrato = window.intentarCumplirContrato; // Función interna sin alertas
    funcionesOriginales.confirmarCumplirContrato = window.confirmarCumplirContrato; // Función con alertas
    funcionesOriginales.pasarTurno = window.pasarTurno;
    funcionesOriginales.iniciarRonda = window.iniciarRonda;
    funcionesOriginales.comprarSilo = window.comprarSilo;
    funcionesOriginales.pedirPrestamo = window.pedirPrestamo;
    funcionesOriginales.construirLoseta = window.construirLoseta;
    funcionesOriginales.investigarVariedad = window.investigarVariedad;
    funcionesOriginales.mejorarInfraestructura = window.mejorarInfraestructura;
    funcionesOriginales.mezclarBlend = window.mezclarBlend;

    console.log('✅ Funciones originales guardadas:', Object.keys(funcionesOriginales));
}

// ===================================
// FUNCIÓN HELPER PARA OBTENER FUNCIONES ORIGINALES CON FALLBACK
// ===================================

// Función helper para obtener la función original con fallback
function obtenerFuncionOriginal(nombre) {
    // Primero intentar desde funcionesOriginales
    if (funcionesOriginales?.[nombre] && typeof funcionesOriginales[nombre] === 'function') {
        return funcionesOriginales[nombre];
    }
    // Si no está en funcionesOriginales, intentar obtener directamente
    // (esto puede pasar si el wrapper se llama antes de que se inicialice)
    const fnWindow = window[nombre];
    if (typeof fnWindow === 'function' && fnWindow.name !== nombre + 'Wrapper') {
        // Verificar que no sea el wrapper mismo
        return fnWindow;
    }
    return null;
}

// ===================================
// WRAPPERS DE ACCIONES
// ===================================

async function plantarWrapper(tipo) {
    console.log(`🌱 plantarWrapper llamado - tipo: ${tipo}, modo: ${gameNetwork?.gameMode}`);

    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        console.log('→ Ejecutando localmente (modo local)');
        const fnPlantar = obtenerFuncionOriginal('plantar');
        if (typeof fnPlantar === 'function') {
            return await fnPlantar(tipo);
        }
        return;
    }

    console.log('→ Enrutando a través de networkAction');
    return await networkAction('PLANTAR', { tipo });
}

async function confirmarCompraTostadoraWrapper(tipo) {
    console.log(`🏭 confirmarCompraTostadoraWrapper llamado - tipo: ${tipo}, gameNetwork: ${gameNetwork ? gameNetwork.gameMode : 'undefined'}`);

    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        console.log('→ Modo local: usando función original de confirmación');
        // En modo local, usar la función original de confirmación
        const fnConfirmar = obtenerFuncionOriginal('confirmarCompraTostadora');
        if (typeof fnConfirmar === 'function') {
            return await fnConfirmar(tipo);
        } else {
            console.error('❌ confirmarCompraTostadora no está disponible');
            console.error('funcionesOriginales:', funcionesOriginales);
            return;
        }
    }

    console.log('→ Modo online: mostrando confirmación y luego enviando por red');

    // Mostrar confirmación primero
    const jugador = window.jugadores[gameNetwork.isHost ? 0 : 1];

    // Verificaciones básicas
    if (jugador.paRestantes < 1) {
        await mostrarAlerta('No tienes PA suficientes para comprar la tostadora.', 'advertencia');
        return;
    }

    const estado = jugador.activos.tostadoras || {};
    if (estado[tipo]) {
        await mostrarAlerta(`Ya tienes la tostadora de ${window.variedades[tipo].nombre}.`, 'info');
        return;
    }

    const costesJugador = window.rules.getCosteTostadorasJugador(jugador, window.costeTostadoras);
    const coste = costesJugador[tipo] || { A: 1500, B: 2000, E: 2500 }[tipo];

    // Mostrar confirmación
    const confirmar = await mostrarConfirmacion(
        `Comprar Tostadora de ${window.variedades[tipo].nombre} por ${coste} €? (Coste: 1 PA)`,
        'Comprar Tostadora'
    );

    if (!confirmar) {
        console.log('→ Usuario canceló la compra');
        return; // Usuario canceló - no hacer nada, no consumir PA
    }

    if (jugador.dinero < coste) {
        await mostrarAlerta('No tienes suficiente dinero para esta máquina.', 'error');
        return;
    }

    // Usuario aceptó - enviar por red
    console.log('→ Usuario aceptó, enviando por networkAction');
    return await networkAction('COMPRAR_TOSTADORA', { tipo });
}

// Wrapper para la función interna de compra (sin confirmación)
async function comprarTostadoraWrapper(tipo) {
    console.log(`🏭 comprarTostadoraWrapper llamado - tipo: ${tipo}, gameNetwork: ${gameNetwork ? gameNetwork.gameMode : 'undefined'}`);

    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        console.log('→ Modo local: usando función original de compra directa');
        const fnComprar = obtenerFuncionOriginal('comprarTostadora');
        if (typeof fnComprar === 'function') {
            return await fnComprar(tipo);
        } else {
            console.error('❌ comprarTostadora no está disponible');
            return;
        }
    }

    // En modo online, esta función solo debería llamarse desde la red
    console.log('→ Modo online: ejecutando compra directa desde red');
    return await networkAction('COMPRAR_TOSTADORA', { tipo });
}

async function procesarCafeWrapper(tipoGrano, tipoProceso, cantidad) {
    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        const fnProcesar = obtenerFuncionOriginal('procesarCafe');
        if (typeof fnProcesar === 'function') {
            return await fnProcesar(tipoGrano, tipoProceso, cantidad);
        }
        return;
    }

    return await networkAction('PROCESAR_CAFE', { tipoGrano, tipoProceso, cantidad });
}

async function ejecutarVentaWrapper() {
    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        const fnVenta = obtenerFuncionOriginal('ejecutarVenta');
        if (typeof fnVenta === 'function') {
            return await fnVenta();
        }
        return;
    }

    // Obtener datos del modal de venta
    const tipo = window.tipoVentaActual;
    const categoria = window.categoriaVentaActual || 'verde';
    const cantidad = parseInt(document.getElementById('cantidadVenta')?.value || 1);

    return await networkAction('VENDER', { tipo, cantidad, categoria });
}

async function intentarCumplirContratoWrapper(contratoId) {
    console.log(`📋 intentarCumplirContratoWrapper llamado - contratoId: ${contratoId}, modo: ${gameNetwork?.gameMode}`);

    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        console.log('→ Modo local: ejecutando función original');
        const fnCumplir = obtenerFuncionOriginal('intentarCumplirContrato');
        if (typeof fnCumplir === 'function') {
            return await fnCumplir(contratoId);
        }
        return;
    }

    console.log('→ Modo online: validando y luego enviando por red');

    const jugador = window.jugadores[gameNetwork.isHost ? 0 : 1];
    const contrato = window.contratosDisponibles?.find(c => c.id === contratoId);

    // Validaciones básicas (con alertas)
    if (!contrato) {
        await mostrarAlerta("Contrato no encontrado", 'error');
        return;
    }

    if (jugador.paRestantes < 1) {
        await mostrarAlerta("No tienes PA suficientes!", 'advertencia');
        return;
    }

    // Usamos la función de utilidad para obtener la clave exacta del inventario
    const obtenerKeyInventario = (tipo, grano) => `${tipo}_${grano}`;
    const inventarioKey = obtenerKeyInventario(contrato.tipo, contrato.grano);

    const stockDisponible = jugador.inventario[inventarioKey] || 0;

    if (stockDisponible < contrato.cantidadRequerida) {
        // Accedemos directamente a variedades con el grano ('A', 'B' o 'E')
        const infoVariedad = window.variedades[contrato.grano];
        const nombreCafe = contrato.tipo === 'verde'
            ? `${infoVariedad.nombre} Verde`
            : `${infoVariedad.nombre} ${contrato.tipo.includes('artesanal') ? 'Premium' : 'Comercial'}`;

        await mostrarAlerta(
            `Necesitas ${contrato.cantidadRequerida} sacos de ${nombreCafe}. Solo tienes ${stockDisponible}.`,
            'advertencia'
        );
        return;
    }

    // Validaciones pasadas - enviar por red
    console.log('→ Validaciones pasadas, enviando por networkAction');
    return await networkAction('CUMPLIR_CONTRATO', { contratoId });
}

async function pasarTurnoWrapper() {
    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        const fnTurno = obtenerFuncionOriginal('pasarTurno');
        if (typeof fnTurno === 'function') {
            return await fnTurno();
        }
        return;
    }

    return await networkAction('PASAR_TURNO', {});
}

async function comprarSiloWrapper() {
    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        const fnSilo = obtenerFuncionOriginal('comprarSilo');
        if (typeof fnSilo === 'function') {
            return await fnSilo();
        }
        return;
    }

    return await networkAction('COMPRAR_SILO', {});
}

async function pedirPrestamoWrapper() {
    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        const fn = obtenerFuncionOriginal('pedirPrestamo');
        if (typeof fn === 'function') {
            return await fn();
        }
        return;
    }

    return await networkAction('PEDIR_PRESTAMO', {});
}

async function construirLosetaWrapper(tipo, casilla) {
    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        const fn = obtenerFuncionOriginal('construirLoseta');
        if (typeof fn === 'function') {
            return await fn(tipo, casilla);
        }
        return;
    }

    return await networkAction('CONSTRUIR_LOSETA', { tipo, casilla });
}

async function investigarVariedadWrapper(mejoraId) {
    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        const fn = obtenerFuncionOriginal('investigarVariedad');
        if (typeof fn === 'function') {
            return await fn(mejoraId);
        }
        return;
    }

    return await networkAction('INVESTIGAR_VARIEDAD', { mejoraId });
}

async function mejorarInfraestructuraWrapper(mejoraId) {
    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        const fn = obtenerFuncionOriginal('mejorarInfraestructura');
        if (typeof fn === 'function') {
            return await fn(mejoraId);
        }
        return;
    }

    return await networkAction('MEJORAR_INFRAESTRUCTURA', { mejoraId });
}

async function mezclarBlendWrapper(lotes) {
    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        const fn = obtenerFuncionOriginal('mezclarBlend');
        if (typeof fn === 'function') {
            return await fn(lotes);
        }
        return;
    }

    return await networkAction('MEZCLAR_BLEND', { lotes });
}

async function iniciarRondaWrapper() {
    console.log('🔄 iniciarRondaWrapper() llamado');
    console.log('📡 gameNetwork:', gameNetwork ? `modo: ${gameNetwork.gameMode}` : 'undefined');
    console.log('📝 funcionesOriginales.iniciarRonda:', typeof funcionesOriginales.iniciarRonda);

    if (!gameNetwork || gameNetwork.gameMode === 'local') {
        console.log('→ Ejecutando en modo local, llamando a función original');
        if (typeof funcionesOriginales.iniciarRonda === 'function') {
            return await funcionesOriginales.iniciarRonda();
        } else {
            console.error('❌ ERROR: funcionesOriginales.iniciarRonda NO ES UNA FUNCIÓN');
            console.error('funcionesOriginales:', funcionesOriginales);
            return;
        }
    }

    console.log('→ Ejecutando en modo online, enviando por red');
    return await networkAction('INICIAR_RONDA', {});
}

// ===================================
// APLICAR WRAPPERS
// ===================================

function aplicarWrappersDeRed() {
    // Primero guardar las originales
    guardarFuncionesOriginales();

    // Luego reemplazarlas con los wrappers
    window.plantar = plantarWrapper;
    window.confirmarCompraTostadora = confirmarCompraTostadoraWrapper; // Función que muestra confirmación
    window.comprarTostadora = comprarTostadoraWrapper; // Función interna de compra
    window.procesarCafe = procesarCafeWrapper;
    window.ejecutarVenta = ejecutarVentaWrapper;
    window.intentarCumplirContrato = intentarCumplirContratoWrapper;
    window.pasarTurno = pasarTurnoWrapper;
    window.iniciarRonda = iniciarRondaWrapper;
    window.comprarSilo = comprarSiloWrapper;
    window.pedirPrestamo = pedirPrestamoWrapper;
    window.construirLoseta = construirLosetaWrapper;
    window.investigarVariedad = investigarVariedadWrapper;
    window.mejorarInfraestructura = mejorarInfraestructuraWrapper;
    window.mezclarBlend = mezclarBlendWrapper;

    console.log('✅ Wrappers de red aplicados');
}

// Exportar para acceso desde executeActionLocally
window.funcionesOriginales = funcionesOriginales;
window.aplicarWrappersDeRed = aplicarWrappersDeRed;

// Aplicar wrappers al cargar - DESPUÉS de que todo esté listo
function inicializarWrappers() {
    // Esperar a que todas las funciones originales estén cargadas
    const esperarFunciones = setInterval(() => {
        if (window.plantar && window.comprarTostadora && window.confirmarCompraTostadora && window.ejecutarVenta) {
            clearInterval(esperarFunciones);
            aplicarWrappersDeRed();
            console.log('✅ Wrappers de red aplicados y listos');
        }
    }, 100);

    // Timeout de seguridad
    setTimeout(() => {
        clearInterval(esperarFunciones);
        if (!window.funcionesOriginales?.plantar) {
            console.warn('⚠️ Timeout esperando funciones - aplicando wrappers de todos modos');
            aplicarWrappersDeRed();
        }
    }, 3000);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarWrappers);
} else {
    inicializarWrappers();
}

// Exportar para llamada manual si es necesario
window.inicializarWrappers = inicializarWrappers;
