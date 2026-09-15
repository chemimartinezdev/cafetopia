// contratos.js - Sistema de Contratos (CORREGIDO v2)
// plantillasContratos (cantidad/tipo/granos/pagos fijos) vive en game.js junto a
// variedades/procesos: son todas "cartas impresas" del mismo tipo de dato constante.

// Sistema de contratos compartidos: 6 temporales (2 pequeños + 2 medianos + 2 grandes) + 2 permanentes
const CONTRATOS_TEMPORALES = 6;
const CONTRATOS_PERMANENTES = 2;
const TOTAL_CONTRATOS_OBJETIVO = CONTRATOS_TEMPORALES + CONTRATOS_PERMANENTES;
const objetivosContratos = { pequenos: 2, medianos: 2, grandes: 2 }; // Cuota fija por categoría
const DURACION_ANIMACION_CONTRATO = 2300;
let contadorContratos = 0;
const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function crearContrato(categoria, esPermanente = false) {
  const plantillas = plantillasContratos[categoria];
  const plantilla = plantillas[Math.floor(Math.random() * plantillas.length)];
  const grano = plantilla.granos[Math.floor(Math.random() * plantilla.granos.length)];
  const nombre = plantilla.nombres[Math.floor(Math.random() * plantilla.nombres.length)];
  const pago = plantilla.pagos[grano];

  // Duración INICIAL del contrato (cuántas rondas desde que aparece)
  // Si es permanente, rondaExpira es null (nunca caduca)
  const rondasIniciales = esPermanente ? null : (
    categoria === 'medianos' ? 3 + Math.floor(Math.random() * 2)
    : categoria === 'grandes' ? 4 + Math.floor(Math.random() * 2)
    : 2 + Math.floor(Math.random() * 2)
  );

  // rondaExpira es un marcador fijo ("caduca en la ronda N"), calculado una unica vez
  // al crear el contrato, en vez de un contador que hay que restar cada ronda: es la
  // version "carta impresa" de la caducidad, igual que el track de precios de mercado
  // sustituyo al calculo encadenado. gameState.rondaActual ya es la ronda en la que
  // aparece este contrato (avanzarRonda incrementa rondaActual antes de llamar a
  // avanzarContratos/crearContrato).
  const rondaExpira = esPermanente ? null : gameState.rondaActual + rondasIniciales;

  return {
    id: `contrato_${++contadorContratos}`,
    categoria,
    nombre: `${nombre} - ${variedades[grano].nombre}`,
    tipo: plantilla.tipo,
    grano,
    cantidadRequerida: plantilla.cantidad,
    pago,
    prestigio: plantilla.cantidad <= 2 ? 1 : (categoria === 'grandes' ? 3 + Math.floor(plantilla.cantidad / 4) : 2 + Math.floor(plantilla.cantidad / 3)),
    descripcion: `Contrato de ${plantilla.cantidad} saco${plantilla.cantidad > 1 ? 's' : ''} de ${obtenerNombreTipoCafe(plantilla.tipo, grano)}`,
    rondasIniciales,
    rondaExpira,  // null para permanentes, numero de ronda fijo para temporales
    esPermanente  // Flag para identificar contratos permanentes
  };
}

let contratosDisponibles = [];
let contratosCompletados = [];

// Exportar globalmente para acceso desde la red
window.contratosDisponibles = contratosDisponibles;
window.contratosCompletados = contratosCompletados;

// ===================================
// GENERAR CONTRATOS PARA LLENAR HUECOS
// ===================================
function generarContratos() {
  const conteoTemporales = contratosDisponibles.filter(c => !c.esPermanente).length;
  const conteoPermanentes = contratosDisponibles.filter(c => c.esPermanente).length;

  console.log(`📊 Estado actual: ${conteoTemporales} temporales, ${conteoPermanentes} permanentes`);

  // Generar contratos temporales faltantes respetando la cuota fija por categoría
  // (objetivosContratos: 2 pequeños + 2 medianos + 2 grandes = 6 total), en vez de
  // repartir ciclicamente sin mirar que categorias ya estan cubiertas.
  const temporalesFaltantes = CONTRATOS_TEMPORALES - conteoTemporales;
  if (temporalesFaltantes > 0) {
    console.log(`📝 Generando ${temporalesFaltantes} contratos temporales`);

    for (let i = 0; i < temporalesFaltantes; i++) {
      const conteoPorCategoria = { pequenos: 0, medianos: 0, grandes: 0 };
      contratosDisponibles
        .filter((c) => !c.esPermanente)
        .forEach((c) => { conteoPorCategoria[c.categoria]++; });

      // Categoria con mas hueco libre respecto a su cuota (empate -> orden fijo)
      const categoria = ['pequenos', 'medianos', 'grandes'].reduce((mejor, cat) => {
        const huecoCat = objetivosContratos[cat] - conteoPorCategoria[cat];
        const huecoMejor = objetivosContratos[mejor] - conteoPorCategoria[mejor];
        return huecoCat > huecoMejor ? cat : mejor;
      }, 'pequenos');

      const nuevoContrato = crearContrato(categoria, false);
      contratosDisponibles.push(nuevoContrato);
      console.log(`✅ Temporal creado: ${nuevoContrato.nombre} (caduca ronda ${nuevoContrato.rondaExpira})`);
    }
  }

  // Generar contratos permanentes faltantes (2 total)
  const permanentesFaltantes = CONTRATOS_PERMANENTES - conteoPermanentes;
  if (permanentesFaltantes > 0) {
    console.log(`📝 Generando ${permanentesFaltantes} contratos permanentes`);

    for (let i = 0; i < permanentesFaltantes; i++) {
      // Los permanentes suelen ser de categorías más altas
      const categoria = i === 0 ? 'medianos' : 'grandes';
      const nuevoContrato = crearContrato(categoria, true);
      contratosDisponibles.push(nuevoContrato);
      console.log(`✅ Permanente creado: ${nuevoContrato.nombre} (SIN LIMITE)`);
    }
  }

  console.log(`📦 Total contratos: ${contratosDisponibles.length}/${TOTAL_CONTRATOS_OBJETIVO}`);
}

// ===================================
// ASEGURAR CONTRATOS AL INICIO
// ===================================
async function asegurarContratosCompletos() {
  console.log("🔄 Verificando contratos iniciales...");
  
  if (contratosDisponibles.length < TOTAL_CONTRATOS_OBJETIVO) {
    console.log(`⚠️ Solo hay ${contratosDisponibles.length} contratos, generando hasta ${TOTAL_CONTRATOS_OBJETIVO}`);
    generarContratos();
  }
  
  actualizarUIContratos();
}

window.asegurarContratosCompletos = asegurarContratosCompletos;

// ===================================
// CUMPLIR CONTRATO
// ===================================

// Función de validación con alertas (solo para el iniciador)
async function confirmarCumplirContrato(contratoId) {
  const jugador = obtenerJugadorActual();
  const contrato = contratosDisponibles.find((c) => c.id === contratoId);

  if (!contrato) {
    await mostrarAlerta("Contrato no encontrado", 'error');
    return;
  }

  if (jugador.paRestantes < 1) {
    await mostrarAlerta("No tienes PA suficientes!", 'advertencia');
    return;
  }

  // Usamos la función de utilidad para obtener la clave exacta
  const inventarioKey = obtenerKeyInventario(contrato.tipo, contrato.grano);
  const stockDisponible = jugador.inventario[inventarioKey] || 0;

  if (stockDisponible < contrato.cantidadRequerida) {
    await mostrarAlerta(
      `Necesitas ${contrato.cantidadRequerida} sacos de ${obtenerNombreTipoCafe(contrato.tipo, contrato.grano)}. Solo tienes ${stockDisponible}.`,
      'advertencia'
    );
    return;
  }

  // Validaciones pasadas - ejecutar el contrato
  // Usar funcionesOriginales para evitar loop con el wrapper
  if (window.funcionesOriginales && window.funcionesOriginales.intentarCumplirContrato) {
    await window.funcionesOriginales.intentarCumplirContrato(contratoId);
  } else {
    await intentarCumplirContratoInterno(contratoId);
  }
}

// Función interna que ejecuta el cumplimiento (sin alertas, se llama desde la red o después de confirmar)
async function intentarCumplirContratoInterno(contratoId) {
  const jugador = obtenerJugadorActual();
  const contrato = contratosDisponibles.find((c) => c.id === contratoId);

  if (!contrato) {
    console.error('❌ Contrato no encontrado:', contratoId);
    return false;
  }

  // Usamos la función de utilidad para obtener la clave exacta
  const inventarioKey = obtenerKeyInventario(contrato.tipo, contrato.grano);

  // CUMPLIR CONTRATO
  jugador.inventario[inventarioKey] -= contrato.cantidadRequerida;
  jugador.dinero += contrato.pago;
  jugador.puntosVictoria += contrato.prestigio;
  jugador.contratosCompletados = (jugador.contratosCompletados || 0) + 1;

  // REPUTACION DE CLIENTES: avanza 1 casilla el carril de la categoria del contrato;
  // al llenar el carril se cobra el bono de fidelidad y el carril vuelve a 0.
  if (!jugador.reputacionClientes) {
    jugador.reputacionClientes = { pequenos: 0, medianos: 0, grandes: 0 };
  }
  jugador.reputacionClientes[contrato.categoria] = (jugador.reputacionClientes[contrato.categoria] || 0) + 1;
  if (jugador.reputacionClientes[contrato.categoria] >= reputacionConfig.casillasPorCarril) {
    const bonoFidelidad = reputacionConfig.bonoPorCategoria[contrato.categoria] || 0;
    jugador.dinero += bonoFidelidad;
    jugador.reputacionClientes[contrato.categoria] = 0;
    addLog(`⭐ Cliente fiel (${contrato.categoria}): +${bonoFidelidad}€ de bono de fidelidad`, 'ganancia');
  }

  // Al acceder a variedades, usamos directamente contrato.grano ('A', 'B' o 'E')
  const infoVariedad = variedades[contrato.grano];

  addLog(
    `✅ CONTRATO CUMPLIDO: "${contrato.nombre}" - ${contrato.cantidadRequerida} sacos de ${infoVariedad.nombre} - ${contrato.pago}€ (+${contrato.prestigio} PV)`,
    'ganancia'
  );

  contratosCompletados.push(contrato);

  actualizarIU();
  
  // Eliminar del array
  const index = contratosDisponibles.findIndex(c => c.id === contratoId);
  if (index >= 0) {
    contratosDisponibles.splice(index, 1);
    console.log(`✅ Contrato cumplido y eliminado. Quedan ${contratosDisponibles.length} contratos`);
  }
  
  // 1️⃣ Primero actualizar UI (desbloquea botones)
  actualizarIU();
  
  // 2️⃣ Aplicar animación a la tarjeta que ya existe
  const card = document.querySelector(`[data-contrato-id="${contratoId}"]`);
  if (card) {
    card.classList.add('contrato-desapareciendo');
    const boton = card.querySelector('button');
    if (boton) boton.setAttribute('disabled', 'disabled');

    // 3️⃣ DESPUÉS de la animación, actualizar contratos (sin bloquear)
    card.addEventListener("animationend", () => {
        card.remove();
    });
    setTimeout(() => {
      actualizarUIContratos();
    }, 2400); // Un poco más que la duración de la animación
  } else {
    // Si no hay tarjeta, actualizar inmediatamente
    actualizarUIContratos();
  }

  // Gastar PA y cambiar de turno automáticamente
  gastarPAyCambiarTurno(jugador, 1);
  return true;
}

// Función pública que delega a la interna (para el wrapper de red)
async function intentarCumplirContrato(contratoId) {
  return await intentarCumplirContratoInterno(contratoId);
}

// ===================================
// PROCESAMIENTO DE CAFÉ (recetas en lote fijo, ver game.js:procesos)
// ===================================
// cantidadForzada: sacos verdes a consumir (debe ser multiplo exacto de
// proceso.loteEntrada). Cada lote completo produce proceso.loteSalida sacos
// tostados; nunca hay fracciones de saco porque el ratio esta fijado en la carta.
async function procesarCafe(tipoGrano, tipoProceso, cantidadForzada = null) {
  const jugador = obtenerJugadorActual();
  const proceso = window.rules.getProcesosJugador(jugador, procesos)[tipoProceso];

  if (!proceso) {
    await mostrarAlerta(`Error: Proceso ${tipoProceso} no encontrado`, 'error');
    return false;
  }

  const tieneTostadora = jugador.activos.tostadoras && jugador.activos.tostadoras[tipoGrano];

  // Alquiler forzoso (oxigeno economico): si no tienes la tostadora pero el rival si,
  // puedes tostar pagando una tarifa fija por uso que cobra el dueño (no puede negarse).
  let idxRivalTostadora = -1;
  let tarifaAlquilerTostadora = 0;
  if (!tieneTostadora) {
    idxRivalTostadora = window.rules?.getRivalConInstalacion
      ? window.rules.getRivalConInstalacion(jugadores, gameState.jugadorActual, 'tostadora', tipoGrano)
      : -1;
    if (idxRivalTostadora === -1) {
      await mostrarAlerta(
        `Necesitas comprar la tostadora de ${variedades[tipoGrano].nombre} antes de procesar (ni tú ni el rival la tenéis).`,
        'info'
      );
      return false;
    }
    tarifaAlquilerTostadora = window.alquilerConfig?.tostadora?.[tipoGrano]?.[tipoProceso] || 0;
  }

  if (jugador.paRestantes < proceso.paRequeridos) {
    await mostrarAlerta("No tienes PA suficientes!", 'advertencia');
    return false;
  }

  const inventarioVerdeKey = `verde_${tipoGrano}`;
  const stockVerde = jugador.inventario[inventarioVerdeKey] || 0;

  if (stockVerde === 0) {
    await mostrarAlerta(
      `No tienes grano verde ${variedades[tipoGrano].nombre} para procesar`,
      'info'
    );
    return false;
  }

  const loteEntrada = proceso.loteEntrada || 1;
  const capacidad = window.rules?.getProcessingCapacity
    ? window.rules.getProcessingCapacity(proceso, stockVerde)
    : Math.min(Math.floor(stockVerde / loteEntrada), proceso.lotesMaximos ?? Infinity) * loteEntrada;

  if (capacidad < loteEntrada) {
    await mostrarAlerta(
      `Necesitas al menos ${loteEntrada} sacos verdes de ${variedades[tipoGrano].nombre} para un lote de ${proceso.nombre}.`,
      'info'
    );
    return false;
  }

  let cantidad = cantidadForzada;

  if (cantidad === null || Number.isNaN(parseInt(cantidad, 10))) {
    const lotesMaximos = capacidad / loteEntrada;
    const lotesElegidos = parseInt(prompt(`¿Cuántos lotes procesar? (1-${lotesMaximos}, ${loteEntrada} sacos verdes cada uno):`, 1), 10);
    cantidad = lotesElegidos * loteEntrada;
  }

  cantidad = parseInt(cantidad, 10);

  if (!cantidad || cantidad < loteEntrada || cantidad > capacidad || cantidad % loteEntrada !== 0) {
    await mostrarAlerta("Cantidad no válida: debe ser un múltiplo del tamaño de lote", 'error');
    return false;
  }

  const lotes = cantidad / loteEntrada;
  // Descuento fijo del Centro de Procesamiento (loseta de infraestructura), si esta
  // construido: -N€/saco procesado, con suelo en 0 (nunca coste negativo). El delta
  // del Taller (centro_plus) lo dobla via rules.getInfraTipoConfig.
  const descuentoCentro = tieneLoseta(jugador, 'CENTRO_PROCESAMIENTO')
    ? (window.rules.getInfraTipoConfig(jugador, 'CENTRO_PROCESAMIENTO', infraestructuraConfig.tipos.CENTRO_PROCESAMIENTO).descuentoProcesadoPorSaco || 0) * cantidad
    : 0;
  const costeProcesado = Math.max(0, (cantidad * proceso.costeProcesado) - descuentoCentro);
  const costeTotal = costeProcesado + tarifaAlquilerTostadora;

  if (jugador.dinero < costeTotal) {
    await mostrarAlerta(`No tienes suficiente dinero. Necesitas ${costeTotal}€`, 'error');
    return false;
  }

  jugador.dinero -= costeTotal;
  jugador.inventario[inventarioVerdeKey] -= cantidad;
  if (idxRivalTostadora !== -1 && tarifaAlquilerTostadora > 0) {
    jugadores[idxRivalTostadora].dinero += tarifaAlquilerTostadora;
    addLog(`🔧 Alquilas la tostadora de ${jugadores[idxRivalTostadora].nombre}: le pagas ${tarifaAlquilerTostadora}€ por el uso.`, 'gasto');
    addLog(`Cobra ${tarifaAlquilerTostadora}€ por el uso de su tostadora de ${variedades[tipoGrano].nombre}.`, 'ganancia', null, idxRivalTostadora);
  }

  // Produccion final: ratio de la receta + penalizacion del evento Huelga (mitigada
  // por la defensa del Taller). Antes usaba getProcessingOutput directo -> la Huelga
  // solo afectaba al texto del modal, no al procesado real (bug corregido).
  const produccionSacos = window.obtenerProduccionProcesada
    ? window.obtenerProduccionProcesada(proceso, cantidad, tipoProceso, jugador)
    : (window.rules?.getProcessingOutput
        ? window.rules.getProcessingOutput(proceso, cantidad)
        : lotes * (proceso.loteSalida ?? loteEntrada));

  const baseKey = tipoProceso === 'TOSTADO_ARTESANAL' ? 'tostado_artesanal' : 'tostado_industrial';
  const inventarioProcesadoKey = `${baseKey}_${tipoGrano}`;

  if (!jugador.inventario[inventarioProcesadoKey]) {
    jugador.inventario[inventarioProcesadoKey] = 0;
  }

  jugador.inventario[inventarioProcesadoKey] += produccionSacos;

  const etiquetaProceso = tipoProceso === 'TOSTADO_ARTESANAL' ? 'Café Premium' : 'Café Comercial';

  addLog(
    `☕ Procesando ${lotes} lote${lotes > 1 ? 's' : ''} (${cantidad} sacos) de ${variedades[tipoGrano].nombre} (${proceso.nombre}) - Coste: ${costeTotal}€`,
    'gasto'
  );

  addLog(
    `✅ Procesado completado: +${produccionSacos} sacos de ${variedades[tipoGrano].nombre} ${etiquetaProceso}`,
    'ganancia'
  );

  actualizarIU();
  gastarPAyCambiarTurno(jugador, 1);
  return true;
}

// ===================================
// GENERACIÓN DE IMAGEN PARA CONTRATOS
// ===================================
/**
 * Genera el nombre de archivo de imagen para un contrato basado en:
 * - Nombre del negocio (ej: "Boutique Local" -> "boutique.local")
 * - Variedad de café (A/B/E -> robusta/arabica/geisha)
 * - Tipo de procesado (verde/tostado_artesanal/tostado_industrial -> verde/premium/comercial)
 *
 * Formato: public/{negocio}.{variedad}.{procesado}.png
 * Ejemplo: public/boutique.local.arabica.premium.png
 */
function generarImagenContrato(contrato) {
  // 1. Extraer solo el nombre del negocio (antes del " - ")
  // Ejemplo: "Boutique Local - Arábica" -> "Boutique Local"
  const nombreCompleto = contrato.nombre;
  const nombreNegocio = nombreCompleto.split(' - ')[0] // Separar por " - " y tomar la primera parte
    .toLowerCase()
    .replace(/\s+/g, '.') // Reemplazar espacios con puntos
    .normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // Eliminar acentos

  // 2. Convertir código de variedad a nombre
  const mapaVariedades = {
    'A': 'robusta',
    'B': 'arabica',
    'E': 'geisha'
  };
  const nombreVariedad = mapaVariedades[contrato.grano] || 'robusta';

  // 3. Convertir tipo de procesado
  let tipoProcesado = 'verde';
  if (contrato.tipo === 'tostado_artesanal') {
    tipoProcesado = 'premium';
  } else if (contrato.tipo === 'tostado_industrial') {
    tipoProcesado = 'comercial';
  }

  // 4. Construir nombre de archivo
  const nombreArchivo = `public/${nombreNegocio}.${nombreVariedad}.${tipoProcesado}.png`;

  // 5. Lista de imágenes conocidas (actualizar cuando se añadan más)
  const imagenesDisponibles = [
    'public/boutique.local.arabica.premium.png',
    'public/boutique.local.robusta.premium.png',
    'public/distribuidor.local.arabica.verde.png',
    'public/distribuidor.local.robusta.verde.png',
    'public/mercado.local.arabica.verde.png',
    'public/mercado.local.geisha.verde.png',
    'public/mercado.local.robusta.verde.png'
  ];

  // 6. Debug: mostrar qué archivo se está buscando
  console.log(`🖼️ Buscando imagen para "${nombreCompleto}"`);
  console.log(`   Negocio: "${nombreNegocio}", Variedad: "${nombreVariedad}", Procesado: "${tipoProcesado}"`);
  console.log(`   Archivo generado: "${nombreArchivo}"`);
  console.log(`   ¿Existe? ${imagenesDisponibles.includes(nombreArchivo)}`);

  // 7. Verificar si la imagen existe en la lista
  if (imagenesDisponibles.includes(nombreArchivo)) {
    console.log(`   ✅ Imagen encontrada!`);
    return nombreArchivo;
  }

  // Si no existe, retornar null (no se aplicará imagen de fondo)
  console.log(`   ❌ Imagen no encontrada`);
  return null;
}

// ===================================
// ACTUALIZACIÓN DE UI DE CONTRATOS
// ===================================
function actualizarUIContratos() {
  const contenedor = document.getElementById('contratos-listado');
  if (!contenedor) {
    console.warn("⚠️ No se encontró el elemento contratos-listado");
    return;
  }
  
  let html = '<h3>📋 Contratos Disponibles</h3>';
  
  const huecosPendientes = Math.max(0, TOTAL_CONTRATOS_OBJETIVO - contratosDisponibles.length);

  if (huecosPendientes > 0) {
    const mensajePlural = huecosPendientes === 1 ? 'contrato se' : 'contratos se';
    const verbo = huecosPendientes === 1 ? 'repondrá' : 'repondrán';
    html += `
      <div class="contrato-alerta">
        <strong>⏳ Reposición en cola</strong><br>
        <small>${huecosPendientes} ${mensajePlural} ${verbo} al comenzar la siguiente ronda.</small>
      </div>
    `;
  }

  if (contratosDisponibles.length === 0) {
    html += '<p style="color: #999;">No hay contratos disponibles esta ronda.</p>';
  } else {
    contratosDisponibles.forEach((contrato) => {
      const nombreCafe = obtenerNombreTipoCafe(contrato.tipo, contrato.grano);
      const colorTipo = contrato.tipo === 'verde' ? '#ffc107' : '#8B4513';
      
      // Texto de expiración según tipo de contrato: la caducidad es un marcador de
      // ronda fijo impreso en la carta (rondaExpira), no un contador que hay que
      // restar mentalmente cada vez.
      let expiraTexto = '';
      if (contrato.esPermanente) {
        expiraTexto = `♾️ <strong style="color: #27ae60;">CONTRATO PERMANENTE</strong> - Sin límite de tiempo`;
      } else if (contrato.rondaExpira === gameState.rondaActual) {
        expiraTexto = `⏰ Caduca: Ronda ${contrato.rondaExpira}. <strong style="color: #e74c3c;">Expira esta ronda</strong>.`;
      } else {
        expiraTexto = `⏰ Caduca: Ronda ${contrato.rondaExpira}.`;
      }
      
      // Generar nombre de archivo de imagen basado en nombre del contrato, variedad y tipo
      const imagenFondo = generarImagenContrato(contrato);

      html += `
        <div class="contrato-card ${imagenFondo ? 'contrato-con-fondo' : ''}" data-contrato-id="${contrato.id}" style="border-left: 4px solid ${colorTipo}; ${imagenFondo ? `background-image: url(${imagenFondo});` : ''}">
          <div class="contrato-contenido">
            <strong>${contrato.nombre}</strong><br>
            <small>${contrato.descripcion}</small><br>
            📦 Requiere: ${contrato.cantidadRequerida} sacos de ${nombreCafe}<br>
            💰 Pago: <span style="color: #27ae60; font-weight: bold;">${contrato.pago}€</span>
            ${contrato.prestigio > 0 ? ` | ⭐ +${contrato.prestigio} PV` : ''}<br>
            ${expiraTexto}<br>
            <button class="btn-accion" onclick="intentarCumplirContrato('${contrato.id}')" style="margin-top: 8px;">
              Cumplir Contrato (1 PA)
            </button>
          </div>
        </div>
      `;
    });
  }

  // Placeholders para contratos que se repondrán
  for (let i = 0; i < huecosPendientes; i++) {
    html += `
      <div class="contrato-card contrato-placeholder">
        <strong>📦 Contrato pendiente</strong><br>
        <small>Se repondrá al comenzar la siguiente ronda.</small>
      </div>
    `;
  }
  
  contenedor.innerHTML = html;
}

function aplicarAnimacionSalidaContrato(contratoId) {
  const card = document.querySelector(`[data-contrato-id="${contratoId}"]`);
  if (!card) return false;
  if (card.classList.contains('contrato-desapareciendo')) return true;
  card.classList.add('contrato-desapareciendo');
  const boton = card.querySelector('button');
  if (boton) boton.setAttribute('disabled', 'disabled');
  return true;
}

// ===================================
// FUNCIONES DE UTILIDAD
// ===================================

// Función para construir la clave del inventario de forma consistente
function obtenerKeyInventario(tipo, grano) {
  // tipo puede ser: 'verde', 'tostado_artesanal' o 'tostado_industrial'
  // grano puede ser: 'A', 'B' o 'E'
  return `${tipo}_${grano}`;
}

function obtenerNombreTipoCafe(tipo, grano) {
  const base = variedades[grano].nombre;
  if (tipo === 'verde') return `${base} Verde`;
  if (tipo === 'tostado_artesanal') return `${base} Café Premium`;
  if (tipo === 'tostado_industrial') return `${base} Café Comercial`;
  return base;
}

// ===================================
// AVANZAR CONTRATOS (se llama al inicio de cada ronda)
// ===================================
async function avanzarContratos() {
  console.log("\n🔄 ========== AVANZAR CONTRATOS ==========");
  console.log(`📦 Contratos al inicio: ${contratosDisponibles.length}`);

  const contratosExpirados = [];

  // Un contrato temporal expira al llegar a su rondaExpira (marcador fijo calculado
  // una vez en crearContrato), no por un contador que se resta cada ronda.
  contratosDisponibles.forEach((contrato) => {
    if (contrato.esPermanente) {
      console.log(`♾️ "${contrato.nombre}": PERMANENTE (sin límite)`);
    } else {
      const rondasRestantes = contrato.rondaExpira - gameState.rondaActual;
      console.log(`⏳ "${contrato.nombre}": caduca ronda ${contrato.rondaExpira} (${rondasRestantes} rondas restantes)`);

      if (gameState.rondaActual >= contrato.rondaExpira) {
        contratosExpirados.push(contrato);
      }
    }
  });

  // Eliminar los que llegaron a su rondaExpira (solo temporales)
  if (contratosExpirados.length > 0) {
    console.log(`❌ Expirando ${contratosExpirados.length} contrato(s) temporal(es)`);

    const contratosFiltrados = contratosDisponibles.filter(
      (c) => c.esPermanente || gameState.rondaActual < c.rondaExpira
    );

    // Actualizar array in-place para mantener referencia
    contratosDisponibles.length = 0;
    contratosDisponibles.push(...contratosFiltrados);
    window.contratosDisponibles = contratosDisponibles;

    const nombresExpirados = contratosExpirados.map(c => c.nombre).join(", ");
    addLog(`❌ Contratos temporales expirados: ${nombresExpirados}`, 'alerta', null, null);
  }

  console.log(`📦 Contratos después de expirar: ${contratosDisponibles.length}`);

  // REPONER contratos hasta llegar al objetivo
  generarContratos();
  
  console.log(`📦 Contratos después de generar: ${contratosDisponibles.length}`);
  console.log("========================================\n");
  
  actualizarUIContratos();
}

// Exportar funciones
window.intentarCumplirContrato = intentarCumplirContrato;
window.confirmarCumplirContrato = confirmarCumplirContrato;
window.avanzarContratos = avanzarContratos;
window.generarContratos = generarContratos;
window.obtenerKeyInventario = obtenerKeyInventario; // Función de utilidad para consistencia
