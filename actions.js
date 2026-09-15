// actions.js

// ===================================
// FUNCIONES DE GESTIÓN DE TURNOS
// ===================================

// Obtener el jugador activo actual
function obtenerJugadorActual() {
    return jugadores[gameState.jugadorActual];
}

// Pasar al siguiente jugador
function cambiarTurno() {
    gameState.jugadorActual = (gameState.jugadorActual + 1) % jugadores.length;
    // La venta gratuita (VENTA_GRATIS_POR_TURNO) es por turno: al empezar el suyo, el
    // jugador que entra recupera su venta sin coste de PA.
    jugadores[gameState.jugadorActual].ventasGratisUsadas = 0;
    addLog(`--- Turno de ${jugadores[gameState.jugadorActual].nombre} ---`, 'info');
    actualizarIU();

    // Actualizar overlay de turno en modo multijugador
    if (typeof window.actualizarEstadoTurno === 'function') {
        window.actualizarEstadoTurno();
    }
}

// Gastar PA y cambiar automáticamente de turno
function gastarPAyCambiarTurno(jugador, cantidad = 1) {
    jugador.paRestantes -= cantidad;

    // Si el jugador se quedó sin PA, verificar si todos terminaron
    if (jugador.paRestantes === 0) {
        addLog(`${jugador.nombre} ha gastado todos sus PA.`, 'info', null, jugadores.indexOf(jugador));

        if (todosJugadoresHanTerminado()) {
            const finalizo = verificarFinDePartida();
            if (!finalizo) {
                addLog("Todos los jugadores han terminado sus PA. Inicia una nueva ronda.", 'alerta', null, null);
            }
            actualizarIU();
        } else {
            // Cambiar al siguiente jugador automáticamente
            setTimeout(() => cambiarTurno(), 500);
        }
    } else {
        // Cambiar de turno automáticamente después de cada acción
        setTimeout(() => cambiarTurno(), 500);
    }
}

// Exportar función para uso global
window.cambiarTurno = cambiarTurno;
window.gastarPAyCambiarTurno = gastarPAyCambiarTurno;

// Verificar si todos los jugadores han terminado sus PA
function todosJugadoresHanTerminado() {
    return jugadores.every(j => j.paRestantes === 0);
}

// ===================================
// FIN DE PARTIDA
// ===================================

function evaluarFinDePartida() {
    if (!gameState.partidaIniciada || gameState.partidaFinalizada) {
        return { finaliza: false };
    }

    if (window.rules?.evaluateGameEnd) {
        const resultado = window.rules.evaluateGameEnd({
            round: gameState.rondaActual,
            maxRounds: gameState.maxRondas,
            players: jugadores
        });
        return resultado?.finaliza ? { finaliza: true, motivo: resultado.motivo } : { finaliza: false };
    }

    // Fallback: la partida termina al acabar la ronda maxRondas.
    const maxRondas = Number.isFinite(gameState.maxRondas) ? gameState.maxRondas : null;
    if (maxRondas && gameState.rondaActual >= maxRondas) {
        return { finaliza: true, motivo: 'ronda' };
    }
    return { finaliza: false };
}

function determinarGanador() {
    if (window.rules?.determineWinner) {
        return window.rules.determineWinner(jugadores, gameState.preciosMercado);
    }
    // Fallback: dinero -> contratos -> valor de inventario.
    const valorInv = (j) => Object.keys(j.inventario || {}).reduce((t, k) => {
        const s = j.inventario[k] || 0;
        return s > 0 ? t + s * ((gameState.preciosMercado || {})[k.split('_').pop()] || 0) : t;
    }, 0);
    return jugadores.reduce((mejor, actual) => {
        if (!mejor) return actual;
        if (actual.dinero > mejor.dinero) return actual;
        if (actual.dinero < mejor.dinero) return mejor;
        if ((actual.contratosCompletados || 0) > (mejor.contratosCompletados || 0)) return actual;
        if ((actual.contratosCompletados || 0) < (mejor.contratosCompletados || 0)) return mejor;
        if (valorInv(actual) > valorInv(mejor)) return actual;
        return mejor;
    }, null);
}

// Descuenta la devolucion del prestamo a quien lo tomo. Idempotente: rules.liquidarPrestamos
// marca jugador.prestamoLiquidado, y el fallback comprueba ese flag.
function liquidarPrestamosPartida() {
    const cfg = window.prestamoConfig || { devolucion: 3600 };
    if (window.rules?.liquidarPrestamos) {
        window.rules.liquidarPrestamos(jugadores, cfg);
        return;
    }
    jugadores.forEach((j) => {
        if (j.prestamoTomado && !j.prestamoLiquidado) {
            j.dinero -= cfg.devolucion || 0;
            j.prestamoLiquidado = true;
        }
    });
}

async function finalizarPartida(detalle) {
    if (gameState.partidaFinalizada) return;
    gameState.partidaFinalizada = true;

    // Liquidacion de prestamos ANTES de decidir ganador: quien tomo su prestamo unico
    // devuelve prestamoConfig.devolucion. Se hace una sola vez (flag prestamoLiquidado
    // por jugador dentro de rules.liquidarPrestamos).
    liquidarPrestamosPartida();

    const ganador = determinarGanador();

    const motivoTexto = `Fin de la ronda ${gameState.maxRondas}. Gana quien mas dinero tiene.`;

    addLog(`🏁 Fin de partida. ${motivoTexto}`, 'alerta', null, null);

    actualizarIU();

    mostrarModalFinPartida({
        motivoTexto,
        ganador
    });
}

function verificarFinDePartida() {
    const resultado = evaluarFinDePartida();
    if (!resultado.finaliza) return false;
    void finalizarPartida(resultado);
    return true;
}

function mostrarModalFinPartida(detalle) {
    const modal = document.getElementById('modalFinPartida');
    const titulo = document.getElementById('modal-fin-titulo');
    const motivo = document.getElementById('modal-fin-motivo');
    const resumen = document.getElementById('modal-fin-resumen');
    const btnCerrar = document.getElementById('modal-fin-cerrar');

    if (!modal || !resumen || !btnCerrar || !motivo || !titulo) return;

    titulo.textContent = 'Fin de partida';
    motivo.textContent = detalle.motivoTexto || 'La partida ha terminado.';

    const ganador = detalle.ganador;
    const html = jugadores.map((j) => {
        const esGanador = ganador && j.nombre === ganador.nombre;
        const lineaPrestamo = j.prestamoTomado
            ? `<div class="modal-fin-prestamo">💳 −${(window.prestamoConfig?.devolucion || 3600)}€ (préstamo)</div>`
            : '';
        return `
            <div class="modal-fin-jugador ${esGanador ? 'ganador' : ''}">
                <h4>${esGanador ? '🏆 ' : ''}${j.nombre}</h4>
                <div class="modal-fin-dinero">💰 ${j.dinero.toFixed(0)}€</div>
                <div>📄 ${j.contratosCompletados || 0} contratos</div>
                <div class="modal-fin-prestigio">⭐ ${j.puntosVictoria} prestigio</div>
                ${lineaPrestamo}
            </div>
        `;
    }).join('');

    resumen.innerHTML = html;

    btnCerrar.onclick = () => {
        modal.classList.remove('mostrar');
    };

    modal.onclick = (e) => {
        if (e.target === modal) {
            modal.classList.remove('mostrar');
        }
    };

    modal.classList.add('mostrar');
}

// ===================================
// MERCADO Y EVENTOS DE RONDA
// ===================================

function obtenerIndiceDeterministico(max, semilla) {
    if (max <= 0) return 0;
    const seed = Math.abs((semilla * 9301 + 49297) % 233280);
    return seed % max;
}

// PRNG lineal congruente sembrado: mismo resultado para host y cliente si comparten
// la semilla (gameState.semillaPartida), sin depender de Math.random().
function crearPRNG(semilla) {
    let estado = Math.abs(Math.floor(semilla)) % 233280 || 1;
    return function () {
        estado = (estado * 9301 + 49297) % 233280;
        return estado / 233280;
    };
}

// Baraja el mazo de eventos como cartas fisicas: dos copias de cada evento (para que
// la secuencia dure toda la partida sin repetir la misma carta seguida de forma
// obvia), mezcladas con Fisher-Yates sembrado. Guarda el resultado en gameState para
// que la sincronizacion online lo lleve tal cual (el host lo genera una vez).
function barajarMazoEventos(semilla) {
    const ids = (window.eventosRonda || []).map((e) => e.id);
    const mazo = [...ids, ...ids];
    const rand = crearPRNG(semilla);
    for (let i = mazo.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [mazo[i], mazo[j]] = [mazo[j], mazo[i]];
    }
    gameState.mazoEventos = mazo;
    gameState.eventoIndice = 0;
}

function seleccionarEventoRonda() {
    if (!window.eventosRonda || window.eventosRonda.length === 0) {
        gameState.eventoRonda = null;
        gameState.modificadoresRonda = {};
        return;
    }

    // Si el mazo aun no existe (partida vieja, test) o se agoto, (re)barajar.
    if (!Array.isArray(gameState.mazoEventos) || gameState.mazoEventos.length === 0) {
        barajarMazoEventos(gameState.semillaPartida ?? Date.now());
    }
    if (gameState.eventoIndice >= gameState.mazoEventos.length) {
        barajarMazoEventos((gameState.semillaPartida ?? 0) + gameState.rondaActual);
    }

    const idEvento = gameState.mazoEventos[gameState.eventoIndice];
    gameState.eventoIndice += 1;
    const evento = window.eventosRonda.find((e) => e.id === idEvento) || null;

    gameState.eventoRonda = evento;
    gameState.modificadoresRonda = evento?.efectos ? JSON.parse(JSON.stringify(evento.efectos)) : {};

    if (evento) {
        addLog(`📣 Evento de ronda: ${evento.nombre} — ${evento.descripcion}`, 'info', null, null);
    }
}

// Bonus/penalizacion de produccion del evento de ronda para un jugador concreto.
// Si el efecto es negativo (Plagas), se resta la mitigacion de la defensa del Taller
// (jugador.mejoras.eventos[eventoId]) via rules.getEventoEfectoMitigado.
function obtenerBonusProduccion(jugador, tipoGrano) {
    const base = gameState.modificadoresRonda?.produccionBonus?.[tipoGrano] ?? 0;
    const eventoId = gameState.eventoRonda?.id;
    return window.rules?.getEventoEfectoMitigado
        ? window.rules.getEventoEfectoMitigado(jugador, base, eventoId)
        : base;
}

function obtenerBonusPrecioMercado() {
    return gameState.modificadoresRonda?.precioMercadoBonus ?? 0;
}

// Penalizacion de rendimiento industrial del evento Huelga, mitigada por la defensa
// del jugador (jugador.mejoras.eventos.huelga). El evento es siempre negativo.
function obtenerBonusRendimientoIndustrial(jugador) {
    const base = gameState.modificadoresRonda?.rendimientoIndustrialBonus ?? 0;
    return window.rules?.getEventoEfectoMitigado
        ? window.rules.getEventoEfectoMitigado(jugador, base, 'huelga')
        : base;
}

function obtenerBonusPARonda() {
    return gameState.modificadoresRonda?.bonusPA ?? 0;
}

function obtenerStockTotalPorVariedad(tipoGrano) {
    return jugadores.reduce((total, j) => total + (j.inventario[`verde_${tipoGrano}`] || 0), 0);
}

function obtenerJugadoresConStock(tipoGrano) {
    return jugadores.filter(j => (j.inventario[`verde_${tipoGrano}`] || 0) > 0).length;
}

function obtenerFactorOferta(tipoGrano, stockTotal) {
    if (window.rules?.getOfferFactor) {
        return window.rules.getOfferFactor(tipoGrano, stockTotal);
    }
    const tramos = {
        A: [4, 8, 14],
        B: [3, 6, 10],
        E: [3, 6, 9]   // debe coincidir con OFFER_TRAMOS_POR_VARIEDAD en rules.js
    };
    const [bajo, medio, alto] = tramos[tipoGrano] || [4, 8, 12];

    if (stockTotal <= bajo) return 1.15;
    if (stockTotal <= medio) return 1.0;
    if (stockTotal <= alto) return 0.85;
    return 0.7;
}

function obtenerFactorRonda() {
    if (window.rules?.getRoundFactor) {
        return window.rules.getRoundFactor(gameState.rondaActual);
    }
    if (gameState.rondaActual >= 8) return 1.2;
    if (gameState.rondaActual >= 5) return 1.1;
    return 1.0;
}

function obtenerFactorCompetencia(tipoGrano) {
    const jugadoresConStock = obtenerJugadoresConStock(tipoGrano);
    if (window.rules?.getCompetitionFactor) {
        return window.rules.getCompetitionFactor(jugadoresConStock);
    }
    if (jugadoresConStock >= 2) return 0.95;
    if (jugadoresConStock === 1) return 1.05;
    return 1.0;
}

function recalcularPreciosMercado() {
    const precios = {};
    const bonusEvento = obtenerBonusPrecioMercado();
    [ROBUSTA, ARABICA, GEISHA, BLEND].forEach((tipoGrano) => {
        const base = variedades[tipoGrano].precioVentaEmergencia;
        const stockTotal = obtenerStockTotalPorVariedad(tipoGrano);
        const precioBase = window.rules?.computeMarketPrice
            ? window.rules.computeMarketPrice({
                basePrice: base,
                stockTotal,
                round: gameState.rondaActual,
                playersWithStock: obtenerJugadoresConStock(tipoGrano),
                eventFactor: 1,
                variety: tipoGrano
            })
            : base;
        // El evento de mercado ("Pico de demanda") es un bonus fijo en €/saco, no un
        // multiplicador: se suma al precio ya calculado en vez de encadenarse en el.
        precios[tipoGrano] = Math.max(1, precioBase + bonusEvento);
    });

    gameState.preciosMercado = precios;
}

function obtenerPrecioMercado(tipoGrano) {
    if (!gameState.preciosMercado || Object.keys(gameState.preciosMercado).length === 0) {
        recalcularPreciosMercado();
    }
    const precio = gameState.preciosMercado?.[tipoGrano];
    if (Number.isFinite(precio)) return precio;
    return variedades[tipoGrano].precioVentaEmergencia;
}

// Devuelve la produccion final de sacos procesados para una cantidad de sacos verdes
// (multiplo de proceso.loteEntrada), ya incluyendo el bonus/penalizacion absoluta de
// eventos (ej. Huelga: -5 sacos, mitigada por la defensa del Taller). El ratio de
// conversion viene fijado por la receta (loteEntrada -> loteSalida), no por un
// "rendimiento" fraccionario. tipoProceso ('TOSTADO_ARTESANAL'/'TOSTADO_INDUSTRIAL')
// identifica el metodo por clave, no por referencia (`proceso` puede venir fusionado
// con overrides de pais/mejoras). `jugador` es necesario para la mitigacion de eventos.
function obtenerProduccionProcesada(proceso, cantidad, tipoProceso, jugador) {
    if (!proceso) return Math.max(1, cantidad);
    const produccionBase = window.rules?.getProcessingOutput
        ? window.rules.getProcessingOutput(proceso, cantidad)
        : cantidad;
    const esIndustrial = tipoProceso === 'TOSTADO_INDUSTRIAL';
    const bonusEvento = esIndustrial ? obtenerBonusRendimientoIndustrial(jugador) : 0;
    return Math.max(1, produccionBase + bonusEvento);
}

window.obtenerProduccionProcesada = obtenerProduccionProcesada;

function actualizarPanelMercado() {
    [ROBUSTA, ARABICA, GEISHA, BLEND].forEach((tipoGrano) => {
        const el = document.getElementById(`precio-mercado-${tipoGrano}`);
        if (el) el.textContent = obtenerPrecioMercado(tipoGrano);
        actualizarTrackMercado(tipoGrano);
    });
}

function actualizarTrackMercado(tipoGrano) {
    const contenedor = document.getElementById(`track-mercado-${tipoGrano}`);
    if (!contenedor || !window.rules?.getMarketTrack) return;

    const casillas = window.rules.getMarketTrack(tipoGrano);
    const precioActual = obtenerPrecioMercado(tipoGrano);
    const indiceActivo = window.rules.getMarketTrackIndex(tipoGrano, precioActual);

    contenedor.innerHTML = casillas.map((valor, indice) => `
        <div class="mercado-track-casilla ${indice === indiceActivo ? 'activa' : ''}" title="${valor}€">
            ${indice === indiceActivo ? '<span class="mercado-track-marcador">●</span>' : ''}
            <span class="mercado-track-valor">${valor}</span>
        </div>
    `).join('');
}

// Carril de casillas de reputacion por categoria de contrato (pequenos/medianos/
// grandes): casillas llenas hasta jugador.reputacionClientes[categoria], vacias el
// resto. Misma logica visual que actualizarTrackMercado, aplicada a un carril fijo
// de 4 casillas en vez de un track de precios.
function actualizarTrackReputacion(jugador) {
    const contenedor = document.getElementById('reputacion-track');
    if (!contenedor || !window.reputacionConfig) return;

    const { casillasPorCarril, bonoPorCategoria } = window.reputacionConfig;
    const categorias = [
        { key: 'pequenos', etiqueta: 'Pequeños' },
        { key: 'medianos', etiqueta: 'Medianos' },
        { key: 'grandes', etiqueta: 'Grandes' }
    ];
    const reputacion = jugador?.reputacionClientes || {};

    contenedor.innerHTML = categorias.map(({ key, etiqueta }) => {
        const nivel = reputacion[key] || 0;
        const casillasHTML = Array.from({ length: casillasPorCarril }, (_, indice) => `
            <div class="reputacion-track-casilla ${indice < nivel ? 'activa' : ''}"></div>
        `).join('');

        return `
            <div class="reputacion-track-fila">
                <span class="reputacion-track-etiqueta">${etiqueta}</span>
                <div class="reputacion-track-casillas">${casillasHTML}</div>
                <span class="reputacion-track-bono" title="Bono de fidelidad">+${bonoPorCategoria[key] || 0}€</span>
            </div>
        `;
    }).join('');
}

function actualizarEventoUI() {
    const contenedor = document.getElementById('evento-ronda');
    const titulo = document.getElementById('evento-ronda-titulo');
    const detalle = document.getElementById('evento-ronda-detalle');
    const tarjetas = document.getElementById('eventos-tarjetas');

    if (!contenedor || !titulo || !detalle || !tarjetas) return;

    const eventoActivo = gameState.eventoRonda;
    contenedor.classList.toggle('activo', !!eventoActivo);
    titulo.textContent = 'Eventos de ronda';
    detalle.textContent = eventoActivo ? `Activo: ${eventoActivo.nombre}` : 'Sin evento activo';

    renderizarTarjetasEventos(tarjetas, eventoActivo);
}

function renderizarTarjetasEventos(contenedor, eventoActivo) {
    if (!contenedor || !window.eventosRonda) return;
    const activoId = eventoActivo?.id;

    const tarjetasHTML = window.eventosRonda.map((evento) => {
        const esActivo = evento.id === activoId;
        const color = evento.color || '#6b6b6b';
        const badge = evento.badge || 'EV';
        const tags = construirTagsDesdeEfectos(evento.efectos);
        const tagsHTML = tags.map((tag) => `<span class="evento-tag">${tag}</span>`).join('');
        const activoHTML = esActivo ? '<span class="evento-tag evento-tag-activo">ACTIVO</span>' : '';

        return `
            <div class="evento-card ${esActivo ? 'activo' : ''}" style="--evento-color: ${color};">
                <div class="evento-card-header">
                    <div class="evento-badge">${badge}</div>
                    <div>
                        <div class="evento-card-titulo">${evento.nombre}</div>
                        <div class="evento-card-descripcion">${evento.descripcion}</div>
                    </div>
                </div>
                <div class="evento-card-tags">
                    ${activoHTML}
                    ${tagsHTML}
                </div>
            </div>
        `;
    }).join('');

    contenedor.innerHTML = tarjetasHTML;
}

function formatearBonus(valor) {
    return valor > 0 ? `+${valor}` : `${valor}`;
}

function construirTagsDesdeEfectos(efectos) {
    if (!efectos) return [];
    const tags = [];

    if (efectos.produccionBonus) {
        Object.keys(efectos.produccionBonus).forEach((tipo) => {
            const nombre = variedades[tipo]?.nombre || tipo;
            tags.push(`${nombre}: ${formatearBonus(efectos.produccionBonus[tipo])} sacos`);
        });
    }

    if (efectos.precioMercadoBonus) {
        tags.push(`${formatearBonus(efectos.precioMercadoBonus)}€ por saco vendido`);
    }

    if (efectos.bonusPA) {
        tags.push(`${formatearBonus(efectos.bonusPA)} PA`);
    }

    if (efectos.rendimientoIndustrialBonus) {
        tags.push(`Tostado industrial: ${formatearBonus(efectos.rendimientoIndustrialBonus)} sacos`);
    }

    return tags;
}

// ===================================
// FUNCIONES DE ACTUALIZACIÓN DE UI
// ===================================

// Función para actualizar el DOM (la interfaz HTML)
function actualizarIU() {
    const jugador = obtenerJugadorActual();

    // Actualizar nombre del jugador activo
    const nombreEl = document.getElementById('jugador-nombre');
    if (nombreEl) {
        nombreEl.textContent = `Panel de ${jugador.nombre}`;
    }

    // Color del header segun jugador activo (via clase, no estilo inline)
    const headerEl = document.querySelector('.jugador-header');
    if (headerEl) {
        headerEl.classList.toggle('panel--j1', gameState.jugadorActual === 0);
        headerEl.classList.toggle('panel--j2', gameState.jugadorActual === 1);
    }

    const paisEl = document.getElementById('jugador-pais');
    if (paisEl) {
        if (jugador.paisConfig) {
            const p = jugador.paisConfig;
            const bandera = p.bandera
                ? `<img src="public/${p.bandera}" alt="${p.nombre}" class="jugador-pais-bandera">`
                : '🌍';
            paisEl.innerHTML = `${bandera} <strong>${p.nombre}</strong> <span class="jugador-pais-bonus">${p.bonusTexto}</span>`;
        } else {
            paisEl.textContent = '';
        }
    }

    actualizarTitulosBotonesPlantar(jugador);

    // Badge de turno (compacto; color lo pone .jugador-header.panel--jN via CSS)
    const indicadorTurno = document.getElementById('indicador-turno');
    if (indicadorTurno) {
        const esJugadorInicial = gameState.jugadorActual === gameState.jugadorInicial;
        indicadorTurno.textContent = esJugadorInicial ? 'Tu turno · inicial' : 'Tu turno';
    }

    const rondaEl = document.getElementById('ronda-actual');
    if (rondaEl) rondaEl.textContent = gameState.rondaActual;
    document.getElementById('dinero').textContent = jugador.dinero.toFixed(0);
    document.getElementById('pv').textContent = jugador.puntosVictoria;
    document.getElementById('pa-restantes').textContent = jugador.paRestantes;
    const contratosEl = document.getElementById('contratos');
    if (contratosEl) contratosEl.textContent = jugador.contratosCompletados || 0;
    actualizarTrackReputacion(jugador);
    actualizarGridInfraestructura();

    const btnInvestigar = document.getElementById('btn-investigar');
    if (btnInvestigar) {
        btnInvestigar.disabled = !laboratorioDisponible(jugador) || jugador.paRestantes < 1;
    }
    const btnTaller = document.getElementById('btn-taller');
    if (btnTaller) {
        btnTaller.disabled = !tallerDisponible(jugador) || jugador.paRestantes < 1;
    }

    // Actualizar tablas de inventario de AMBOS jugadores
    jugadores.forEach((j, idx) => {
        const jugadorNum = idx + 1;
        const esActivo = idx === gameState.jugadorActual;

        // Nombre del jugador en el caption de su tabla de inventario
        const captionEl = document.getElementById(`inv-caption-${jugadorNum}`);
        if (captionEl) captionEl.textContent = j.nombre;

        // Resaltado de la tabla del jugador activo (sin pisar sus otras clases)
        const tablaInv = document.querySelector(`.jugador-${jugadorNum}-inv`);
        if (tablaInv) {
            tablaInv.classList.toggle('activo', esActivo);
        }

        // Actualizar grano verde
        const invVerdeA = document.getElementById(`inv-verde-A-${jugadorNum}`);
        if (invVerdeA) invVerdeA.textContent = j.inventario.verde_A ?? 0;

        const invVerdeB = document.getElementById(`inv-verde-B-${jugadorNum}`);
        if (invVerdeB) invVerdeB.textContent = j.inventario.verde_B ?? 0;

        const invVerdeE = document.getElementById(`inv-verde-E-${jugadorNum}`);
        if (invVerdeE) invVerdeE.textContent = j.inventario.verde_E ?? 0;

        const invVerdeM = document.getElementById(`inv-verde-M-${jugadorNum}`);
        if (invVerdeM) invVerdeM.textContent = j.inventario.verde_M ?? 0;

        // Actualizar café procesado
        const invTostadoArtA = document.getElementById(`inv-tostado_artesanal-A-${jugadorNum}`);
        if (invTostadoArtA) invTostadoArtA.textContent = j.inventario.tostado_artesanal_A ?? 0;

        const invTostadoArtB = document.getElementById(`inv-tostado_artesanal-B-${jugadorNum}`);
        if (invTostadoArtB) invTostadoArtB.textContent = j.inventario.tostado_artesanal_B ?? 0;

        const invTostadoArtE = document.getElementById(`inv-tostado_artesanal-E-${jugadorNum}`);
        if (invTostadoArtE) invTostadoArtE.textContent = j.inventario.tostado_artesanal_E ?? 0;

        const invTostadoIndA = document.getElementById(`inv-tostado_industrial-A-${jugadorNum}`);
        if (invTostadoIndA) invTostadoIndA.textContent = j.inventario.tostado_industrial_A ?? 0;

        const invTostadoIndB = document.getElementById(`inv-tostado_industrial-B-${jugadorNum}`);
        if (invTostadoIndB) invTostadoIndB.textContent = j.inventario.tostado_industrial_B ?? 0;

        const invTostadoIndE = document.getElementById(`inv-tostado_industrial-E-${jugadorNum}`);
        if (invTostadoIndE) invTostadoIndE.textContent = j.inventario.tostado_industrial_E ?? 0;

        // Actualizar parcelas de este jugador
        let parcelasHTML = `<h4>🌱 ${j.nombre}:</h4>`;
        if (j.parcelas.length === 0) {
            parcelasHTML += '<p class="parcelas-vacio">No hay cultivos activos</p>';
        } else {
            j.parcelas.forEach((p) => {
                const progreso = '🌱'.repeat(Math.max(1, 4 - p.rondasRestantes));
                const nombreVariedad = variedades[p.tipo].nombre;
                parcelasHTML += `
                    <div class="parcela-item">
                        ${progreso} <strong>${nombreVariedad}</strong> -
                        ${p.rondasRestantes} ronda${p.rondasRestantes !== 1 ? 's' : ''} restante${p.rondasRestantes !== 1 ? 's' : ''} -
                        Cosecha: ${p.produccionSacos} sacos
                    </div>`;
            });
        }
        const parcelasListado = document.getElementById(`parcelas-listado-${jugadorNum}`);
        if (parcelasListado) parcelasListado.innerHTML = parcelasHTML;
    });

    // === Lógica de Bloqueo de Botones ===
    const botonesAccion = document.querySelectorAll('.btn-accion');
    const btnIniciarRonda = document.getElementById('btn-iniciar-ronda');
    const btnPasarTurno = document.getElementById('btn-pasar-turno');
    const paRestantes = jugador.paRestantes;

    // Bloquear/Desbloquear botones de acción
    botonesAccion.forEach(btn => {
        if (paRestantes > 0) {
            btn.removeAttribute('disabled');
            btnIniciarRonda.classList.remove('btn-ronda-pendiente');
        } else {
            btn.setAttribute('disabled', 'disabled');
            btnIniciarRonda.classList.add('btn-ronda-pendiente'); // Pinta de verde
        }
    });
    
    // Habilitar/Deshabilitar botón pasar turno
    if (btnPasarTurno) {
        if (paRestantes > 0) {
            btnPasarTurno.removeAttribute('disabled');
        } else {
            btnPasarTurno.setAttribute('disabled', 'disabled');
        }
    }

    // Botones de venta: habilitados si hay algo vendible (verde o tostado) de esa
    // variedad. El modal deja elegir la categoria concreta. Siguen activos con 0 PA
    // mientras quede la venta gratuita del turno (VENTA_GRATIS_POR_TURNO).
    const ventaGratisPorTurno = window.VENTA_GRATIS_POR_TURNO ?? 1;
    const puedeVender = paRestantes > 0 || (jugador.ventasGratisUsadas || 0) < ventaGratisPorTurno;
    ['A', 'B', 'E', 'M'].forEach((g) => {
        const btn = document.getElementById(`btn-vender-${g}`);
        if (!btn) return;
        if (stockVendibleTotal(jugador, g) > 0 && puedeVender) {
            btn.removeAttribute('disabled');
        } else {
            btn.setAttribute('disabled', 'disabled');
        }
    });

    // Botón de préstamo de emergencia: 0 PA, una vez por partida.
    const btnPrestamo = document.getElementById('btn-pedir-prestamo');
    if (btnPrestamo) {
        if (jugador.prestamoTomado) {
            btnPrestamo.textContent = 'Préstamo ya solicitado';
            btnPrestamo.setAttribute('disabled', 'disabled');
        } else {
            const cfg = window.prestamoConfig || { importe: 3000, devolucion: 3600 };
            btnPrestamo.textContent = `Pedir préstamo (+${cfg.importe}€, −${cfg.devolucion}€ al final)`;
            btnPrestamo.removeAttribute('disabled');
        }
    }

    const btnMezclar = document.getElementById("btn-mezclar");
    if (btnMezclar) {
        btnMezclar.disabled = !blendDisponible(jugador) || paRestantes < 1;
    }

    // Actualizar paneles de tostadoras
    const mapaTostadoras = jugador.activos.tostadoras || {};
    ['A', 'B', 'E'].forEach(grano => {
        const tieneTostadora = !!mapaTostadoras[grano];
        const stockVerde = jugador.inventario[`verde_${grano}`] || 0;
        const btnComprar = document.getElementById(`btn-comprar-tostadora-${grano}`);
        const btnUsar = document.getElementById(`btn-usar-tostadora-${grano}`);
        const estado = document.getElementById(`tostadora-status-${grano}`);

        if (btnComprar) {
            if (tieneTostadora) {
                btnComprar.textContent = `Tostadora ${variedades[grano].nombre} adquirida`;
                btnComprar.setAttribute('disabled', 'disabled');
            } else {
                btnComprar.textContent = `Comprar Tostadora ${variedades[grano].nombre} (1 PA)`;
                // Deshabilitar si no hay PA
                if (paRestantes > 0) {
                    btnComprar.removeAttribute('disabled');
                } else {
                    btnComprar.setAttribute('disabled', 'disabled');
                }
            }
        }

        if (btnUsar) {
            if (tieneTostadora && paRestantes > 0 && stockVerde > 0) {
                btnUsar.removeAttribute('disabled');
            } else {
                btnUsar.setAttribute('disabled', 'disabled');
            }
        }

        if (estado) {
            if (tieneTostadora) {
                const imgTostadora = { A: 'robusta', B: 'arabica', E: 'geisha' }[grano];
                estado.innerHTML = `<img src="public/tostadora_${imgTostadora}.jpg" alt="Tostadora ${variedades[grano].nombre}" width="256" height="140" style="vertical-align: middle;"> ${stockVerde} sacos verdes`;
            } else {
                estado.textContent = 'Sin máquina';
            }
            estado.classList.toggle('tostadora-disponible', tieneTostadora);
        }
    });

    // Actualizar información de almacenamiento
    const sacosVerdeTotal = (jugador.inventario['verde_A'] || 0) +
                             (jugador.inventario['verde_B'] || 0) +
                             (jugador.inventario['verde_E'] || 0);
    const capacidadTotal = jugador.almacenamiento.capacidadTotal;
    const silosActuales = jugador.activos.silos || 0;
    const capacidadPorSiloEfectiva = window.rules.getCapacidadPorSilo(jugador, almacenamientoConfig.capacidadPorSilo);
    const limiteSilosEfectivo = window.rules.getLimiteSilos(jugador, almacenamientoConfig.limiteSilos);
    const capacidadSilos = silosActuales * capacidadPorSiloEfectiva;

    const capacidadActualEl = document.getElementById('capacidad-actual');
    const capacidadTotalEl = document.getElementById('capacidad-total');
    const silosActualesEl = document.getElementById('silos-actuales');
    const capacidadSilosEl = document.getElementById('capacidad-silos');

    if (capacidadActualEl) capacidadActualEl.textContent = sacosVerdeTotal;
    if (capacidadTotalEl) capacidadTotalEl.textContent = capacidadTotal;
    if (silosActualesEl) silosActualesEl.textContent = silosActuales;
    if (capacidadSilosEl) capacidadSilosEl.textContent = capacidadSilos;

    // Actualizar botón de comprar silo
    const btnComprarSilo = document.getElementById('btn-comprar-silo');
    if (btnComprarSilo) {
        if (silosActuales >= limiteSilosEfectivo) {
            btnComprarSilo.textContent = `Máximo de silos alcanzado (${limiteSilosEfectivo})`;
            btnComprarSilo.setAttribute('disabled', 'disabled');
        } else if (paRestantes > 0) {
            btnComprarSilo.textContent = `Construir Silo (${almacenamientoConfig.costeSilo}€, 1 PA)`;
            btnComprarSilo.removeAttribute('disabled');
        } else {
            btnComprarSilo.setAttribute('disabled', 'disabled');
        }
    }

    // Actualizar resumen de todos los jugadores
    actualizarResumenJugadores();
    actualizarPanelMercado();
    actualizarEventoUI();

    // Bloquear acciones si la partida termino
    if (gameState.partidaFinalizada) {
        botonesAccion.forEach(btn => btn.setAttribute('disabled', 'disabled'));
        if (btnIniciarRonda) {
            btnIniciarRonda.textContent = 'Partida finalizada';
            btnIniciarRonda.setAttribute('disabled', 'disabled');
        }
        if (btnPasarTurno) {
            btnPasarTurno.setAttribute('disabled', 'disabled');
        }
    }
}

// Resumen compacto de ambos jugadores en el cockpit (tarjetas con clases, sin estilos inline)
function actualizarResumenJugadores() {
    const resumenEl = document.getElementById('resumen-jugadores');
    if (!resumenEl) return;

    resumenEl.innerHTML = jugadores.map((j, index) => {
        const esActual = index === gameState.jugadorActual;
        const esInicial = index === gameState.jugadorInicial;

        const bandera = j.paisConfig?.bandera
            ? `<img src="public/${j.paisConfig.bandera}" alt="" class="resumen-bandera">`
            : '🌍';
        const pais = j.paisConfig
            ? `<span class="resumen-pais">${bandera} ${j.paisConfig.nombre} — ${j.paisConfig.bonusTexto}</span>`
            : '';

        return `
            <div class="resumen-card j${index + 1} ${esActual ? 'activo' : ''}">
                <div class="resumen-top">
                    <strong>${j.nombre}${esInicial ? ' <span class="resumen-inicial">inicial</span>' : ''}</strong>
                    <span class="resumen-pa">${j.paRestantes} PA</span>
                </div>
                <div class="resumen-stats"><strong>💰 ${j.dinero.toFixed(0)}€</strong> · 📄 ${j.contratosCompletados || 0} · ⭐ ${j.puntosVictoria}</div>
                ${pais}
            </div>`;
    }).join('');
}

// ===================================
// A. FLUJO PRINCIPAL DEL JUEGO
// ===================================

function iniciarJuego() {
    console.log("Juego iniciado. Estado inicial:", jugadores[0]);
    actualizarIU();
    // Mostrar etiqueta inicial del botón
    const btnIniciar = document.getElementById('btn-iniciar-ronda');
    if (btnIniciar) btnIniciar.textContent = 'Empezar partida';
}

// ===================================
// PASAR TURNO (pierde 1 PA)
// ===================================

async function pasarTurno() {
    console.log("pasarTurno llamado");
    if (gameState.partidaFinalizada) {
        await mostrarAlerta('La partida ya ha terminado.', 'info');
        return;
    }
    const jugador = obtenerJugadorActual();

    if (jugador.paRestantes < 1) {
        await mostrarAlerta("No tienes PA suficientes para pasar turno.", 'advertencia');
        return;
    }

    // Avanzar cultivos (los contratos solo cambian al final de la ronda)
    avanzarCultivos(jugador, gameState.jugadorActual);

    addLog(`${jugador.nombre} pasa turno.`, 'accion');

    // Gastar PA y cambiar de turno automáticamente
    gastarPAyCambiarTurno(jugador, 1);
}

window.pasarTurno = pasarTurno;

// Seleccion de pais via modal de banderas (uno de los dos botones del panel de inicio
// abre el modal; al clicar una bandera se guarda la clave aqui). 'ALEATORIO' = aun sin
// elegir, se sortea en asignarPaisesJugadores. Indexado por numero de jugador (1, 2).
const seleccionPaisJugador = { 1: 'ALEATORIO', 2: 'ALEATORIO' };
let modalPaisJugadorActual = null;

function abrirModalPais(numeroJugador) {
    if (!window.paisesConfig) return;
    modalPaisJugadorActual = numeroJugador;

    const titulo = document.getElementById('modalPaisTitulo');
    if (titulo) titulo.textContent = `Elige tablero de país — Jugador ${numeroJugador}`;

    const grid = document.getElementById('modalPaisGrid');
    if (grid) {
        const elegidaOtro = seleccionPaisJugador[numeroJugador === 1 ? 2 : 1];
        grid.innerHTML = Object.keys(paisesConfig).map((clave) => {
            const pais = paisesConfig[clave];
            const tomada = clave === elegidaOtro;
            const seleccionada = clave === seleccionPaisJugador[numeroJugador];
            return `
                <button type="button"
                    class="modal-pais-carta${seleccionada ? ' seleccionada' : ''}${tomada ? ' tomada' : ''}"
                    data-pais="${clave}"
                    onmouseenter="mostrarDetallePais('${clave}')"
                    ${tomada ? 'disabled' : `onclick="elegirPais('${clave}')"`}>
                    <img src="public/${pais.bandera}" alt="${pais.nombre}" class="modal-pais-bandera">
                    <span class="modal-pais-nombre">${pais.nombre}</span>
                </button>`;
        }).join('');
    }

    mostrarDetallePais(null);

    const overlay = document.getElementById('modalPais');
    if (overlay) overlay.style.display = 'flex';
}

// Rellena el panel de detalle fijo del modal (bajo la cuadricula) con el bonus y el
// lore del pais sobre el que esta el raton. Panel fijo en vez de tooltip flotante:
// nunca se recorta contra el borde del modal ni tapa otras banderas.
function mostrarDetallePais(clave) {
    const panel = document.getElementById('modalPaisDetalle');
    if (!panel) return;

    const pais = clave ? paisesConfig[clave] : null;
    if (!pais) {
        panel.innerHTML = '<span class="modal-pais-detalle-placeholder">Pasa el ratón por una bandera para ver su ventaja y su historia.</span>';
        return;
    }

    const elegidaOtro = seleccionPaisJugador[modalPaisJugadorActual === 1 ? 2 : 1];
    const tomada = clave === elegidaOtro;
    panel.innerHTML = `
        <strong>${pais.nombre}</strong>
        <span class="modal-pais-detalle-bonus">${pais.bonusTexto}</span>
        <span class="modal-pais-detalle-lore">${pais.lore}</span>
        ${tomada ? '<span class="modal-pais-detalle-tomada">Ya elegido por el otro jugador</span>' : ''}`;
}

function cerrarModalPais() {
    const overlay = document.getElementById('modalPais');
    if (overlay) overlay.style.display = 'none';
    modalPaisJugadorActual = null;
}

function elegirPais(clave) {
    if (modalPaisJugadorActual == null) return;
    const numeroJugador = modalPaisJugadorActual;
    seleccionPaisJugador[numeroJugador] = clave;

    const bandera = document.getElementById(`btn-pais-bandera-${numeroJugador}`);
    const nombre = document.getElementById(`btn-pais-nombre-${numeroJugador}`);
    if (clave === 'ALEATORIO' || !paisesConfig[clave]) {
        if (bandera) bandera.textContent = '🎲';
        if (nombre) nombre.textContent = 'Aleatorio';
    } else {
        const pais = paisesConfig[clave];
        if (bandera) bandera.innerHTML = `<img src="public/${pais.bandera}" alt="${pais.nombre}">`;
        if (nombre) nombre.textContent = pais.nombre;
    }

    cerrarModalPais();
}

window.abrirModalPais = abrirModalPais;
window.cerrarModalPais = cerrarModalPais;
window.elegirPais = elegirPais;
window.mostrarDetallePais = mostrarDetallePais;
window.barajarMazoEventos = barajarMazoEventos;
window.seleccionarEventoRonda = seleccionarEventoRonda;

// Toma la eleccion de pais de cada jugador (o sortea uno de los no elegidos si esta
// en "Aleatorio") y asigna jugador.paisConfig una unica vez, antes de la primera
// ronda. Aplica tambien los efectos de inicializacion unica del pais (ej. Vietnam:
// tostadora industrial ya construida) en el momento de la asignacion, no como una
// regla recurrente.
function asignarPaisesJugadores() {
    if (!window.paisesConfig) return;
    const claves = Object.keys(paisesConfig);
    const elegidas = [];

    jugadores.forEach((jugador, indice) => {
        let clave = seleccionPaisJugador[indice + 1] || 'ALEATORIO';

        if (clave === 'ALEATORIO' || !paisesConfig[clave]) {
            const disponibles = claves.filter((c) => !elegidas.includes(c));
            const pool = disponibles.length > 0 ? disponibles : claves;
            clave = pool[Math.floor(Math.random() * pool.length)];
        }

        elegidas.push(clave);
        jugador.paisConfig = paisesConfig[clave];

        if (jugador.paisConfig.tostadoraGratisInicial) {
            const tipoGranoGratis = jugador.paisConfig.tostadoraGratisInicial;
            jugador.activos.tostadoras[tipoGranoGratis] = true;
            addLog(`🎁 ${jugador.paisConfig.nombre}: tostadora de ${variedades[tipoGranoGratis].nombre} ya construida gratis`, 'info', null, indice);
        }

        addLog(`🌍 ${jugador.nombre} juega como ${jugador.paisConfig.nombre}`, 'info', null, indice);
    });

    const seleccion = document.getElementById('seleccion-paises');
    if (seleccion) seleccion.style.display = 'none';
}

async function iniciarRonda() {
    console.log('🎮 iniciarRonda() LLAMADA');
    if (gameState.partidaFinalizada) {
        await mostrarAlerta('La partida ya ha terminado.', 'info', 'Partida finalizada');
        return;
    }
    console.log('📊 Estado antes:', {
        partidaIniciada: gameState.partidaIniciada,
        ronda: gameState.rondaActual,
        pa_jugador1: jugadores[0].paRestantes,
        pa_jugador2: jugadores[1].paRestantes
    });

    const btnIniciar = document.getElementById('btn-iniciar-ronda');
    const textoNuevaRonda = 'Nueva ronda';

    if (!gameState.partidaIniciada) {
        console.log('✅ Primera ronda - inicializando juego');
        asignarPaisesJugadores();
        gameState.partidaIniciada = true;
        gameState.partidaFinalizada = false;
        gameState.rondaActual = 1;
        gameState.jugadorActual = 0;
        gameState.jugadorInicial = 0;

        // Semilla de partida: en online la fija el host y viaja al cliente en el
        // state-sync; en local siempre la fijamos aqui. Con ella se baraja el mazo
        // de eventos una unica vez, para que cada partida tenga su propia secuencia.
        const esClienteOnline = window.gameNetwork && window.gameNetwork.isHost === false;
        if (!esClienteOnline || gameState.semillaPartida == null) {
            gameState.semillaPartida = Math.floor(Math.random() * 233280);
        }
        barajarMazoEventos(gameState.semillaPartida);

        seleccionarEventoRonda();
        recalcularPreciosMercado();

        const bonusPA = obtenerBonusPARonda();
        // Dar PA a todos los jugadores
        jugadores.forEach(j => j.paRestantes = 3 + bonusPA);
        console.log('✅ PA asignados:', jugadores.map(j => `${j.nombre}: ${j.paRestantes}`));

        if (btnIniciar) btnIniciar.textContent = textoNuevaRonda;
        addLog(`--- RONDA ${gameState.rondaActual} INICIADA ---`, 'ronda', null, null);
        addLog(`Todos los jugadores reciben 3 PA.`, 'info', null, null);
        addLog(`Comienza ${jugadores[gameState.jugadorInicial].nombre}`, 'info', null, gameState.jugadorInicial);

        console.log('📋 Llamando a asegurarContratosCompletos()...');
        console.log('🔍 Verificando window.asegurarContratosCompletos:', typeof window.asegurarContratosCompletos);
        console.log('🔍 window.generarContratos:', typeof window.generarContratos);
        console.log('🔍 window.avanzarContratos:', typeof window.avanzarContratos);

        if (typeof window.asegurarContratosCompletos === 'function') {
            await window.asegurarContratosCompletos();
            console.log('✅ asegurarContratosCompletos() completado');
        } else {
            console.error('❌ ERROR: window.asegurarContratosCompletos no está definida');
            console.error('❌ Intentando llamar directamente a generarContratos()...');
            if (typeof window.generarContratos === 'function') {
                window.generarContratos();
                if (typeof window.actualizarUIContratos === 'function') {
                    window.actualizarUIContratos();
                }
            }
        }

        console.log('🖼️ Llamando a actualizarIU()...');
        actualizarIU();
        console.log('✅ actualizarIU() completado');

        console.log('📊 Estado después:', {
            partidaIniciada: gameState.partidaIniciada,
            ronda: gameState.rondaActual,
            pa_jugador1: jugadores[0].paRestantes,
            pa_jugador2: jugadores[1].paRestantes
        });
        return;
    }

    if (btnIniciar) btnIniciar.textContent = textoNuevaRonda;

    // Verificar que todos los jugadores hayan terminado
    const jugadoresConPA = jugadores.filter(j => j.paRestantes > 0);
    if (jugadoresConPA.length > 0) {
        const nombres = jugadoresConPA.map(j => `${j.nombre} (${j.paRestantes} PA)`).join(', ');
        const confirmar = await mostrarConfirmacion(`Aún quedan jugadores con PA: ${nombres}. ¿Seguro que quieres pasar a la siguiente ronda?`);
        if (!confirmar) return;
    }

    if (verificarFinDePartida()) {
        return;
    }

    // Las cosechas que maduran justo ahora crecieron durante la ronda que ACABA de
    // terminar, asi que deben resolverse con el evento que estuvo activo esa ronda
    // (p.ej. Plagas: -2 sacos de Robusta) -- no con el evento nuevo que se sortea a
    // continuacion. Bug corregido: antes seleccionarEventoRonda() se llamaba primero,
    // asi que obtenerBonusProduccion() ya leia el evento siguiente al cosechar.
    jugadores.forEach((jugador, indice) => avanzarCultivos(jugador, indice));

    gameState.rondaActual++;

    // Alternar jugador inicial
    gameState.jugadorInicial = (gameState.jugadorInicial + 1) % jugadores.length;
    gameState.jugadorActual = gameState.jugadorInicial;

    seleccionarEventoRonda();
    recalcularPreciosMercado();

    const bonusPA = obtenerBonusPARonda();

    // Dar PA a todos los jugadores y aplicar mantenimiento
    jugadores.forEach((jugador, indice) => {
        jugador.paRestantes = 3 + bonusPA;
        jugador.ventasGratisUsadas = 0;   // reset de la venta gratuita del turno
        pagarMantenimiento(jugador, indice);
        cobrarRentaCafeteria(jugador, indice);
    });

    addLog(`--- RONDA ${gameState.rondaActual} INICIADA ---`, 'ronda', null, null);
    addLog(`Todos los jugadores reciben 3 PA.`, 'info', null, null);
    addLog(`Comienza ${jugadores[gameState.jugadorInicial].nombre}`, 'info', null, gameState.jugadorInicial);
    actualizarIU();

    await avanzarContratos();
}

// Renta pasiva de la Cafetería Propia (oxigeno economico): +rentaPorRonda€ automaticos
// al iniciar cada ronda >=2 si el jugador tiene la loseta. No en la ronda 1 (coherente
// con que la tarifa de almacen tampoco se cobra la ronda 1). La mejora cafeteria_plus
// del Taller NO dobla la renta (solo el bono por saco vendido).
function cobrarRentaCafeteria(jugador, jugadorIndice) {
    if (!tieneLoseta(jugador, 'CAFETERIA')) return;
    const renta = infraestructuraConfig.tipos.CAFETERIA.rentaPorRonda || 0;
    if (renta <= 0) return;
    jugador.dinero += renta;
    addLog(`🏪 Renta de la Cafetería Propia +${renta}€`, 'ganancia', null, jugadorIndice);
}

// ===================================
// B. LÓGICA DE MANTENIMIENTO
// ===================================

function avanzarCultivos(jugador, jugadorIndice) {
    const nuevasParcelas = [];
    jugador.parcelas.forEach(parcela => {
        if (parcela.rondasRestantes > 0) {
            parcela.rondasRestantes--;
            if (parcela.rondasRestantes === 0) {
                if (parcela.esProcesamiento) {
                    const partes = parcela.tipo.split('_');
                    const inventarioKey = partes.slice(0, -1).join('_').toLowerCase() + '_' + partes[partes.length - 1];
                    if (!jugador.inventario[inventarioKey]) {
                        jugador.inventario[inventarioKey] = 0;
                    }
                    jugador.inventario[inventarioKey] += parcela.produccionSacos;
                    const tipoProceso = partes.slice(0, -1).join('_').toLowerCase();
                    const tipoGrano = partes[partes.length - 1];
                    const nombreVariedad = variedades[tipoGrano].nombre;
                    const nombreProceso = tipoProceso === 'tostado_artesanal' ? 'Café Premium' : 'Café Comercial';
                    addLog(`Procesamiento completado: +${parcela.produccionSacos} sacos de ${nombreVariedad} ${nombreProceso}`, 'ganancia', null, jugadorIndice);
                } else {
                    const bonus = obtenerBonusProduccion(jugador, parcela.tipo);
                    const produccionFinal = Math.max(1, parcela.produccionSacos + bonus);
                    jugador.inventario[`verde_${parcela.tipo}`] += produccionFinal;
                    const nombreVariedad = variedades[parcela.tipo].nombre;
                    const detalleBonus = bonus !== 0 ? ` (${bonus > 0 ? '+' : ''}${bonus} por evento)` : '';
                    addLog(`Cosecha lista: ${nombreVariedad} +${produccionFinal} sacos${detalleBonus}.`, 'cosecha', null, jugadorIndice);
                    console.log(`COSECHA LISTA! ${nombreVariedad}: +${produccionFinal} sacos${detalleBonus}.`);
                }
            } else {
                nuevasParcelas.push(parcela);
            }
        }
    });
    jugador.parcelas = nuevasParcelas;
}

function pagarMantenimiento(jugador, jugadorIndice) {
    // Calcular total de sacos en inventario (solo grano verde)
    let sacosTotal = 0;
    const inventarioPorTipo = {};

    for (const tipo in jugador.inventario) {
        if (tipo.startsWith('verde_')) {
            const tipoGrano = tipo.split('_')[1];
            const cantidad = jugador.inventario[tipo];
            if (cantidad > 0) {
                sacosTotal += cantidad;
                inventarioPorTipo[tipoGrano] = cantidad;
            }
        }
    }

    // Calcular capacidad total
    const capacidadTotal = jugador.almacenamiento.capacidadTotal;
    const exceso = Math.max(0, sacosTotal - capacidadTotal);

    // Si no hay exceso, no hay coste
    if (exceso === 0) {
        if (sacosTotal > 0) {
            addLog(`📦 Almacén: ${sacosTotal}/${capacidadTotal} sacos - Sin coste de exceso`, 'info', null, jugadorIndice);
        }
        return;
    }

    // Exceso de 1-10 sacos: Pagar tarifa de Don Miguel
    if (exceso <= almacenamientoConfig.excesoMaximoGratis) {
        let costeTotal = 0;
        const desglose = [];

        // Calcular el coste por los sacos en exceso (distribuido proporcionalmente)
        const variedadesJugador = window.rules.getVariedadesJugador(jugador, variedades);
        for (const tipoGrano in inventarioPorTipo) {
            const cantidad = inventarioPorTipo[tipoGrano];
            const proporcion = cantidad / sacosTotal;
            const sacosExcesoTipo = Math.ceil(exceso * proporcion);
            const costePorSaco = variedadesJugador[tipoGrano].costeAlmacenamiento;
            const costeGrano = sacosExcesoTipo * costePorSaco;
            costeTotal += costeGrano;
            desglose.push(`${sacosExcesoTipo} ${variedades[tipoGrano].nombre} (${costeGrano}€)`);
        }

        jugador.dinero -= costeTotal;
        addLog(
            `⚠️ Don Miguel cobra ${costeTotal}€ por ${exceso} sacos de exceso [${desglose.join(', ')}]`,
            'gasto', null, jugadorIndice
        );
        return;
    }

    // Exceso de +10 sacos: Venta forzada al 50%
    addLog(`❌ ¡ALMACÉN LLENO! Don Miguel se ve obligado a vender tu excedente`, 'alerta', null, jugadorIndice);

    const sacosVendidos = {};
    let dineroRecibido = 0;

    for (const tipoGrano in inventarioPorTipo) {
        const cantidad = inventarioPorTipo[tipoGrano];
        const proporcion = cantidad / sacosTotal;
        const sacosVenderTipo = Math.ceil(exceso * proporcion);

        if (sacosVenderTipo > 0 && jugador.inventario[`verde_${tipoGrano}`] >= sacosVenderTipo) {
            jugador.inventario[`verde_${tipoGrano}`] -= sacosVenderTipo;
            const precioNormal = obtenerPrecioMercado(tipoGrano);
            const precioForzado = Math.floor(precioNormal * 0.5);
            const ganancia = sacosVenderTipo * precioForzado;
            dineroRecibido += ganancia;
            sacosVendidos[tipoGrano] = { cantidad: sacosVenderTipo, ganancia };
        }
    }

    jugador.dinero += dineroRecibido;

    const detalleVenta = Object.keys(sacosVendidos).map(tipo =>
        `${sacosVendidos[tipo].cantidad} ${variedades[tipo].nombre} (${sacosVendidos[tipo].ganancia}€)`
    ).join(', ');

    addLog(
        `💸 Venta forzada (50%): ${detalleVenta} - Total: +${dineroRecibido}€`,
        'gasto', null, jugadorIndice
    );
}

// Coste y rondas de plantar ya no van fijos: el pais del jugador puede sobrescribir
// costePlantacion/tiempoCrecimiento por variedad (rules.getVariedadesJugador), asi que
// se recalculan aqui en cada actualizarIU para el jugador activo. Se pintan en dos
// sitios: el title (accesibilidad/tooltip) y el panel inferior de la imagen, que las
// public/plantar.*.variable.png dejan en blanco a proposito para este overlay
// (id="btn-plantar-datos-{tipo}", ver index.html y el CSS .btn-plantar-datos).
function actualizarTitulosBotonesPlantar(jugador) {
    const variedadesJugador = window.rules.getVariedadesJugador(jugador, variedades);
    ['A', 'B', 'E'].forEach((tipo) => {
        const boton = document.querySelector(`.btn-plantar[onclick="plantar('${tipo}')"]`);
        const datosEl = document.getElementById(`btn-plantar-datos-${tipo}`);
        const v = variedadesJugador[tipo];
        if (!v || v.costePlantacion == null) return;
        const rondas = v.tiempoCrecimiento === 1 ? '1 Ronda' : `${v.tiempoCrecimiento} Rondas`;
        if (boton) boton.title = `Plantar ${v.nombre} (${rondas}, ${v.costePlantacion}€)`;
        if (datosEl) {
            datosEl.innerHTML = `<span class="btn-plantar-coste">${v.costePlantacion}€</span><span class="btn-plantar-rondas">${rondas}</span>`;
        }
    });
}

async function plantar(tipoGrano) {
    const jugador = obtenerJugadorActual();
    const variedad = window.rules.getVariedadesJugador(jugador, variedades)[tipoGrano];
    
    if (jugador.paRestantes < 1) {
        await mostrarAlerta("¡No tienes Puntos de Acción (PA) suficientes!", 'advertencia');
        return;
    }
    if (jugador.dinero < variedad.costePlantacion) {
        await mostrarAlerta("¡No tienes dinero suficiente para plantar esta variedad!", 'error');
        return;
    }

    jugador.dinero -= variedad.costePlantacion;

    const nuevaParcela = {
        tipo: tipoGrano,
        rondasRestantes: variedad.tiempoCrecimiento,
        produccionSacos: variedad.produccionSacos
    };
    jugador.parcelas.push(nuevaParcela);

    console.log(`Plantado ${variedad.nombre}. Coste: ${variedad.costePlantacion} €. `);
    addLog(`Plantado ${variedad.nombre}. Coste: ${variedad.costePlantacion} €.`, 'gasto');

    actualizarIU();
    gastarPAyCambiarTurno(jugador, 1);
}

async function venderMercadoLocal(tipoGrano) {
    const jugador = obtenerJugadorActual();
    const inventarioKey = `verde_${tipoGrano}`;
    const precioUnitario = obtenerPrecioMercado(tipoGrano);
    const cantidadVender = jugador.inventario[inventarioKey];

    if (jugador.paRestantes < 1) {
        await mostrarAlerta("¡No tienes Puntos de Acción (PA) suficientes para vender!", 'advertencia');
        return;
    }
    if (cantidadVender === 0) {
        await mostrarAlerta("No tienes sacos de este tipo para vender.", 'info');
        return;
    }
    
    const ganancia = cantidadVender * precioUnitario;
    jugador.dinero += ganancia;
    jugador.inventario[inventarioKey] = 0;

    const nombreVariedad = variedades[tipoGrano].nombre;
    console.log(`Vendido ${cantidadVender} sacos de ${nombreVariedad}. Ganancia: ${ganancia} €. `);
    addLog(`Vendido ${cantidadVender} sacos de ${nombreVariedad}. Ganancia: ${ganancia} €.`, 'ganancia');

    actualizarIU();
    gastarPAyCambiarTurno(jugador, 1);
}

// jugadorIndice identifica de quien es la accion, para pintar la linea del log con el
// color de ese jugador (mismo --j1/--j2 rojo/azul que el resto de la UI) y añadir
// "(Nombre)" al final del mensaje. Se puede pasar explicito (0 o 1) cuando quien llama
// ya conoce al jugador (p.ej. avanzarCultivos itera ambos jugadores dentro de
// iniciarRonda, donde gameState.jugadorActual NO es fiable). Si se omite, se infiere de
// gameState.jugadorActual -- valido en la inmensa mayoria de acciones, que se ejecutan
// sobre el jugador activo. null explicito = mensaje de sistema, sin dueño (eventos,
// inicio de ronda, fin de partida): sin color ni "(Nombre)".
// Implementacion real y unica de addLog: ui-enhancements.js (cargado DESPUES de este
// archivo en index.html) sobrescribe window.addLog con su propia version -- esta de
// aqui es solo un fallback por si ese script no ha corrido todavia. Mantener ambas
// firmas identicas (mensaje, tipo, iconoPersonalizado, jugadorIndice).
function addLog(mensaje, tipo = 'accion', iconoPersonalizado = null, jugadorIndice = undefined) {
    const logContainer = document.getElementById('game-log');
    if (!logContainer) return;

    const item = document.createElement('p');
    item.classList.add('log-item');
    item.innerHTML = `<span class="log-icon">${iconoPersonalizado || ''}</span><span>[R${gameState.rondaActual}] ${mensaje}</span>`;
    logContainer.prepend(item);
}

// window.tipoVentaActual / window.categoriaVentaActual (no variables locales):
// executeActionLocally() en network-integration.js las setea directamente sobre
// window antes de invocar ejecutarVenta(), incluso cuando el bot vende sin haber
// abierto el modal. categoria ∈ 'verde' | 'tostado_artesanal' | 'tostado_industrial'.
window.tipoVentaActual = null;
window.categoriaVentaActual = 'verde';

const CATEGORIAS_VENTA = ['verde', 'tostado_artesanal', 'tostado_industrial'];

// Precio de venta al mercado por saco segun categoria: verde al precio de mercado,
// tostado a precio_verde * MULT_VENTA_TOSTADO (via rules.getPrecioVentaMercado).
function precioVentaMercado(tipoGrano, categoria) {
    const precioVerde = obtenerPrecioMercado(tipoGrano);
    return window.rules?.getPrecioVentaMercado
        ? window.rules.getPrecioVentaMercado(categoria, precioVerde, window.MULT_VENTA_TOSTADO)
        : (categoria === 'verde' ? precioVerde : Math.round(precioVerde * (window.MULT_VENTA_TOSTADO || 1.3)));
}

// Suma de todo lo vendible de una variedad (verde + ambos tostados; para el Blend
// solo verde). Se usa para habilitar los botones de venta.
function stockVendibleTotal(jugador, tipoGrano) {
    if (tipoGrano === 'M') return jugador.inventario.verde_M || 0;
    return CATEGORIAS_VENTA.reduce((t, cat) => t + (jugador.inventario[`${cat}_${tipoGrano}`] || 0), 0);
}

async function abrirModalVenta(tipoGrano, categoria = 'verde') {
    const jugador = obtenerJugadorActual();

    if (stockVendibleTotal(jugador, tipoGrano) <= 0) {
        await mostrarAlerta("No tienes café de esta variedad para vender.", 'info');
        return;
    }

    window.tipoVentaActual = tipoGrano;
    window.categoriaVentaActual = categoria;

    // Poblar el selector de categoria con las que tienen stock (verde siempre; el
    // Blend solo verde).
    const selCat = document.getElementById('categoriaVenta');
    const cats = tipoGrano === 'M' ? ['verde'] : CATEGORIAS_VENTA;
    selCat.innerHTML = cats
        .filter((cat) => (jugador.inventario[`${cat}_${tipoGrano}`] || 0) > 0)
        .map((cat) => `<option value="${cat}">${obtenerNombreTipoCafe(cat, tipoGrano)}</option>`)
        .join('');
    // si la categoria pedida no tiene stock, cae en la primera disponible
    if (![...selCat.options].some((o) => o.value === categoria)) {
        window.categoriaVentaActual = selCat.value;
    } else {
        selCat.value = categoria;
    }

    selCat.onchange = () => { window.categoriaVentaActual = selCat.value; refrescarModalVenta(); };

    document.getElementById('modalVenta').classList.add('mostrar');
    refrescarModalVenta();
}

function refrescarModalVenta() {
    const jugador = obtenerJugadorActual();
    const tipoGrano = window.tipoVentaActual;
    const categoria = window.categoriaVentaActual || 'verde';
    const stock = jugador.inventario[`${categoria}_${tipoGrano}`] || 0;
    const precioUnitario = precioVentaMercado(tipoGrano, categoria);

    document.getElementById('modal-tipo-grano').textContent = obtenerNombreTipoCafe(categoria, tipoGrano);
    document.getElementById('modal-stock').textContent = stock;

    const notaPA = document.getElementById('modal-venta-coste-pa');
    if (notaPA) {
        const ventaGratisPorTurno = window.VENTA_GRATIS_POR_TURNO ?? 1;
        notaPA.textContent = (jugador.ventasGratisUsadas || 0) < ventaGratisPorTurno
            ? '1ª venta del turno: sin coste de PA'
            : 'Coste: 1 PA (ya usaste tu venta gratis del turno)';
    }

    const select = document.getElementById('cantidadVenta');
    const previo = parseInt(select.value, 10) || 1;
    select.innerHTML = '';
    for (let i = 1; i <= stock; i++) {
        const opt = document.createElement('option');
        opt.value = i;
        opt.textContent = i;
        select.appendChild(opt);
    }
    select.value = Math.min(previo, stock) || 1;

    const actualizarGanancia = () => {
        const cantidad = parseInt(select.value, 10) || 0;
        document.getElementById('modal-ganancia-estimada').textContent = (cantidad * precioUnitario) + ' €';
    };
    select.onchange = actualizarGanancia;
    actualizarGanancia();
}

window.refrescarModalVenta = refrescarModalVenta;
window.stockVendibleTotal = stockVendibleTotal;

function cerrarModalVenta() {
    document.getElementById('modalVenta').classList.remove('mostrar');
}

async function ejecutarVenta() {
    const jugador = obtenerJugadorActual();
    const select = document.getElementById('cantidadVenta');
    const cantidad = parseInt(select.value);
    const tipoGrano = window.tipoVentaActual;
    const categoria = window.categoriaVentaActual || 'verde';
    const inventarioKey = `${categoria}_${tipoGrano}`;
    const precioUnitario = precioVentaMercado(tipoGrano, categoria);

    // Venta gratuita (oxigeno economico): la 1a VENDER de cada turno no cuesta PA.
    const ventaGratisPorTurno = window.VENTA_GRATIS_POR_TURNO ?? 1;
    const esGratis = (jugador.ventasGratisUsadas || 0) < ventaGratisPorTurno;

    if (!esGratis && jugador.paRestantes < 1) {
        await mostrarAlerta("¡No tienes PA suficientes para vender!", 'advertencia');
        return;
    }

    if (cantidad <= 0 || cantidad > (jugador.inventario[inventarioKey] || 0)) {
        await mostrarAlerta("Cantidad no válida.", 'error');
        return;
    }

    // Los bonos de Cafetería Propia y de país aplican SOLO a la venta de café verde
    // (bonoVentaVerdePorSaco / override de precioVentaEmergencia son conceptos del verde).
    let bonoCafeteria = 0;
    let bonoPais = 0;
    let tarifaCafeteriaRival = 0;
    let idxRivalCafeteria = -1;
    if (categoria === 'verde') {
        if (tieneLoseta(jugador, 'CAFETERIA')) {
            bonoCafeteria = (window.rules.getInfraTipoConfig(jugador, 'CAFETERIA', infraestructuraConfig.tipos.CAFETERIA).bonoVentaVerdePorSaco || 0) * cantidad;
        } else {
            // Alquiler forzoso de la Cafeteria del rival: cobras el bono base por saco
            // pero le pagas una tarifa fija por usar su cafeteria (no puede negarse).
            idxRivalCafeteria = window.rules.getRivalConInstalacion(jugadores, gameState.jugadorActual, 'cafeteria');
            if (idxRivalCafeteria !== -1) {
                bonoCafeteria = (infraestructuraConfig.tipos.CAFETERIA.bonoVentaVerdePorSaco || 0) * cantidad;
                tarifaCafeteriaRival = window.alquilerConfig?.cafeteria || 0;
            }
        }
        const variedadJugador = window.rules.getVariedadesJugador(jugador, variedades)[tipoGrano];
        bonoPais = Math.max(0, (variedadJugador?.precioVentaEmergencia || 0) - variedades[tipoGrano].precioVentaEmergencia) * cantidad;
    }

    const ganancia = (cantidad * precioUnitario) + bonoCafeteria + bonoPais - tarifaCafeteriaRival;
    jugador.inventario[inventarioKey] -= cantidad;
    jugador.dinero += ganancia;
    if (idxRivalCafeteria !== -1 && tarifaCafeteriaRival > 0) {
        jugadores[idxRivalCafeteria].dinero += tarifaCafeteriaRival;
    }

    const nombreCafe = obtenerNombreTipoCafe(categoria, tipoGrano);
    const detalleBonos = [
        bonoCafeteria > 0 && idxRivalCafeteria === -1 ? `+${bonoCafeteria}€ de Cafetería Propia` : null,
        idxRivalCafeteria !== -1 ? `+${bonoCafeteria}€ vía Cafetería de ${jugadores[idxRivalCafeteria].nombre}, −${tarifaCafeteriaRival}€ de alquiler` : null,
        bonoPais > 0 ? `+${bonoPais}€ de ${jugador.paisConfig?.nombre || 'bono de país'}` : null
    ].filter(Boolean).join(', ');
    addLog(`Vendido ${cantidad} sacos de ${nombreCafe} al mercado. Ganancia: ${ganancia} €.${detalleBonos ? ` (incluye ${detalleBonos})` : ''}`, 'ganancia');
    if (idxRivalCafeteria !== -1 && tarifaCafeteriaRival > 0) {
        addLog(`Cobra ${tarifaCafeteriaRival}€ por el uso de su Cafetería.`, 'ganancia', null, idxRivalCafeteria);
    }

    cerrarModalVenta();

    if (esGratis) {
        jugador.ventasGratisUsadas = (jugador.ventasGratisUsadas || 0) + 1;
        addLog('(1ª venta del turno — sin coste de PA)', 'info');
        actualizarIU();
        // Sin gastarPAyCambiarTurno: el jugador sigue en su turno.
    } else {
        actualizarIU();
        gastarPAyCambiarTurno(jugador, 1);
    }
}

// ===================================
// E. TOSTADORAS Y PROCESAMIENTO
// ===================================

let granoSeleccionadoTostadora = null;

// Función para mostrar confirmación antes de comprar (solo para el iniciador)
async function confirmarCompraTostadora(tipoGrano) {
    const jugador = obtenerJugadorActual();

    // Verificar PA
    if (jugador.paRestantes < 1) {
        await mostrarAlerta('No tienes PA suficientes para comprar la tostadora.', 'advertencia');
        return;
    }

    const estado = jugador.activos.tostadoras || {};
    if (!jugador.activos.tostadoras) {
        jugador.activos.tostadoras = estado;
    }
    if (estado[tipoGrano]) {
        await mostrarAlerta(`Ya tienes la tostadora de ${variedades[tipoGrano].nombre}.`, 'info');
        return;
    }

    const coste = window.rules.getCosteTostadorasJugador(jugador, costeTostadoras)[tipoGrano];

    // Mostrar confirmación
    const confirmar = await mostrarConfirmacion(
        `Comprar Tostadora de ${variedades[tipoGrano].nombre} por ${coste} €? (Coste: 1 PA)`,
        'Comprar Tostadora'
    );

    if (!confirmar) {
        // Usuario canceló - no hacer nada
        return;
    }

    if (jugador.dinero < coste) {
        await mostrarAlerta('No tienes suficiente dinero para esta máquina.', 'error');
        return;
    }

    // Usuario aceptó - ejecutar la compra
    // Usar funcionesOriginales para evitar loop con el wrapper
    if (window.funcionesOriginales && window.funcionesOriginales.comprarTostadora) {
        await window.funcionesOriginales.comprarTostadora(tipoGrano);
    } else {
        await comprarTostadoraInterno(tipoGrano);
    }
}

// Función interna que ejecuta la compra (se llama después de confirmar o desde la red)
async function comprarTostadoraInterno(tipoGrano) {
    const jugador = obtenerJugadorActual();
    const estado = jugador.activos.tostadoras || {};
    if (!jugador.activos.tostadoras) {
        jugador.activos.tostadoras = estado;
    }

    const coste = window.rules.getCosteTostadorasJugador(jugador, costeTostadoras)[tipoGrano];

    jugador.dinero -= coste;
    estado[tipoGrano] = true;
    addLog(`Tostadora comprada: ${variedades[tipoGrano].nombre} (${coste} €)`, 'gasto');

    actualizarIU();
    gastarPAyCambiarTurno(jugador, 1);
    return true;
}

// Función pública que delega a la interna (para el wrapper de red)
async function comprarTostadora(tipoGrano) {
    return await comprarTostadoraInterno(tipoGrano);
}

async function abrirTostadora(tipoGrano) {
    const jugador = obtenerJugadorActual();
    const estado = jugador.activos.tostadoras || {};
    if (!estado[tipoGrano]) {
        await mostrarAlerta('Compra la tostadora primero.', 'info');
        return;
    }
    const stockVerde = jugador.inventario[`verde_${tipoGrano}`] || 0;
    if (stockVerde === 0) {
        await mostrarAlerta(`No tienes grano verde ${variedades[tipoGrano].nombre} para procesar.`, 'info');
        return;
    }
    granoSeleccionadoTostadora = tipoGrano;
    const modal = document.getElementById('modalTostado');
    document.getElementById('modal-tostado-variedad').textContent = variedades[tipoGrano].nombre;
    document.getElementById('modal-tostado-stock').textContent = stockVerde;
    const inputCantidad = document.getElementById('modal-tostado-cantidad');
    inputCantidad.value = 1;
    inputCantidad.min = 1;
    document.querySelectorAll('input[name="metodo-tostado"]').forEach(radio => {
        radio.checked = radio.value === 'TOSTADO_ARTESANAL';
    });
    modal.classList.add('mostrar');
    actualizarCosteTostadoModal();
}

function cerrarModalTostado() {
    const modal = document.getElementById('modalTostado');
    if (modal) modal.classList.remove('mostrar');
    granoSeleccionadoTostadora = null;
}

// El input del modal cuenta LOTES de la receta (carta), no sacos sueltos: cada lote
// consume proceso.loteEntrada sacos verdes y produce proceso.loteSalida tostados.
function actualizarCosteTostadoModal() {
    if (!granoSeleccionadoTostadora) return;
    const jugador = obtenerJugadorActual();
    const metodoSeleccionado = document.querySelector('input[name="metodo-tostado"]:checked');
    const metodo = metodoSeleccionado ? metodoSeleccionado.value : 'TOSTADO_ARTESANAL';
    const proceso = window.rules.getProcesosJugador(jugador, procesos)[metodo];
    const stockVerde = jugador.inventario[`verde_${granoSeleccionadoTostadora}`] || 0;
    const loteEntrada = proceso.loteEntrada || 1;
    const capacidadSacos = window.rules?.getProcessingCapacity
        ? window.rules.getProcessingCapacity(proceso, stockVerde)
        : Math.floor(stockVerde / loteEntrada) * loteEntrada;
    const lotesMaximos = Math.max(1, capacidadSacos / loteEntrada);

    const inputCantidad = document.getElementById('modal-tostado-cantidad');
    inputCantidad.max = lotesMaximos;
    if (parseInt(inputCantidad.value, 10) > lotesMaximos) {
        inputCantidad.value = lotesMaximos;
    }
    if (!inputCantidad.value || parseInt(inputCantidad.value, 10) < 1) {
        inputCantidad.value = 1;
    }

    const lotes = capacidadSacos > 0 ? Math.min(lotesMaximos, parseInt(inputCantidad.value, 10) || 0) : 0;
    const cantidadSacos = lotes * loteEntrada;
    const coste = cantidadSacos * proceso.costeProcesado;
    const produccion = lotes ? obtenerProduccionProcesada(proceso, cantidadSacos, metodo, jugador) : 0;
    document.getElementById('modal-tostado-coste').textContent = `${coste} €`;
    document.getElementById('modal-tostado-produccion').textContent = lotes
        ? `${cantidadSacos} sacos verdes → ${produccion} sacos (${metodo === 'TOSTADO_ARTESANAL' ? 'premium' : 'comerciales'})`
        : '--';
}

async function confirmarTostado() {
    if (!granoSeleccionadoTostadora) return;
    const jugador = obtenerJugadorActual();
    const lotes = parseInt(document.getElementById('modal-tostado-cantidad').value, 10);
    const metodoSeleccionado = document.querySelector('input[name="metodo-tostado"]:checked');
    const metodo = metodoSeleccionado ? metodoSeleccionado.value : null;
    if (!metodo || !lotes) return;
    const loteEntrada = window.rules.getProcesosJugador(jugador, procesos)[metodo]?.loteEntrada || 1;
    const exito = await procesarCafe(granoSeleccionadoTostadora, metodo, lotes * loteEntrada);
    if (exito) {
        cerrarModalTostado();
    }
}

(function configurarModalTostadoListeners() {
    const inputCantidad = document.getElementById('modal-tostado-cantidad');
    if (inputCantidad) {
        inputCantidad.addEventListener('input', actualizarCosteTostadoModal);
    }
    document.querySelectorAll('input[name="metodo-tostado"]').forEach(radio => {
        radio.addEventListener('change', actualizarCosteTostadoModal);
    });
})();

window.comprarTostadora = comprarTostadora;
window.confirmarCompraTostadora = confirmarCompraTostadora;
window.abrirTostadora = abrirTostadora;
window.cerrarModalTostado = cerrarModalTostado;
window.confirmarTostado = confirmarTostado;

// ===================================
// E2. SISTEMA DE ALMACENAMIENTO - SILOS
// ===================================

async function confirmarComprarSilo() {
    const jugador = obtenerJugadorActual();
    const silosActuales = jugador.activos.silos || 0;
    const limiteSilos = window.rules.getLimiteSilos(jugador, almacenamientoConfig.limiteSilos);

    if (silosActuales >= limiteSilos) {
        await mostrarAlerta(`Ya tienes el máximo de silos permitidos (${limiteSilos}).`, 'info');
        return;
    }

    if (jugador.dinero < almacenamientoConfig.costeSilo) {
        await mostrarAlerta(`No tienes suficiente dinero. Necesitas ${almacenamientoConfig.costeSilo}€.`, 'advertencia');
        return;
    }

    if (jugador.paRestantes < 1) {
        await mostrarAlerta('No tienes PA suficientes!', 'advertencia');
        return;
    }

    const nuevaCapacidad = almacenamientoConfig.capacidadBase + ((silosActuales + 1) * almacenamientoConfig.capacidadPorSilo);
    const confirmar = await mostrarConfirmacion(
        `¿Comprar Silo por ${almacenamientoConfig.costeSilo}€?\\n\\n` +
        `+${almacenamientoConfig.capacidadPorSilo} sacos de capacidad\\n` +
        `Nueva capacidad total: ${nuevaCapacidad} sacos`
    );

    if (!confirmar) return;

    await comprarSilo();
}

// Recalcula la capacidad total de almacenamiento a partir de silos comprados y, si
// existe, el bono fijo del Almacén Ampliado (loseta de infraestructura) — unico punto
// que escribe jugador.almacenamiento.capacidadTotal, para que ambas fuentes de bono
// de capacidad sumen de forma consistente sin duplicar la formula.
function recalcularCapacidadAlmacenamiento(jugador) {
    const bonoAlmacen = tieneLoseta(jugador, 'ALMACEN_AMPLIADO')
        ? (window.rules.getInfraTipoConfig(jugador, 'ALMACEN_AMPLIADO', infraestructuraConfig.tipos.ALMACEN_AMPLIADO).bonoCapacidadSacos || 0)
        : 0;
    const capacidadPorSilo = window.rules.getCapacidadPorSilo(jugador, almacenamientoConfig.capacidadPorSilo);
    jugador.almacenamiento.capacidadTotal = almacenamientoConfig.capacidadBase +
        (jugador.activos.silos * capacidadPorSilo) +
        bonoAlmacen;
}

async function comprarSilo() {
    const jugador = obtenerJugadorActual();
    const capacidadPorSilo = window.rules.getCapacidadPorSilo(jugador, almacenamientoConfig.capacidadPorSilo);

    jugador.dinero -= almacenamientoConfig.costeSilo;
    jugador.activos.silos = (jugador.activos.silos || 0) + 1;
    recalcularCapacidadAlmacenamiento(jugador);

    addLog(
        `🏗️ Silo construido por ${almacenamientoConfig.costeSilo}€ - ` +
        `Capacidad: ${jugador.almacenamiento.capacidadTotal} sacos (+${capacidadPorSilo})`,
        'ganancia'
    );

    actualizarIU();
    gastarPAyCambiarTurno(jugador, 1);
    return true;
}

window.confirmarComprarSilo = confirmarComprarSilo;
window.comprarSilo = comprarSilo;

// ===================================
// E2b. PRESTAMO DE EMERGENCIA
// ===================================
// Oxigeno economico: una vez por partida, 0 PA. Recibes prestamoConfig.importe ya;
// al terminar la ronda maxRondas se resta prestamoConfig.devolucion (interes 20%)
// ANTES de decidir ganador (rules.liquidarPrestamos, en finalizarPartida). No cuesta
// PA (es un rescate, no una jugada) y NO cambia de turno.
async function pedirPrestamo() {
    const jugador = obtenerJugadorActual();
    if (jugador.prestamoTomado) {
        await mostrarAlerta('Ya has pedido tu préstamo en esta partida.', 'info');
        return false;
    }
    const cfg = window.prestamoConfig || { importe: 3000, devolucion: 3600 };
    jugador.dinero += cfg.importe;
    jugador.prestamoTomado = true;
    addLog(`💳 Préstamo solicitado: +${cfg.importe}€ ahora, −${cfg.devolucion}€ al final de la partida.`, 'ganancia');
    actualizarIU();
    // Sin gastarPAyCambiarTurno: no consume PA ni cambia de turno.
    return true;
}

window.pedirPrestamo = pedirPrestamo;

// ===================================
// E3. LOSETAS DE INFRAESTRUCTURA
// ===================================

// Comprueba si el jugador tiene construida una loseta de un tipo concreto, sin
// importar en que casilla del grid este — los efectos de las losetas (bono de venta,
// descuento de procesado, bono de capacidad) no dependen de la posicion, solo de que
// exista.
function tieneLoseta(jugador, tipo) {
    const grid = jugador?.activos?.infraestructura?.grid || [];
    return grid.includes(tipo);
}

let casillaSeleccionadaInfraestructura = null;

function abrirSelectorLoseta(casilla) {
    const jugador = obtenerJugadorActual();
    const grid = jugador.activos.infraestructura.grid;
    const losetasConstruidas = grid.filter(Boolean).length;

    if (grid[casilla]) return; // Casilla ya ocupada
    if (losetasConstruidas >= infraestructuraConfig.limiteLosetas) {
        mostrarAlerta(`Ya tienes el máximo de losetas permitidas (${infraestructuraConfig.limiteLosetas}).`, 'info');
        return;
    }
    if (jugador.paRestantes < 1) {
        mostrarAlerta('No tienes PA suficientes!', 'advertencia');
        return;
    }

    casillaSeleccionadaInfraestructura = casilla;
    renderModalInfraestructura();
    const modal = document.getElementById('modalInfraestructura');
    if (modal) modal.classList.add('mostrar');
}

// Construye la lista de botones del modal de construccion desde infraestructuraConfig,
// para que Laboratorio/Taller (y cualquier tipo futuro) aparezcan sin tocar el HTML.
// Los tipos ya construidos se muestran deshabilitados (1 loseta de cada tipo, salvo
// que se quiera permitir duplicados en el futuro).
function renderModalInfraestructura() {
    const cont = document.getElementById('modal-infraestructura-opciones');
    if (!cont) return;
    const jugador = obtenerJugadorActual();
    const grid = jugador.activos.infraestructura.grid;
    cont.innerHTML = Object.keys(infraestructuraConfig.tipos).map((tipo) => {
        const c = infraestructuraConfig.tipos[tipo];
        const yaConstruida = grid.includes(tipo);
        const efecto = c.bonoVentaVerdePorSaco != null ? `+${c.bonoVentaVerdePorSaco}€ por saco de café verde vendido`
            : c.descuentoProcesadoPorSaco != null ? `-${c.descuentoProcesadoPorSaco}€ de coste por saco procesado`
            : c.bonoCapacidadSacos != null ? `+${c.bonoCapacidadSacos} sacos de capacidad`
            : c.desbloqueaInvestigacion ? 'Desbloquea la investigación de variedades'
            : c.desbloqueaMejoras ? 'Desbloquea la mejora de infraestructura'
            : '';
        return `
            <button class="btn-accion" ${yaConstruida ? 'disabled' : `onclick="confirmarConstruirLoseta('${tipo}')"`}>
                ${c.nombre} (${c.costeConstruccion}€)<br>
                <small>${yaConstruida ? 'Ya construida' : efecto}</small>
            </button>`;
    }).join('');
}

function cerrarModalInfraestructura() {
    const modal = document.getElementById('modalInfraestructura');
    if (modal) modal.classList.remove('mostrar');
    casillaSeleccionadaInfraestructura = null;
}

async function confirmarConstruirLoseta(tipo) {
    if (casillaSeleccionadaInfraestructura === null) return;
    const jugador = obtenerJugadorActual();
    const tipoConfig = infraestructuraConfig.tipos[tipo];
    if (!tipoConfig) return;

    if (jugador.dinero < tipoConfig.costeConstruccion) {
        await mostrarAlerta(`No tienes suficiente dinero. Necesitas ${tipoConfig.costeConstruccion}€.`, 'advertencia');
        return;
    }

    await construirLoseta(tipo, casillaSeleccionadaInfraestructura);
    cerrarModalInfraestructura();
}

async function construirLoseta(tipo, casilla) {
    const jugador = obtenerJugadorActual();
    const tipoConfig = infraestructuraConfig.tipos[tipo];
    const grid = jugador.activos.infraestructura.grid;

    jugador.dinero -= tipoConfig.costeConstruccion;
    grid[casilla] = tipo;

    // Bono de adyacencia: se calcula una unica vez al construir, comparando contra
    // el estado del grid en este instante — nunca se recalcula ronda a ronda.
    const vecinos = window.rules?.getGridVecinos
        ? window.rules.getGridVecinos(casilla, infraestructuraConfig.tamanoGrid)
        : [];
    const vecinosOcupados = vecinos.filter((indice) => grid[indice]).length;
    const bonoAdyacencia = vecinosOcupados * infraestructuraConfig.bonoAdyacencia;
    if (bonoAdyacencia > 0) {
        jugador.dinero += bonoAdyacencia;
    }

    if (tipo === 'ALMACEN_AMPLIADO') {
        recalcularCapacidadAlmacenamiento(jugador);
    }

    addLog(
        `🏗️ ${tipoConfig.nombre} construida por ${tipoConfig.costeConstruccion}€` +
        (bonoAdyacencia > 0 ? ` (+${bonoAdyacencia}€ bono de adyacencia)` : ''),
        'ganancia'
    );

    actualizarIU();
    gastarPAyCambiarTurno(jugador, 1);
    return true;
}

function actualizarGridInfraestructura() {
    const contenedor = document.getElementById('infraestructura-grid');
    if (!contenedor) return;
    const jugador = obtenerJugadorActual();
    const grid = jugador.activos.infraestructura.grid;

    contenedor.innerHTML = grid.map((tipo, indice) => {
        if (tipo) {
            const nombre = infraestructuraConfig.tipos[tipo]?.nombre || tipo;
            return `<div class="infraestructura-casilla ocupada" title="${nombre}">${nombre}</div>`;
        }
        return `<div class="infraestructura-casilla vacia" onclick="abrirSelectorLoseta(${indice})" title="Construir aquí">+</div>`;
    }).join('');
}

window.abrirSelectorLoseta = abrirSelectorLoseta;
window.cerrarModalInfraestructura = cerrarModalInfraestructura;
window.confirmarConstruirLoseta = confirmarConstruirLoseta;
window.construirLoseta = construirLoseta;

// ===================================
// E4. LABORATORIO E INVESTIGACION DE VARIEDADES
// ===================================
// Con la loseta LABORATORIO construida, el jugador puede investigar mejoras de
// variedad: cada una gasta dinero + 1 PA y suma un delta permanente a
// jugador.mejoras.variedades (que rules.getVariedadesJugador aplica encima de
// base+pais). Repetibles salvo las marcadas `unico`. El snapshot de produccion se
// toma al plantar, asi que una mejora investigada despues no afecta parcelas ya
// sembradas -- deseado y consistente con como funcionan los paises.

function laboratorioDisponible(jugador) {
    return tieneLoseta(jugador, 'LABORATORIO');
}

async function investigarVariedad(mejoraId) {
    const jugador = obtenerJugadorActual();
    const cfg = window.investigacionVariedadesConfig;
    const mejora = cfg?.mejoras?.find((m) => m.id === mejoraId);
    if (!mejora) return false;

    const coste = mejora.coste ?? cfg.coste;

    // Validaciones defensivas (la ruta normal ya paso por confirmarInvestigarVariedad
    // / validateAction, pero la accion de red llega aqui directamente).
    if (!laboratorioDisponible(jugador)) return false;
    if (jugador.paRestantes < cfg.paRequeridos) return false;
    if (jugador.dinero < coste) return false;
    if (mejora.unico && (jugador.mejoras.hechas[mejoraId] || 0) >= 1) return false;

    jugador.dinero -= coste;

    if (mejora.efecto === 'blend') {
        jugador.mejoras.blendDesbloqueado = true;
    } else {
        jugador.mejoras.variedades[mejora.variedad] = jugador.mejoras.variedades[mejora.variedad] || {};
        jugador.mejoras.variedades[mejora.variedad][mejora.campo] =
            (jugador.mejoras.variedades[mejora.variedad][mejora.campo] || 0) + mejora.delta;
    }
    jugador.mejoras.hechas[mejoraId] = (jugador.mejoras.hechas[mejoraId] || 0) + 1;

    addLog(`🔬 Investigación: ${mejora.nombre} — ${mejora.descripcion} (-${coste}€)`, 'gasto');
    if (mejora.efecto !== 'blend') {
        addLog('   (afecta a lo que plantes a partir de ahora, no a parcelas ya sembradas)', 'info');
    }

    actualizarIU();
    gastarPAyCambiarTurno(jugador, cfg.paRequeridos);
    return true;
}

function abrirModalInvestigacion() {
    const jugador = obtenerJugadorActual();
    if (!laboratorioDisponible(jugador)) {
        mostrarAlerta('Necesitas construir el Laboratorio de Variedades primero.', 'info');
        return;
    }
    if (jugador.paRestantes < 1) {
        mostrarAlerta('No tienes PA suficientes!', 'advertencia');
        return;
    }
    renderModalInvestigacion();
    const modal = document.getElementById('modalInvestigacion');
    if (modal) modal.classList.add('mostrar');
}

function cerrarModalInvestigacion() {
    const modal = document.getElementById('modalInvestigacion');
    if (modal) modal.classList.remove('mostrar');
}

// Lista de botones del modal, derivada 100% de investigacionVariedadesConfig: coste,
// descripcion y estado (repetida N veces / no disponible si `unico` y ya hecha).
function renderModalInvestigacion() {
    const cont = document.getElementById('modal-investigacion-opciones');
    if (!cont) return;
    const jugador = obtenerJugadorActual();
    const cfg = window.investigacionVariedadesConfig;
    cont.innerHTML = cfg.mejoras.map((m) => {
        const coste = m.coste ?? cfg.coste;
        const hechas = jugador.mejoras.hechas[m.id] || 0;
        const bloqueada = m.unico && hechas >= 1;
        const contador = m.unico
            ? (hechas >= 1 ? ' (ya investigada)' : '')
            : (hechas > 0 ? ` (×${hechas})` : '');
        return `
            <button class="btn-accion" ${bloqueada ? 'disabled' : `onclick="confirmarInvestigarVariedad('${m.id}')"`}>
                ${m.nombre} (${coste}€)${contador}<br>
                <small>${m.descripcion}</small>
            </button>`;
    }).join('');
}

async function confirmarInvestigarVariedad(mejoraId) {
    const jugador = obtenerJugadorActual();
    const cfg = window.investigacionVariedadesConfig;
    const mejora = cfg.mejoras.find((m) => m.id === mejoraId);
    const coste = mejora?.coste ?? cfg.coste;
    if (jugador.dinero < coste) {
        await mostrarAlerta(`No tienes suficiente dinero. Necesitas ${coste}€.`, 'advertencia');
        return;
    }
    await investigarVariedad(mejoraId);
    cerrarModalInvestigacion();
}

window.laboratorioDisponible = laboratorioDisponible;
window.investigarVariedad = investigarVariedad;
window.abrirModalInvestigacion = abrirModalInvestigacion;
window.cerrarModalInvestigacion = cerrarModalInvestigacion;
window.confirmarInvestigarVariedad = confirmarInvestigarVariedad;

// ===================================
// E5. TALLER Y MEJORAS DE INFRAESTRUCTURA
// ===================================
// Con la loseta TALLER construida, el jugador puede comprar mejoras de
// infraestructura (silos, tostadoras, doblar losetas, defensa contra eventos). Cada
// mejora suma su `efecto` (arbol de deltas) en jugador.mejoras; los helpers de
// rules.js (getCapacidadPorSilo / getLimiteSilos / getInfraTipoConfig /
// getProcesosJugador / getCosteTostadorasJugador / getEventoEfectoMitigado) los leen.

function tallerDisponible(jugador) {
    return tieneLoseta(jugador, 'TALLER');
}

// Suma recursivamente el arbol de deltas `efecto` en `destino` (jugador.mejoras).
// efecto puede anidar 2 niveles: { infra: { CAFETERIA: { campo: n } } } o
// { eventos: { plagas: 1 } } o { roasterCosts: { A: -300 } }.
function aplicarEfectoMejora(destino, efecto) {
    Object.keys(efecto).forEach((dominio) => {
        destino[dominio] = destino[dominio] || {};
        const valor = efecto[dominio];
        Object.keys(valor).forEach((clave) => {
            if (typeof valor[clave] === 'object' && valor[clave] !== null) {
                destino[dominio][clave] = destino[dominio][clave] || {};
                Object.keys(valor[clave]).forEach((campo) => {
                    destino[dominio][clave][campo] = (destino[dominio][clave][campo] || 0) + valor[clave][campo];
                });
            } else {
                destino[dominio][clave] = (destino[dominio][clave] || 0) + valor[clave];
            }
        });
    });
}

async function mejorarInfraestructura(mejoraId) {
    const jugador = obtenerJugadorActual();
    const cfg = window.mejorasInfraestructuraConfig;
    const mejora = cfg?.mejoras?.find((m) => m.id === mejoraId);
    if (!mejora) return false;

    if (!tallerDisponible(jugador)) return false;
    if (jugador.paRestantes < cfg.paRequeridos) return false;
    if (jugador.dinero < mejora.coste) return false;
    const hechas = jugador.mejoras.hechas[mejoraId] || 0;
    if (mejora.unico && hechas >= 1) return false;
    if (mejora.maxVeces && hechas >= mejora.maxVeces) return false;
    if (mejora.requiereLoseta && !tieneLoseta(jugador, mejora.requiereLoseta)) return false;

    jugador.dinero -= mejora.coste;
    aplicarEfectoMejora(jugador.mejoras, mejora.efecto);
    jugador.mejoras.hechas[mejoraId] = hechas + 1;

    // Los efectos que cambian la capacidad de almacen se aplican al instante.
    if (mejora.efecto.infra && (mejora.efecto.infra.capacidadPorSilo || mejora.efecto.infra.ALMACEN_AMPLIADO)) {
        recalcularCapacidadAlmacenamiento(jugador);
    }

    addLog(`🔧 Taller: ${mejora.nombre} — ${mejora.descripcion} (-${mejora.coste}€)`, 'gasto');
    actualizarIU();
    gastarPAyCambiarTurno(jugador, cfg.paRequeridos);
    return true;
}

function abrirModalTaller() {
    const jugador = obtenerJugadorActual();
    if (!tallerDisponible(jugador)) {
        mostrarAlerta('Necesitas construir el Taller de Ingeniería primero.', 'info');
        return;
    }
    if (jugador.paRestantes < 1) {
        mostrarAlerta('No tienes PA suficientes!', 'advertencia');
        return;
    }
    renderModalTaller();
    const modal = document.getElementById('modalTaller');
    if (modal) modal.classList.add('mostrar');
}

function cerrarModalTaller() {
    const modal = document.getElementById('modalTaller');
    if (modal) modal.classList.remove('mostrar');
}

const NOMBRES_FAMILIA_TALLER = {
    silos: 'Silos', tostadoras: 'Tostadoras', losetas: 'Edificios', eventos: 'Defensa contra eventos'
};

// Lista agrupada por familia, derivada 100% de mejorasInfraestructuraConfig.
function renderModalTaller() {
    const cont = document.getElementById('modal-taller-opciones');
    if (!cont) return;
    const jugador = obtenerJugadorActual();
    const cfg = window.mejorasInfraestructuraConfig;
    const porFamilia = {};
    cfg.mejoras.forEach((m) => { (porFamilia[m.familia] = porFamilia[m.familia] || []).push(m); });

    cont.innerHTML = Object.keys(porFamilia).map((familia) => {
        const botones = porFamilia[familia].map((m) => {
            const hechas = jugador.mejoras.hechas[m.id] || 0;
            const faltaLoseta = m.requiereLoseta && !tieneLoseta(jugador, m.requiereLoseta);
            const topeUnico = m.unico && hechas >= 1;
            const topeMax = m.maxVeces && hechas >= m.maxVeces;
            const bloqueada = faltaLoseta || topeUnico || topeMax;
            const nota = faltaLoseta ? ` (requiere ${infraestructuraConfig.tipos[m.requiereLoseta].nombre})`
                : topeUnico ? ' (ya comprada)'
                : topeMax ? ` (máximo ${m.maxVeces})`
                : hechas > 0 ? ` (×${hechas})` : '';
            return `
                <button class="btn-accion" ${bloqueada ? 'disabled' : `onclick="confirmarMejorarInfraestructura('${m.id}')"`}>
                    ${m.nombre} (${m.coste}€)${nota}<br>
                    <small>${m.descripcion}</small>
                </button>`;
        }).join('');
        return `<div class="taller-familia"><h4>${NOMBRES_FAMILIA_TALLER[familia] || familia}</h4>${botones}</div>`;
    }).join('');
}

async function confirmarMejorarInfraestructura(mejoraId) {
    const jugador = obtenerJugadorActual();
    const cfg = window.mejorasInfraestructuraConfig;
    const mejora = cfg.mejoras.find((m) => m.id === mejoraId);
    if (!mejora) return;
    if (jugador.dinero < mejora.coste) {
        await mostrarAlerta(`No tienes suficiente dinero. Necesitas ${mejora.coste}€.`, 'advertencia');
        return;
    }
    await mejorarInfraestructura(mejoraId);
    cerrarModalTaller();
}

window.tallerDisponible = tallerDisponible;
window.mejorarInfraestructura = mejorarInfraestructura;
window.abrirModalTaller = abrirModalTaller;
window.cerrarModalTaller = cerrarModalTaller;
window.confirmarMejorarInfraestructura = confirmarMejorarInfraestructura;

// ===================================
// E6. CAFE MEZCLA "BLEND"
// ===================================
// Con el LABORATORIO construido y el blend desbloqueado (investigar 'desarrollar_blend'),
// el jugador puede mezclar granos verdes de varias variedades en sacos "verde_M". Es
// una accion PROPIA (no pasa por procesarCafe): la receta BLEND_CASA consume varios
// granos y produce uno distinto, algo que procesarCafe no soporta. Mezclar no pierde
// masa (3 -> 3). El Blend tiene su propio precio de mercado (variedades.M) y track.

function blendDisponible(jugador) {
    return tieneLoseta(jugador, 'LABORATORIO') && !!jugador.mejoras.blendDesbloqueado;
}

function lotesMaximosBlend(jugador) {
    const receta = window.procesos.BLEND_CASA;
    return Math.min(...Object.keys(receta.granosEntrada).map((g) =>
        Math.floor((jugador.inventario[`verde_${g}`] || 0) / receta.granosEntrada[g])));
}

async function mezclarBlend(lotes) {
    const jugador = obtenerJugadorActual();
    const receta = window.procesos.BLEND_CASA;
    lotes = parseInt(lotes, 10);
    if (!Number.isInteger(lotes) || lotes <= 0) return false;

    if (!blendDisponible(jugador)) return false;
    if (jugador.paRestantes < receta.paRequeridos) return false;

    const stockOk = Object.keys(receta.granosEntrada).every((g) =>
        (jugador.inventario[`verde_${g}`] || 0) >= receta.granosEntrada[g] * lotes);
    if (!stockOk) return false;

    const cantidadTotal = receta.loteEntradaTotal * lotes;
    const coste = cantidadTotal * receta.costeProcesado;
    if (jugador.dinero < coste) return false;

    Object.keys(receta.granosEntrada).forEach((g) => {
        jugador.inventario[`verde_${g}`] -= receta.granosEntrada[g] * lotes;
    });
    jugador.dinero -= coste;
    jugador.inventario.verde_M = (jugador.inventario.verde_M || 0) + receta.loteSalida * lotes;

    const desglose = Object.keys(receta.granosEntrada)
        .map((g) => `${receta.granosEntrada[g] * lotes} ${variedades[g].nombre}`).join(' + ');
    addLog(`🫘 Blend de la Casa: ${desglose} → ${receta.loteSalida * lotes} sacos de Blend (-${coste}€)`, 'gasto');

    actualizarIU();
    gastarPAyCambiarTurno(jugador, receta.paRequeridos);
    return true;
}

function abrirModalBlend() {
    const jugador = obtenerJugadorActual();
    if (!blendDisponible(jugador)) {
        mostrarAlerta('Necesitas el Laboratorio y haber investigado "Desarrollar el Blend de la Casa".', 'info');
        return;
    }
    if (jugador.paRestantes < 1) {
        mostrarAlerta('No tienes PA suficientes!', 'advertencia');
        return;
    }
    const receta = window.procesos.BLEND_CASA;
    const maxLotes = lotesMaximosBlend(jugador);
    if (maxLotes < 1) {
        mostrarAlerta(`No tienes suficiente grano verde. Cada lote necesita ${Object.keys(receta.granosEntrada).map((g) => `${receta.granosEntrada[g]} ${variedades[g].nombre}`).join(' + ')}.`, 'info');
        return;
    }
    document.getElementById('modal-blend-receta').textContent =
        Object.keys(receta.granosEntrada).map((g) => `${receta.granosEntrada[g]} ${variedades[g].nombre}`).join(' + ') +
        ` → ${receta.loteSalida} Blend`;
    const input = document.getElementById('modal-blend-lotes');
    input.value = 1;
    input.min = 1;
    input.max = maxLotes;
    actualizarCosteBlendModal();
    const modal = document.getElementById('modalBlend');
    if (modal) modal.classList.add('mostrar');
}

function cerrarModalBlend() {
    const modal = document.getElementById('modalBlend');
    if (modal) modal.classList.remove('mostrar');
}

function actualizarCosteBlendModal() {
    const jugador = obtenerJugadorActual();
    const receta = window.procesos.BLEND_CASA;
    const maxLotes = lotesMaximosBlend(jugador);
    const input = document.getElementById('modal-blend-lotes');
    let lotes = parseInt(input.value, 10) || 1;
    lotes = Math.max(1, Math.min(lotes, maxLotes));
    input.value = lotes;
    const coste = receta.loteEntradaTotal * lotes * receta.costeProcesado;
    document.getElementById('modal-blend-coste').textContent = `${coste} €`;
    document.getElementById('modal-blend-produccion').textContent = `${receta.loteSalida * lotes} sacos de Blend`;
}

async function confirmarMezclarBlend() {
    const lotes = parseInt(document.getElementById('modal-blend-lotes').value, 10);
    const jugador = obtenerJugadorActual();
    const receta = window.procesos.BLEND_CASA;
    const coste = receta.loteEntradaTotal * (lotes || 0) * receta.costeProcesado;
    if (jugador.dinero < coste) {
        await mostrarAlerta(`No tienes suficiente dinero. Necesitas ${coste}€.`, 'advertencia');
        return;
    }
    await mezclarBlend(lotes);
    cerrarModalBlend();
}

window.blendDisponible = blendDisponible;
window.mezclarBlend = mezclarBlend;
window.abrirModalBlend = abrirModalBlend;
window.cerrarModalBlend = cerrarModalBlend;
window.actualizarCosteBlendModal = actualizarCosteBlendModal;
window.confirmarMezclarBlend = confirmarMezclarBlend;

// ===================================
// F. ANIMACIÓN DE DINERO
// ===================================

function animarCambioDinero(valorInicial, valorFinal, duracion = 2000) {
    const dineroEl = document.getElementById('dinero');
    if (!dineroEl) return;
    if (dineroEl._animFrame) {
        cancelAnimationFrame(dineroEl._animFrame);
        dineroEl._animFrame = null;
    }
    const inicio = performance.now();
    dineroEl.classList.add('dinero-animando');

    const actualizarValor = (ahora) => {
        const progreso = Math.min((ahora - inicio) / duracion, 1);
        const valor = valorInicial + (valorFinal - valorInicial) * progreso;
        dineroEl.textContent = Math.round(valor);
        if (progreso < 1) {
            dineroEl._animFrame = requestAnimationFrame(actualizarValor);
        } else {
            dineroEl.textContent = valorFinal;
            dineroEl.classList.remove('dinero-animando');
            dineroEl._animFrame = null;
        }
    };

    dineroEl._animFrame = requestAnimationFrame(actualizarValor);
}

window.animarCambioDinero = animarCambioDinero;

// Iniciar la UI al cargar la página
window.onload = iniciarJuego;
