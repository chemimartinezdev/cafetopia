(function enhanceLogSystem() {
    const colorPorTipo = {
        ronda: '#0056b3',
        ganancia: '#28a745',
        gasto: '#dc3545',
        accion: '#2c3e50'
    };

    const iconoPorTipo = {
        ronda: '\uD83D\uDDD3',
        ganancia: '\uD83D\uDCB0',
        gasto: '\uD83D\uDCB8',
        accion: '\u2699\uFE0F'
    };

    const detectarIcono = (mensaje) => {
        const texto = mensaje.toLowerCase();
        if (texto.includes('plantado')) {
            return { icono: '\uD83E\uDEB4\uD83E\uDEB4', color: '#dc3545' };
        }
        if (texto.includes('cosecha')) {
            return { icono: '\uD83C\uDF3E', color: '#16a085' };
        }
        if (texto.includes('procesamiento completado')) {
            return { icono: '\uD83D\uDD25', color: '#28a745' };
        }
        if (texto.includes('contrato cumplido')) {
            return { icono: '\uD83C\uDF43', color: '#1abc9c' };
        }
        if (texto.includes('advertencia')) {
            return { icono: '\u26A0\uFE0F', color: '#e67e22' };
        }
        if (texto.includes('tostadora comprada')) {
            return { icono: '\uD83D\uDEE0\uFE0F', color: '#dc3545' };
        }
        if (texto.includes('vendido')) {
            return { icono: '\uD83D\uDCB5', color: '#28a745' };
        }
        return null;
    };

    // jugadorIndice identifica de quien es la accion, para pintar la linea con el
    // mismo rojo/azul (--j1/--j2) que el resto de la UI (panel de jugador, turno) y
    // añadir "- Nombre" al final del mensaje. Reglas:
    //   - Se pasa explicito (0 o 1) cuando quien llama ya conoce al jugador dueno y
    //     gameState.jugadorActual NO es fiable en ese momento -- p.ej. avanzarCultivos/
    //     pagarMantenimiento/cobrarRentaCafeteria iteran ambos jugadores dentro de
    //     iniciarRonda(), o un ingreso que pertenece al RIVAL (alquiler de tostadora/
    //     Cafeteria), no a quien ejecuto la accion.
    //   - Si se omite (undefined), se infiere de gameState.jugadorActual -- correcto en
    //     la inmensa mayoria de acciones (plantar, vender, contrato...), que se
    //     ejecutan sobre el jugador activo sin que el turno cambie antes del addLog.
    //   - null explicito = mensaje de sistema sin dueno (evento de ronda, inicio de
    //     ronda, fin de partida, contratos expirados): sin color ni sufijo.
    window.addLog = function addLog(mensaje, tipo = 'accion', iconoPersonalizado = null, jugadorIndice = undefined) {
        const logContainer = document.getElementById('game-log');
        if (!logContainer) return;

        const indice = jugadorIndice === undefined ? window.gameState?.jugadorActual : jugadorIndice;
        const jugadorDueno = Number.isInteger(indice) ? window.jugadores?.[indice] : null;

        const item = document.createElement('p');
        item.classList.add('log-item');
        if (jugadorDueno) {
            item.classList.add(indice === 0 ? 'log-item--j1' : 'log-item--j2');
        }

        const colorBase = colorPorTipo[tipo] || '#2c3e50';
        let icono = iconoPersonalizado || iconoPorTipo[tipo] || '\u270F\uFE0F';
        let color = colorBase;
        const detectado = iconoPersonalizado ? null : detectarIcono(mensaje);
        if (detectado) {
            icono = detectado.icono;
            color = detectado.color;
        }

        // El color por tipo/mensaje se mantiene en el texto (via inline style); el
        // color de jugador va aparte, en el borde/fondo de la fila (CSS .log-item--jN),
        // para que ambas señales convivan sin pisarse.
        const textoEl = document.createElement('span');
        textoEl.style.color = color;

        // Si el mensaje ya menciona el nombre del jugador (p.ej. "--- Turno de Chemi
        // ---") no lo repetimos como sufijo; solo se añade "- Nombre" cuando el texto
        // no lo trae ya. Separador guion (no parentesis): el nombre del bot ya incluye
        // parentesis con la dificultad ("Bot (muy dificil)") y anidarlos quedaba feo.
        const yaMencionaNombre = jugadorDueno && mensaje.includes(jugadorDueno.nombre);
        const sufijoJugador = (jugadorDueno && !yaMencionaNombre)
            ? ` <span class="log-jugador">— ${jugadorDueno.nombre}</span>`
            : '';
        textoEl.innerHTML = `[R${gameState.rondaActual}] ${mensaje}${sufijoJugador}`;

        const iconoEl = document.createElement('span');
        iconoEl.classList.add('log-icon');
        iconoEl.textContent = icono;

        item.appendChild(iconoEl);
        item.appendChild(textoEl);
        logContainer.prepend(item);
    };
})();

(function enhanceContratoPlaceholders() {
    const aplicarMensaje = () => {
        const contenedores = document.querySelectorAll('#contratos-listado .contrato-placeholder');
        const titulo = 'Contrato pendiente';
        const detalle = 'Se repondrá al comenzar la siguiente ronda.';

        contenedores.forEach(card => {
            const strong = card.querySelector('strong');
            const small = card.querySelector('small');

            if (strong && strong.textContent.trim() !== titulo) {
                strong.textContent = titulo;
            }

            if (small && small.textContent.trim() !== detalle) {
                small.textContent = detalle;
            }
        });
    };

    const contenedor = document.getElementById('contratos-listado');
    if (!contenedor) {
        window.addEventListener('load', enhanceContratoPlaceholders);
        return;
    }

    aplicarMensaje();
    const observer = new MutationObserver(aplicarMensaje);
    observer.observe(contenedor, { childList: true, subtree: true });
})();

// Persiste el estado abierto/cerrado de cada seccion colapsable (<details data-seccion>)
// en localStorage. En pantallas estrechas y sin estado previo, cierra todo salvo las
// acciones frecuentes.
(function persistirSecciones() {
    const KEY = 'cafetopia:secciones';
    const SIEMPRE_ABIERTAS = ['eventos'];

    function init() {
        let estado = {};
        try { estado = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (_) { estado = {}; }
        const estrecho = window.matchMedia('(max-width: 899px)').matches;

        document.querySelectorAll('details[data-seccion]').forEach((d) => {
            const k = d.dataset.seccion;
            if (Object.prototype.hasOwnProperty.call(estado, k)) {
                d.open = !!estado[k];
            } else if (estrecho && !SIEMPRE_ABIERTAS.includes(k)) {
                d.open = false;
            }
            d.addEventListener('toggle', () => {
                estado[k] = d.open;
                try { localStorage.setItem(KEY, JSON.stringify(estado)); } catch (_) { /* noop */ }
            });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
