# Changelog

## 2026-09-04 (sesion 1)

### Resumen
Dos tandas de recalibracion economica sobre las Fases B/C/D. Primero se arreglaron los
contratos (Robusta tostado pagaba menos que producirlo, Geisha era una tarea titanica) y
se cambio la condicion de victoria (fuera los 20 PV, gana quien mas dinero). Despues, al
detectar que con solo 24 PA en toda la partida "o cumples contratos rapido o te vuela la
pasta", se metieron varias palancas de oxigeno: venta y prestamo sin coste de PA, renta
pasiva de la Cafeteria, y alquiler forzoso de las instalaciones del rival.

### Tanda 1 -- Recalibracion de contratos + victoria por dinero
Archivos: `game.js`, `rules.js`, `actions.js`, `bot.js`, `index.html`, `styles.css`,
`network-integration.js`, `network-actions-wrapper.js`, `tests/*`

- **Geisha jugable**: `costePlantacion 3000->2000`, `tiempoCrecimiento 4->3`,
  `produccionSacos 1->2` (coste/saco 3000€ -> **1000€**, producir 5 = 3 plantaciones =
  6000€, cerrable en 8 rondas). `precioVentaEmergencia 400->300`, `costeAlmacenamiento
  50->40`. Tramos de oferta de Geisha `[2,4,6]->[3,6,9]` (fuente unica
  `OFFER_TRAMOS_POR_VARIEDAD` en `rules.js`, mas la copia de `actions.js`), track de
  mercado recalculado.
- **Regla de pago de contratos documentada** (`game.js`): `pago = coste_saco(grano,tipo)
  * cantidad * 2 + 300 * PV`, en multiplos de 50. Tabla de los 12 contratos reescrita:
  "Cafeteria Premium - Robusta" 350€ -> **1600€**, "Mercado Local - Geisha" 5500€ ->
  **10600€**, maximo 30000€ (antes 43700€). Invariantes: Geisha>Arabica>Robusta,
  tostado>verde, mas cantidad = mas pago, margen (pago-coste) >= 0.
- **Victoria por dinero**: `evaluateGameEnd` reescrito -> la partida acaba **siempre al
  acabar la ronda 8** (fuera `objetivoPV: 20` y la "victoria doble" instantanea).
  `determineWinner`: dinero -> contratos cumplidos -> valor de liquidacion de inventario
  (`getInventoryValue`, nuevo). Los PV siguen visibles como "prestigio" pero son solo
  informativos. Modal de fin con el dinero destacado. El bot deja de puntuar el prestigio
  al decidir contratos.
- **Venta de cafe tostado al mercado**: `getPrecioVentaMercado` (nuevo, `rules.js`) ->
  verde al precio de mercado tal cual, tostado a `verde * MULT_VENTA_TOSTADO (1.3)` (red
  de seguridad, siempre peor que un contrato). `validateAction VENDER` acepta `categoria`
  (retrocompatible, default 'verde'). Modal de venta con `<select>` Verde/Premium/Comercial.
  El bono de Cafeteria y el de pais aplican **solo al verde**.
- **Bonos de reputacion recalibrados** (`reputacionConfig.bonoPorCategoria`): 450/2750/4900
  -> **900/4100/6650€** (media de los pagos nuevos por categoria sin contar Geisha).

### Tanda 2 -- Oxigeno economico
Archivos: `game.js`, `rules.js`, `actions.js`, `contratos.js`, `bot.js`, `bot-runner.js`,
`index.html`, `styles.css`, `sync.js`, `network-integration.js`,
`network-actions-wrapper.js`, `tests/economia.test.js` (+resto de `tests/*`)

- **Dinero inicial 5000€ -> 6000€** (colchon de arranque).
- **1a venta al mercado del turno GRATIS (0 PA)**: `VENTA_GRATIS_POR_TURNO = 1` en
  `game.js`, contador `jugador.ventasGratisUsadas` (reset en `cambiarTurno` /
  `iniciarRonda`). Liquidar inventario deja de competir con producir. Patron nuevo: la
  accion 0-PA **no** llama `gastarPAyCambiarTurno` -> el jugador sigue en su turno.
  `validateAction` exceptua esta venta del guard de PA (como `INICIAR_RONDA`).
- **Prestamo de emergencia**: `prestamoConfig = { importe: 3000, devolucion: 3600 }`.
  Accion `PEDIR_PRESTAMO` (0 PA, una vez por partida): +3000€ ya, -3600€ (interes 20%) al
  final de la ronda 8 **antes** de decidir ganador (`rules.liquidarPrestamos`, llamado en
  `finalizarPartida`; idempotente via `jugador.prestamoLiquidado`). Boton
  `#btn-pedir-prestamo` en el panel de jugador. `prestamoTomado` entra en el checksum de
  `sync.js`.
- **Renta pasiva de la Cafeteria**: `infraestructuraConfig.tipos.CAFETERIA.rentaPorRonda =
  500`. `cobrarRentaCafeteria(jugador)` en `iniciarRonda` (rondas >=2, como la tarifa de
  almacen) -> +500€/ronda automaticos, amortiza los 8000€ en ~4 rondas. La mejora
  `cafeteria_plus` del Taller NO dobla la renta.
- **Alquiler forzoso de instalaciones del rival** (`alquilerConfig = { tostadora: 250,
  cafeteria: 150 }`): sin negociacion, el dueño no puede negarse ni fijar precio.
  - *Tostadora*: si no tienes la de una variedad pero el rival si, `PROCESAR_CAFE` es
    legal pagando la tarifa fija, que va integra al dueño (`procesarCafe` en
    `contratos.js`, `validateAction PROCESAR_CAFE` en `rules.js`).
  - *Cafeteria*: al vender **verde** sin Cafeteria propia pero con el rival teniendola,
    cobras el bono base por saco (15€) y le pagas 150€ de tarifa (`ejecutarVenta`).
  - Helper `rules.getRivalConInstalacion(players, playerIndex, instalacion, variety)`.
- **Bot** (`bot.js` + `bot-runner.js`): `candidatasPedirPrestamo` (solo si no lo ha
  tomado); `candidatasVender` marca `ventaGratis`; `candidatasProcesarCafe` genera
  candidatas con la tostadora del rival (coste + tarifa). Scoring: el bot solo pide
  prestamo si va corto de caja (<1500€), y prioriza la venta gratis con 0 PA. El bucle de
  `bot-runner` gestiona las acciones 0-PA con salvaguarda anti-bucle (max 2 seguidas).
- **Tests**: `tests/economia.test.js` +4 (interes del prestamo, amortizacion de la renta,
  suma cero del alquiler). `rules.test.js` +9, `network-rules.test.js` +3, `bot.test.js`
  +5, `run-tests.js` +3, `e2e/game.spec.js` +7 (prestamo, venta gratis, renta, alquiler,
  liquidacion al final de la ronda 8). Total: 128 unit + 18 run-tests + 13 E2E en verde.

## 2026-09-03 (sesion 2)

### Resumen
Fases B, C y D del sistema de Laboratorio / Talleres / Cafe Mezcla (ideas #11-#12 de Chemi), sobre la infraestructura base de la Fase A (sesion 1). Ahora son mecanicas jugables: dos losetas nuevas en el grid 3x3 (Laboratorio y Taller) que desbloquean acciones de mejora permanente, y un 4o tipo de cafe (Blend). De paso se corrige un bug preexistente del evento Huelga.

### Fase B -- Laboratorio + INVESTIGAR_VARIEDAD
Archivos principales: `game.js`, `rules.js`, `actions.js`, `index.html`, `styles.css`, `bot.js`, `network-integration.js`, `network-actions-wrapper.js`

- Loseta **LABORATORIO** (5000€) en `infraestructuraConfig.tipos`. Sin efecto pasivo: habilita la accion `INVESTIGAR_VARIEDAD`.
- `investigacionVariedadesConfig` en `game.js`: 5 mejoras repetibles (1200€ + 1 PA c/u), cada una un "carta" con `{variedad, campo, delta}`: +1 saco Robusta / +1 saco Arabica / -400€ plantar Geisha / Arabica 1 ronda menos (`unico`) / +10€ venta Robusta. Los deltas se acumulan en `jugador.mejoras.variedades` y `rules.getVariedadesJugador` los SUMA encima de base+pais (nunca reemplaza). El snapshot de produccion se toma al plantar, asi que una mejora investigada despues solo afecta a plantaciones futuras -- el log del modal lo dice.
- `case 'INVESTIGAR_VARIEDAD'` en `validateAction`: requiere `LABORATORIO` en el grid, dinero (`mejora.coste` si lo define, si no `cfg.coste`), y rechaza mejoras `unico` ya hechas.
- `actions.js` seccion "E4": `investigarVariedad` (interna, patron `comprarSilo`), `abrirModalInvestigacion` / `renderModalInvestigacion` / `confirmarInvestigarVariedad`. `renderModalInfraestructura` nueva -> el modal de construccion se genera desde `infraestructuraConfig` (Laboratorio/Taller aparecen sin tocar el HTML, antes tenia 3 botones hardcoded). Botones `#btn-investigar` habilitado en `actualizarIU`.
- Bot: `candidatasInvestigarVariedad`; scoring nivel 5 = `2000 + bonus` por campo (por encima de plantar/vender, por debajo de contratos/procesar); nivel 4 en `-Infinity`.

### Fase C -- Taller + MEJORAR_INFRAESTRUCTURA (y fix del bug de Huelga)
Archivos principales: `game.js`, `rules.js`, `actions.js`, `contratos.js`, `index.html`, `styles.css`, `bot.js`, `network-*.js`

- Loseta **TALLER** (5000€). Habilita `MEJORAR_INFRAESTRUCTURA`.
- `mejorasInfraestructuraConfig` en `game.js`: 10 mejoras en 4 familias con `efecto` = arbol de deltas que se suma en `jugador.mejoras`:
  - **silos**: `silo_capacidad` (+3 sacos/silo, repetible), `silo_limite` (+1 al max de silos, `maxVeces: 3` -> tope 8).
  - **tostadoras**: compra -300€ cada tostadora (`unico`); tostado industrial 9->10 por lote; tostado artesanal -10€/saco.
  - **losetas**: `cafeteria_plus` / `centro_plus` / `almacen_plus` (1800€, `requiereLoseta` la base) doblan el efecto de la loseta ya construida.
  - **eventos**: `def_plagas` (Plagas -2->-1), `def_huelga` (Huelga -5->-3).
- Helpers nuevos en `rules.js`: `getCapacidadPorSilo`, `getLimiteSilos`, `getInfraTipoConfig` (deltas del Taller sobre el campo de efecto de una loseta), `getEventoEfectoMitigado` (reduce un efecto de evento negativo sin volverlo positivo). `case 'MEJORAR_INFRAESTRUCTURA'` en `validateAction` (TALLER, `requiereLoseta`, `unico`/`maxVeces`, dinero).
- `case 'COMPRAR_SILO'` ahora usa el limite efectivo; `recalcularCapacidadAlmacenamiento` / `ejecutarVenta` / `procesarCafe` usan `getInfraTipoConfig` para el bono/descuento de la loseta.
- **Bug de Huelga corregido:** `procesarCafe` (`contratos.js`) usaba `getProcessingOutput` directo, asi que el evento Huelga (`rendimientoIndustrialBonus: -5`) solo afectaba al texto del modal, no al procesado real. Ahora llama a `obtenerProduccionProcesada` (movida a `window`, con 4o parametro `jugador` para la mitigacion). `obtenerBonusProduccion` / `obtenerBonusRendimientoIndustrial` (`actions.js`) refactorizadas para recibir `jugador` y aplicar la defensa del Taller via `rules.getEventoEfectoMitigado`.
- `actions.js` seccion "E5": `mejorarInfraestructura`, `aplicarEfectoMejora` (recorre el arbol de `efecto` y suma cada delta hoja), modal agrupado por familia (`renderModalTaller`). Bot: `candidatasMejorarInfraestructura`, scoring nivel 5 por familia.

### Fase D -- Cafe Mezcla "Blend"
Archivos principales: `game.js`, `rules.js`, `actions.js`, `index.html`, `styles.css`, `bot.js`, `network-*.js`, `tests/e2e/game.spec.js`

- Constante `BLEND = 'M'` y entrada en `variedades`: no cultivable (`costePlantacion: null`), `precioVentaEmergencia: 260` (entre Arabica y Geisha), `costeAlmacenamiento: 35`.
- **Refactor de los tramos de oferta**: estaban hardcoded literalmente en 4 funciones de `rules.js` (`{A:[4,8,14], B:[3,6,10], E:[2,4,6]}`). Ahora fuente unica `OFFER_TRAMOS_POR_VARIEDAD` (helper `getTramosOferta`), con `M` = tramos de Arabica y `default` para variedades no listadas. `MARKET_TRACK_CASILLAS` gana la fila `M` (8 casillas, basePrice 260).
- Receta `BLEND_CASA` en `procesos`: `esBlend: true`, `granosEntrada: {A: 2, B: 1}`, `loteSalida: 3` (mezclar NO pierde masa, 3->3), `costeProcesado: 20`. Es una **accion propia** (`MEZCLAR_BLEND` / `mezclarBlend`), NO pasa por `procesarCafe` -- por eso `granosEntrada` con varios granos y salida distinta no rompen ningun supuesto.
- Solo `verde_M` como clave de inventario nueva (x2 jugadores). El blend no se tuesta en esta version. `pagarMantenimiento` lo cuenta en el exceso de almacen automaticamente (`for..in` + `startsWith('verde_')`).
- Desbloqueo: mejora `desarrollar_blend` (2000€, `efecto: 'blend'`) en `investigacionVariedadesConfig` -> pone `jugador.mejoras.blendDesbloqueado = true`. `blendDisponible(jugador)` = loseta LABORATORIO + blend desbloqueado.
- `case 'MEZCLAR_BLEND'` en `validateAction` (LABORATORIO, `blendDesbloqueado`, lotes entero > 0, stock de cada grano, dinero). `case 'PLANTAR'` ahora rechaza variedades con `costePlantacion == null`.
- UI: fila "Blend" en las 2 tablas de inventario (solo columna Verde), boton "Vender Blend", tarjeta "Blend de la Casa" en el panel de procesamiento, `#modalBlend` (receta + lotes + coste). `recalcularPreciosMercado` / `actualizarPanelMercado` iteran `[ROBUSTA, ARABICA, GEISHA, BLEND]`.
- Bot: `candidatasMezclarBlend` (1 candidata con lotes maximos); `candidatasPlantar` filtra las no cultivables; `candidatasProcesarCafe` filtra `esBlend`. Scoring nivel 5 solo si el precio del Blend supera el coste de mezcla por saco.

### Verificacion realizada

- `npm test` (`tests/run-tests.js`): 15/15 ok
- `node --test tests/rules.test.js tests/network-rules.test.js tests/bot.test.js tests/sync.test.js`: 97/97 ok (31 tests nuevos de las 3 fases: deltas de mejoras encima de pais, pisos, INVESTIGAR_VARIEDAD, MEJORAR_INFRAESTRUCTURA por familia/requiereLoseta/maxVeces, `getCapacidadPorSilo`/`getLimiteSilos`/`getInfraTipoConfig`/`getEventoEfectoMitigado`, tramos de oferta unicos + `default`, `getMarketTrack` de M, MEZCLAR_BLEND, PLANTAR rechaza BLEND, bot no planta/procesa/mezcla el blend indebidamente)
- `npx playwright test`: 3/3 ok (el test de mercado ahora comprueba tambien `#precio-mercado-M`)
- Verificacion en navegador real (Playwright, borrada tras pasar): investigar aplica el delta y afecta a cosechas futuras; la mejora unica se rechaza al segundo intento; mejora de silos sube la capacidad al instante y el limite de silos hasta 8 (con maxVeces); **el bug de Huelga: 1 lote industrial da 9 sacos, con Huelga 4, con def_huelga 6**; `cafeteria_plus` dobla el bono; `def_plagas` mitiga -2 a -1 en la cosecha; el Blend aparece en el mercado con precio y track propios; mezclar consume 2A+1B y produce 3M sin perder masa (coste 60€/lote); sin desbloquear el blend no hace nada; `verde_M` cuenta para Don Miguel a 35€/saco; CONSTRUIR_LOSETA('LABORATORIO') + INVESTIGAR_VARIEDAD se sincronizan host->cliente

## 2026-09-03 (sesion 1)

### Resumen
Cuatro bloques de trabajo en la misma sesion de retomada del proyecto: (1) la seleccion de pais pasa de dos `<select>` de texto a un modal con las banderas de los 8 paises y hover con bonus + lore; (2) el evento de ronda deja de ser determinista y se baraja como un mazo de cartas con semilla de partida; (3) rediseno completo del layout de la UI para que quepa la informacion sin scroll infinito; (4) Fase A del sistema de Laboratorio/Talleres/Cafe Mezcla (ideas #11-#12 de Chemi) -- solo la infraestructura base, sin mecanicas nuevas jugables todavia.

### Seleccion de pais como modal de banderas
Archivos principales: `game.js`, `index.html`, `actions.js`, `styles.css`, `public/flag_*.png`

- Los dos `<select>` de "Elige tablero de pais" se sustituyen por dos botones que abren `#modalPais`, un modal con las 8 banderas en cuadricula (`public/flag_brasil.png` ... `flag_honduras.png`, 8 archivos nuevos).
- `paisesConfig` en `game.js` gana tres campos por pais: `bandera` (nombre del PNG), `bonusTexto` (resumen corto del override, p.ej. "Robusta: plantar 500€ → 400€") y `lore` (1-2 lineas de historia cafetera real, resumidas de `2026_07_20_PAISES_LORE.md`). Una sola fuente de verdad -- la UI lee de aqui, no hay objeto de textos aparte.
- Al pasar el raton por una bandera, un **panel de detalle fijo** bajo la cuadricula (`#modalPaisDetalle`) muestra nombre + bonus (verde) + lore. Empezo como tooltip flotante pero se cambio a panel fijo tras revision: el tooltip se recortaba contra el borde del modal y tapaba otras banderas.
- El pais que ya eligio el otro jugador aparece atenuado y bloqueado ("Ya elegido por el otro jugador"). Boton "Aleatorio" dentro del modal.
- `abrirModalPais`/`cerrarModalPais`/`elegirPais`/`mostrarDetallePais` en `actions.js`; estado en `seleccionPaisJugador` (indexado por numero de jugador). `asignarPaisesJugadores` ya no lee los `<select>` sino este estado.
- El resumen de jugadores (`actualizarResumenJugadores`) y el badge de pais del panel muestran bandera + nombre + bonus.

### Evento de ronda como mazo barajado
Archivos principales: `game.js`, `actions.js`

- **Bug corregido:** el evento de ronda se elegia con `obtenerIndiceDeterministico(rondaActual + jugadorInicial*7)` -- una funcion determinista que en la ronda 1 (jugadorInicial 0) **siempre** daba Festival, y hacia toda la secuencia de eventos predecible entre partidas.
- Nuevo `gameState.mazoEventos` / `eventoIndice` / `semillaPartida`. Al empezar la partida se genera una semilla aleatoria y se **baraja un mazo de 10 cartas** (2 copias de cada uno de los 5 eventos) con Fisher-Yates sembrado (`crearPRNG`, LCG). Cada ronda saca la siguiente carta; al agotarse el mazo se re-baraja.
- Determinista dentro de una partida: en online el host fija `semillaPartida` y el mazo + puntero viajan al cliente dentro de `gameState` por el `state-sync` que ya existe -- sin tocar la capa de red. Partidas viejas / tests sin mazo: se auto-baraja con `Date.now()`.
- `barajarMazoEventos` y `seleccionarEventoRonda` reescritas y exportadas a `window`.

### Rediseno del layout de la UI
Archivos principales: `index.html`, `styles.css`, `actions.js`, `ui-enhancements.js`

- La rejilla de 3 columnas scrollables (`.contenedor-principal`) se sustituye por `.app-shell` = **cockpit horizontal full-width + cuerpo de 3 columnas con altura acotada** (`height: calc(100vh - 40px)`, cada columna con scroll propio). Se elimina `html,body{min-height:800px}`.
- **Cockpit:** ronda + botones de ronda + marca, evento activo compacto, y el resumen de los 2 jugadores (movido desde la columna de contratos).
- **Cuerpo:** columna `jugador` (solo el jugador activo) + columna `datos` (inventarios + parcelas + log) + columna `contratos` (solo `#contratos-listado`).
- **Inventarios → tabla compacta 3x3** (`.tabla-inv`): filas Robusta/Arabica/Geisha x columnas Verde/Premium/Comercial, conservando todos los ids `#inv-*` para no tocar la logica de `actualizarIU`. De ~260px de alto a ~130px.
- **Panel de jugador con secciones `<details>` colapsables** (`.panel-seccion`): Mercado (abierto por defecto), Procesamiento, Almacenamiento, Infraestructura (cerrados), Reputacion/Parcelas/Eventos (abiertos). Persistencia del estado abierto/cerrado en `localStorage` (`cafetopia:secciones`, con try/catch) via IIFE `persistirSecciones()` en `ui-enhancements.js`. En pantallas <900px todo cerrado salvo cultivo/venta.
- El indicador de turno pasa de franja gorda con estilos inline a badge `.turno-badge`; stats del jugador en barra compacta `.stats-barra`.
- `#modalPais` sacado de dentro de `.tablero` (era `position:fixed` anidado, funcionaba por casualidad) -> hermano de `.app-shell`.
- ~12 sitios con estilos inline migrados a CSS. Nuevos breakpoints `@media (max-width: 1199px)` (cuerpo a 2 columnas) y `@media (max-width: 899px)` (1 columna, scroll de pagina).
- `actualizarIU` retocado: color del header por clase `panel--j1`/`panel--j2` en vez de `style.color`; `classList.toggle('activo')` en la tabla de inventario en vez de reasignar `className`; `actualizarResumenJugadores` reescrita sin estilos inline.

### Laboratorio / Talleres / Cafe Mezcla -- Fase A (infraestructura base)
Archivos principales: `rules.js`, `game.js`, `sync.js`, `bot-runner.js`, `network-integration.js`, `network-actions-wrapper.js`

Primera de 4 fases (plan completo en `~/.claude/plans/laboratorio-talleres-cafe-mezcla.md`). Sin mecanicas nuevas jugables -- solo deja el terreno preparado para las fases B (Laboratorio), C (Taller) y D (Cafe Mezcla).

- **2A fuente de overrides:** `getMejorasJugador(player)` nuevo en `rules.js`. Los 3 helpers de fusion (`getVariedadesJugador`/`getProcesosJugador`/`getCosteTostadorasJugador`) ahora aplican los deltas de `player.mejoras` **encima** de base+pais, como suma con piso (`tiempoCrecimiento >= 1`, `costePlantacion >= 0`, etc.), no como reemplazo. El pais reemplaza el valor base, las mejoras suman un delta -- nunca compiten (p.ej. Uganda Robusta 6 + mejora "+2 sacos" = 8).
- `jugador.mejoras` en ambos jugadores (`game.js`): `{ variedades, procesos, roasterCosts, infra, eventos, hechas, blendDesbloqueado }`. Se sincroniza sola (`buildSerializableState` clona `window.jugadores` entero).
- `infraestructuraConfig.limiteLosetas` 2 → 4 (con Laboratorio + Taller + los 3 edificios actuales, 2 dejaba fuera casi todo).
- **Cableado de `CONSTRUIR_LOSETA` completado:** antes funcionaba solo en local (onclick del modal). Ahora tiene `case` en `executeActionLocally` (`network-integration.js`), `construirLosetaWrapper` (`network-actions-wrapper.js`), y `sync.js` + `bot-runner.js` pasan `infraestructuraConfig` en el context de `validateAction`. **El bot nunca construia losetas** porque `bot-runner.construirContext` no pasaba `infraestructuraConfig` -- corregido.
- `sync.generateChecksum` incluye ahora `mejoras` y `almacenamiento` de cada jugador (antes `capacidadTotal` vivia fuera de `activos` y no se comprobaba; las mejoras tampoco).

### Verificacion realizada

- `npm test` (`tests/run-tests.js`): 15/15 ok
- `node --test tests/rules.test.js tests/network-rules.test.js tests/bot.test.js tests/sync.test.js`: 66/66 ok (7 tests nuevos de Fase A: deltas de mejoras sobre base y sobre override de pais, pisos, delta de proceso/tostadora, `limiteLosetas` 4, checksum sensible a `mejoras`/`almacenamiento`)
- `npx playwright test` (`tests/e2e/game.spec.js`): 3/3 ok
- Verificacion en navegador real (Playwright, borrada tras pasar): modal de banderas (8 banderas cargan, hover muestra bonus+lore, pais tomado se bloquea, badge de pais en partida); evento de ronda 1 varia entre 12 partidas nuevas y el mazo es determinista por semilla; layout sin scroll horizontal a 1920/1440/1280/1024/899/390 px, columnas con scroll propio, `<details>` persisten tras recarga; Fase A -- `construirLoseta` local aplica coste/capacidad/grid, `getVariedadesJugador` aplica deltas desde el navegador, el bot genera las 27 candidatas de loseta (antes 0), y `CONSTRUIR_LOSETA` se sincroniza host->cliente online con el dinero coincidiendo.

## 2026-07-20 (tableros asimetricos por pais)

### Resumen
Primera idea nueva de Chemi implementada tras cerrar el roadmap original: #9, tableros de jugador asimetricos por pais productor de cafe. Refactor estructural, no una feature aislada -- antes de esta sesion los dos jugadores eran plantillas identicas salvo el nombre, y variedades/procesos/costeTostadoras eran objetos globales unicos leidos directamente en ~30 sitios del codigo. Ahora cada jugador puede tener costes/producciones distintos segun el pais elegido, resueltos mediante fusion base+overrides bajo demanda, sin duplicar ni mutar las tablas base.

### Tableros asimetricos por pais (#9)
Archivos principales: `game.js`, `rules.js`, `actions.js`, `contratos.js`, `bot.js`, `network-actions-wrapper.js`, `index.html`, `styles.css`

- `paisesConfig` en `game.js`: 8 paises (Brasil, Vietnam, Colombia, Indonesia, Etiopia, Uganda, India, Honduras), cada uno con 1-2 overrides tematicos fuertes calibrados contra los valores reales del juego -- no perfiles con muchos ajustes menores, para que quepan en una carta de tablero legible: Brasil (Robusta -100€ plantacion), Colombia (Arabica +40€/saco al vender), Indonesia (Tostado Industrial -5€/saco procesado), Etiopia (Geisha -500€ plantacion), Uganda (Robusta +1 saco/parcela), India (tostadora Arabica -300€), Honduras (Arabica crece 1 ronda menos), Vietnam (tostadora de Robusta ya construida gratis).
- Tres helpers puros nuevos en `rules.js` (`getVariedadesJugador`, `getProcesosJugador`, `getCosteTostadorasJugador`) fusionan la tabla base global con los overrides parciales de `jugador.paisConfig`, sin mutar nunca la base -- mismo patron que ya usaba `getRoasterCost`. `validateAction` los usa internamente para los casos `PLANTAR`/`PROCESAR_CAFE`/`COMPRAR_TOSTADORA`, asi que la validacion ya resuelve el coste real del pais del jugador sin que cada caller tenga que saberlo.
- Migrados a este patron: ~15 call sites reales en `actions.js`/`contratos.js` (plantar, procesar, comprar tostadora, exceso de almacen) y los 3 generadores de candidatas de `bot.js` (`candidatasPlantar`/`candidatasProcesarCafe`/`candidatasComprarTostadora`). Los sitios que solo usaban `variedades[x].nombre` para texto de log/UI se dejaron sin tocar deliberadamente -- el nombre no cambia por pais.
- **Bug evitado durante la migracion:** `obtenerProduccionProcesada` comparaba `proceso === procesos.TOSTADO_INDUSTRIAL` por igualdad de referencia para aplicar el bonus/penalizacion del evento Huelga; con procesos ahora fusionados dinamicamente (objetos nuevos cada vez), esa comparacion dejaba de funcionar. Corregido para identificar el metodo por su clave string (`tipoProceso === 'TOSTADO_INDUSTRIAL'`) en vez de por referencia de objeto.
- **Matiz de diseño resuelto en conversacion:** el override de Colombia sobre `precioVentaEmergencia` no podia aplicarse en el calculo del mercado dinamico (`gameState.preciosMercado`), porque ese objeto es unico y compartido por ambos jugadores -- aplicarlo ahi habria subido el precio tambien para el rival. Se trata en su lugar como un bono directo sumado en `ejecutarVenta()` en el momento de vender, igual que ya funciona el bono de la Cafeteria Propia (#8); el mercado global se sigue calculando siempre con la tabla base para ambos jugadores.
- Selector manual de pais por jugador (`#seleccion-paises` en `index.html`) antes de la primera ronda, con "Aleatorio" como opcion por defecto en ambos selects; se aplica una unica vez al pulsar "Empezar partida" (`asignarPaisesJugadores()` en `actions.js`), incluyendo el efecto de inicializacion de Vietnam (tostadora de Robusta ya construida). Badge de pais visible en el panel de jugador durante toda la partida.
- Nuevo documento `2026_07_20_PAISES_LORE.md`: resumen de 3-4 lineas de la historia cafetera real de cada uno de los 8 paises y la razon detras de su bonus asignado (p.ej. Etiopia como cuna genetica del Arabica/Geisha, Vietnam como segundo exportador mundial via Robusta industrial) -- referencia de diseño y candidato a texto de sabor para la carta fisica de cada tablero.

### Verificacion realizada

- `npm test` (`tests/run-tests.js`): 15/15 ok
- `node --test tests/network-rules.test.js tests/bot.test.js tests/sync.test.js tests/rules.test.js`: 59/59 ok (incluye 8 tests nuevos: fusion de overrides en los 3 helpers preservando campos no mencionados, y un caso end-to-end de `validateAction`/`bot.js` con coste de plantacion segun pais)
- `npx playwright test`: 3/3 ok (confirma que el nuevo selector de pais con "Aleatorio" por defecto no rompe el flujo de inicio de partida, incluida la sincronizacion online host/cliente)
- Simulacion manual en Node de los 8 overrides de pais resueltos por separado contra sus valores esperados

## 2026-07-20 (losetas de infraestructura)

### Resumen
Cierre del roadmap original de "salto a mesa fisica": se implemento #8 (losetas de infraestructura), la ultima prioridad pendiente de `2026_07_18_IDEASCLAUDE.md`. Los 3 edificios ya especificados en el README (Cafeteria, Centro de Procesamiento, Almacen Ampliado) pasan a ser losetas fisicas colocables en una cuadricula personal 3x3, con sus efectos porcentuales originales traducidos a bonos fijos en euros, y un bono de adyacencia al construir junto a otra loseta ya ocupada. Con esto no queda nada pendiente del roadmap original; lo unico abierto son las ideas nuevas propuestas por Chemi (#9-#12) documentadas como propuestas a evaluar, no como roadmap comprometido.

### Losetas de infraestructura con grid 3x3 y adyacencia (#8)
Archivos principales: `game.js`, `rules.js`, `actions.js`, `contratos.js`, `bot.js`, `index.html`, `styles.css`

- `jugador.activos.cafeterias_propias` (campo muerto sin ninguna accion asociada) se sustituyo por `jugador.activos.infraestructura.grid` -- un array de 9 casillas (cuadricula 3x3), cada una `null` o el tipo de loseta construida. 1 loseta = 1 casilla, sin formas multi-casilla ni rotacion real de forma.
- Los 3 edificios del README (Cafeteria Propia, Centro de Procesamiento, Almacen Ampliado) ya tenian precio y efecto especificados, pero en porcentaje (+20% venta, -15% coste) -- se tradujeron a bonos fijos en euros por unidad en `infraestructuraConfig` (`game.js`): Cafeteria +15€/saco de verde vendido, Centro de Procesamiento -10€/saco procesado (con suelo en 0, nunca coste negativo), Almacen Ampliado +50 sacos (ya era entero). Limite de 2 losetas por jugador, como recomendaba el README, aunque el grid tenga 9 casillas libres para futuros tipos.
- **Bono de adyacencia:** construir una loseta junto a otra ya ocupada (vecino ortogonal, no diagonal) da un bono fijo unico de 150€ en el momento de construir -- se calcula una sola vez, nunca se recalcula ronda a ronda. Nuevo helper puro `getGridVecinos(casilla, tamanoGrid)` en `rules.js`.
- Nueva accion `CONSTRUIR_LOSETA` con su propio caso en `validateAction` (mismo patron que `COMPRAR_SILO`: dinero, casilla libre, limite de losetas). Efectos aplicados en sus puntos de uso reales: bono de cafeteria en `ejecutarVenta()` (`actions.js`), descuento de centro de procesamiento en `procesarCafe()` (`contratos.js`), bono de almacen en `recalcularCapacidadAlmacenamiento()` (nueva funcion en `actions.js`, unico punto que escribe `capacidadTotal`).
- `bot.js`: `candidatasConstruirLoseta` genera una candidata por cada combinacion tipo x casilla vacia; scoring en niveles "dificil"/"muy_dificil" que valora mas las casillas con bono de adyacencia y descarta la accion si no compensa el dinero disponible.
- UI nueva: cuadricula 3x3 en el panel de jugador (`#infraestructura-grid`) con casillas vacias clicables y un modal de seleccion de tipo de loseta (`#modalInfraestructura`) -- primera pieza espacial real de la interfaz; todo el resto del roadmap (mercado, eventos, reputacion) eran listas o tracks lineales.

### Verificacion realizada

- `npm test` (`tests/run-tests.js`): 15/15 ok
- `node --test tests/network-rules.test.js tests/bot.test.js tests/sync.test.js tests/rules.test.js`: 53/53 ok (incluye tests nuevos: validacion de `CONSTRUIR_LOSETA` por dinero/casilla/limite, `getGridVecinos` en las 3 posiciones tipicas de una cuadricula 3x3, y generacion de candidatas del bot respetando el limite de losetas)
- Simulacion manual en Node de: dos losetas construidas en casillas vecinas (bono de adyacencia cobrado solo en la segunda), bono de venta de la Cafeteria, descuento de procesado del Centro (incluyendo el caso limite de suelo en 0 sin quedar en negativo)
- `tests/sync.test.js` actualizado: fixture con `cafeterias_propias` reemplazado por `infraestructura: { grid: Array(9).fill(null) }`

## 2026-07-20 (continuacion: recetas, contratos y reputacion)

### Resumen
Segunda tanda de la misma sesion de "salto a mesa fisica": se cerraron las tres prioridades restantes de `2026_07_18_IDEASCLAUDE.md` que no dependian de nada mas -- recetas de procesado en lote fijo (#5), contratos como cartas fisicas con pago y caducidad fijos (#6), y reputacion de clientes como carril de casillas (#4, disenado desde cero porque el sistema no existia). Del roadmap original solo queda pendiente #8 (losetas de infraestructura), marcado como modulo opcional avanzado de menor prioridad.

### Recetas de procesado en lote fijo (#5)
Archivos principales: `game.js`, `rules.js`, `contratos.js`, `actions.js`, `index.html`

- El procesado (artesanal/industrial) dejo de calcularse con un `rendimiento` fraccionario (`0.9`/`1.25`) aplicado a cualquier cantidad, y paso a ser una "receta de carta" con lote de entrada/salida fijo: `procesos.TOSTADO_ARTESANAL`/`TOSTADO_INDUSTRIAL` ahora definen `loteEntrada`/`loteSalida`/`lotesMaximos`.
- Primera version de la sesion tenia el industrial en 4 verde -> 5 tostado (ganaba masa); se corrigio tras revision con el usuario, porque tostar café **siempre** pierde masa por evaporacion, nunca la gana. Version final, fiel a la fisica real:
  - Artesanal: 5 sacos verdes -> 4 tostados (pierde 20%), sin tope de lotes.
  - Industrial: 10 sacos verdes -> 9 tostados (pierde 10%), maximo 2 lotes por accion (20 sacos verdes tope).
- Nuevos helpers genericos en `rules.js`: `getMaxBatches`, `getProcessingCapacity`, `getProcessingCost`, `getProcessingOutput` -- soportan cualquier receta nueva (p.ej. un futuro proceso "fermentado") sin tocar formulas, solo anadiendo datos.
- `validateAction('PROCESAR_CAFE', ...)` ahora exige que la cantidad sea multiplo exacto del lote de entrada.
- Modal de tostado (`index.html`, `actions.js`) reescrito para pensar en "lotes" en vez de sacos sueltos.
- `bot.js` no necesito cambios: ya trataba los procesos como datos opacos via `rules.getProcessingCapacity`/`getProcessingCost`.

### Contratos como cartas fisicas (#6)
Archivos principales: `game.js`, `contratos.js`

- **Caducidad como marcador de ronda fijo:** `rondasRestantes` (contador que se restaba cada ronda en `avanzarContratos`) sustituido por `rondaExpira` -- calculado una unica vez en `crearContrato` como `gameState.rondaActual + rondasIniciales`. La carta ahora imprime "Caduca: Ronda N" en vez de un texto recalculado en cada render; la expiracion se comprueba con `gameState.rondaActual >= contrato.rondaExpira`, sin decrementos.
- **Pago como tabla fija, no formula encadenada:** `calcularPago` (encadenaba 3 multiplicadores decimales -- rareza x volumen x proceso -- redondeando solo al final) se elimino. `plantillasContratos` se movio de `contratos.js` a `game.js` (junto a `variedades`/`procesos`) con un campo `pagos` fijo por variedad en cada plantilla.
- Al calibrar la tabla nueva se detecto que la formula antigua ya producia una escala muy descompensada por variedad: 1 saco de Robusta pagaba 633€, pero 1 saco de Geisha pagaba 5.610€ (x9), y contratos grandes de Geisha llegaban a 71.400€-96.483€, muy por encima del dinero inicial de 5000€. Se aprovecho el cambio para reequilibrar a un rango jugable (150€-11.500€), preservando el orden relativo (Geisha > Arabica > Robusta, tostado > verde, mas cantidad = mas pago).
- `rules.js`/`bot.js` no necesitaron cambios: `CUMPLIR_CONTRATO` valida por `tipo`/`grano`/`cantidadRequerida`, y el bot solo lee `contrato.pago`/`contrato.prestigio` como campos numericos planos.

### Reputacion de clientes como carril de casillas (#4)
Archivos principales: `game.js`, `contratos.js`, `actions.js`, `index.html`, `styles.css`

- Sistema disenado desde cero (no existia ningun concepto de reputacion implementado): directamente como carril fisico de casillas, nunca como contador numerico comparado contra umbrales, siguiendo la premisa del propio roadmap.
- 13 nombres de cliente distintos ya existian como flavor text aleatorio en los contratos, sin identidad persistente -- demasiados para carriles imprimibles. Se agrupo por **categoria** de contrato (`pequenos`/`medianos`/`grandes`, dato que `plantillasContratos` ya tenia) en vez de por cliente individual: 3 carriles por jugador.
- `reputacionConfig` en `game.js`: carril de 4 casillas por categoria; al llenarse se cobra un bono fijo en € (450€/2.750€/4.900€ para pequenos/medianos/grandes, calibrado como el pago medio real de cada categoria) y el carril vuelve a 0.
- Incremento y bono insertados en `intentarCumplirContratoInterno` (`contratos.js`), justo despues del incremento existente de `contratosCompletados`. Carril renderizado con `actualizarTrackReputacion()` (`actions.js`), reutilizando el lenguaje visual `.mercado-track-*` ya validado por el track de precios (#1).
- `rules.js`/`bot.js` no necesitaron ningun cambio: la reputacion es un efecto secundario del cumplimiento de contrato, no una precondicion nueva.
- Ideas descartadas de esta tarea por alcance, documentadas en `2026_07_18_IDEASCLAUDE.md` como extensiones futuras: descuento de PA en contratos futuros de una categoria fidelizada, y contrato exclusivo "cliente fiel" desbloqueable.

### Verificacion realizada

- `npm test` (`tests/run-tests.js`): 15/15 ok
- `node --test tests/network-rules.test.js tests/bot.test.js tests/sync.test.js tests/rules.test.js`: 49/49 ok
- Simulacion manual en Node del ciclo completo de reputacion (4 contratos pequenos seguidos -> carril 1-2-3-4 -> bono cobrado -> reset a 0) y del calculo de `rondaExpira` (creado en ronda 3 con duracion 3 -> expira exactamente en ronda 6).
- Fixtures de test actualizados en `tests/run-tests.js`, `tests/network-rules.test.js` y `tests/bot.test.js` para los nuevos tamanos de lote de procesado.

## 2026-07-20

### Resumen
Continuacion del plan de "salto a mesa fisica" descrito en `2026_07_18_IDEASCLAUDE.md`: se implementaron las dos siguientes prioridades del documento (track de precios fisico y cartas de evento con efectos absolutos), y se corrigieron dos bugs de sincronizacion de venta descubiertos al verificar el flujo con el bot jugando de forma autonoma.

### Track de precios fisico
Archivos principales: `rules.js`, `actions.js`, `index.html`, `styles.css`

- Se anadieron `getMarketTrack(variedad)` y `getMarketTrackIndex(variedad, precio)` en `rules.js`: 8 casillas fijas por variedad, calibradas contra el rango real de precios observado (incluyendo eventos) — Robusta 30-125€, Arabica 95-410€, Geisha 190-815€.
- El precio de venta real sigue siendo el numero exacto en euros que ya calculaba `computeMarketPrice` (sin cambios en el motor economico); el track es solo su lectura visual, con un marcador que se posiciona en la casilla mas cercana.
- Nueva UI en el panel de "Mercado de emergencia": una fila de 8 casillas por variedad con la casilla activa resaltada, junto al precio exacto en €.
- 3 tests nuevos en `tests/rules.test.js`, incluyendo uno que confirma que el indice de casilla varia realmente con oferta/ronda/competencia (no colapsa en un valor fijo).

### Cartas de evento con efectos absolutos
Archivos principales: `game.js`, `actions.js`

- Los 5 eventos de ronda dejaron de expresarse como multiplicadores y pasan a cantidades fijas, calibradas contra el impacto medio real de los multiplicadores anteriores:
  - Plagas: `-30% produccion Robusta` -> `-2 sacos en la cosecha de Robusta`
  - Lluvias: `+20% produccion Arabica` -> `+1 saco extra en la cosecha de Arabica`
  - Pico de demanda: `x1.4 precio de venta` -> `+20€ por saco vendido esta ronda`
  - Huelga: `x0.5 rendimiento industrial` -> `-5 sacos en el tostado industrial esta ronda`
  - Festival: sin cambios (ya era `+1 PA`, un efecto absoluto)
- `game.js`: `eventosRonda[].efectos` ahora usa claves `produccionBonus`, `precioMercadoBonus` y `rendimientoIndustrialBonus` (deltas) en vez de `produccion`, `precioMercado` y `rendimientoIndustrial` (multiplicadores).
- `actions.js`: `avanzarCultivos`, `recalcularPreciosMercado` y la nueva `obtenerProduccionProcesada` (sustituye a `obtenerRendimientoEfectivo`) aplican los bonus como suma/resta directa en vez de multiplicar.
- Los tags de las tarjetas de evento (`construirTagsDesdeEfectos`) muestran ahora el numero absoluto (`Robusta: -2 sacos`) en vez del multiplicador (`Producción Robusta x0.7`).

### Limpieza de codigo obsoleto
Archivo principal: `rules.js`

- Se elimino `getEffectiveYield` (y sus tests en `tests/rules.test.js` y `tests/run-tests.js`): quedo sin ningun llamador tras convertir el evento Huelga a efecto absoluto, y mantenerla como codigo muerto contradecia el propio objetivo de reducir multiplicadores fraccionarios en el motor.

### Bugs corregidos (descubiertos al probar el bot vendiendo de forma autonoma)
Archivos: `actions.js`, `network-integration.js`

- `tipoVentaActual` era una variable de script separada de `window.tipoVentaActual`, que es lo que `executeActionLocally` realmente asigna antes de vender por red. La venta via `networkAction('VENDER', ...)` nunca sabia que variedad vender cuando no habia un modal de venta abierto previamente por un humano. Corregido: `tipoVentaActual` ahora vive siempre en `window.tipoVentaActual`.
- El `<select id="cantidadVenta">` rechazaba en silencio una cantidad sin una `<option>` preexistente con ese valor exacto, produciendo `Vendido NaN sacos... Ganancia: NaN €.` cuando se vendia sin haber abierto el modal antes. Corregido en `executeActionLocally`: si la opcion no existe, se crea antes de asignar el valor.

Ambos bugs eran preexistentes (no introducidos en esta sesion) y solo se manifestaban cuando una venta llegaba por el canal de red sin que un humano hubiese abierto el modal de venta primero — el caso del bot jugando en solitario los expuso por primera vez.

### Verificacion realizada

- `npm test` (`tests/run-tests.js`): 15/15 ok
- `node --test tests/rules.test.js tests/bot.test.js`: 39/39 ok
- Verificacion en navegador real (Playwright, sin mocks) contra el servidor levantado localmente:
  - track de precios renderizado y marcador movil tras forzar un evento de mercado
  - tarjetas de evento mostrando los 5 textos y tags absolutos nuevos
  - cosecha aplicando el bonus/penalizacion absoluta de Plagas/Lluvias en el log de partida
  - el bot vendiendo sin `NaN` ni errores de consola en una partida de 15 rondas

## 2026-04-17

### Resumen
Se ha hecho una pasada de consolidacion tecnica centrada en tres objetivos:

- separar mejor reglas y UI
- corregir la capa multijugador
- montar y estabilizar una bateria minima de tests

Tambien se ha documentado una propuesta de retomada del proyecto en un markdown separado.

### Cambios de arquitectura

#### Reglas compartidas extraidas a logica pura
Archivo principal: `rules.js`

Se amplio `rules.js` para convertirlo en la capa comun entre:

- logica del juego
- validacion multijugador
- tests unitarios

Se anadieron o consolidaron estas funciones:

- `validateAction`
- `canStartNextRound`
- `getInventoryKey`
- `getRoasterMap`
- `hasRoaster`
- `getRoasterCost`
- `getProcessingCapacity`
- `getProcessingCost`
- `getPV`
- `getMoney`
- `getContracts`

Efecto:

- la validacion online ya no depende de reglas duplicadas ni de un modelo antiguo
- el comportamiento se puede comprobar con tests sin pasar por DOM
- la UI deja de ser la fuente de verdad de las reglas

#### Exposicion del modelo de procesos
Archivo modificado: `game.js`

Se exporto `window.procesos` para que la capa de red y la validacion usen exactamente la misma configuracion de procesado que el juego principal.

### Cambios en multijugador

#### Reescritura de la integracion de red
Archivo principal: `network-integration.js`

Se reestructuro la integracion con Socket.IO para:

- construir un estado serializable compartido
- sincronizar `gameState`, `jugadores`, `contratosDisponibles` y `contratosCompletados`
- evitar romper referencias vivas al reemplazar arrays globales completos
- reenviar estado completo despues de acciones relevantes
- verificar checksums tras acciones remotas

Funciones nuevas o reformuladas:

- `buildSerializableState`
- `replaceArrayContents`
- `deepClone`
- `networkAction`
- `aplicarAccionRecibida`
- `aplicarSincronizacionEstado`
- `actualizarEstadoTurno`
- `bloquearBotonesHost`

Problema corregido:

- antes, al recibir sincronizacion, se reasignaban arrays globales enteros, lo que podia dejar modulos como `actions.js` o `contratos.js` trabajando con referencias antiguas
- ahora se mutan las colecciones en sitio, manteniendo coherencia entre modulos

#### Validacion online alineada con el estado real
Archivo principal: `sync.js`

Se simplifico `sync.js` para que delegue la validacion en `window.rules.validateAction`, usando:

- jugadores reales
- contratos reales
- procesos reales
- costes reales de tostadoras

Problemas corregidos en validacion:

- claves de inventario antiguas o inconsistentes
- acceso a `jugador.tostadoras` en vez de `jugador.activos.tostadoras`
- costes de tostadoras distintos a los usados por el juego
- validaciones de procesado con reglas simplificadas que no coincidian con la implementacion real

### Cambios en testing

#### Nueva bateria minima unitaria
Archivo nuevo principal: `tests/run-tests.js`

Se dejo una suite unitaria ejecutable en este entorno, sin depender de `vitest` ni del runner paralelo del sistema.

Cobertura actual:

- precio de mercado
- factores de oferta, ronda y competencia
- rendimiento industrial
- fin de partida
- desempate de ganador
- validacion de venta
- validacion de compra de tostadora
- validacion de procesado
- validacion de inicio de ronda
- helpers compartidos de estado e inventario

Cambio en scripts:

- `package.json` ahora usa `node tests/run-tests.js` en `npm test`

Motivo:

- en este entorno, `vitest` y `node --test` fallaban por restricciones de `spawn EPERM`
- se sustituyo por un runner secuencial simple que si funciona aqui

#### Mejora y ampliacion de E2E con Playwright
Archivo principal: `tests/e2e/game.spec.js`

Se refactorizaron las pruebas E2E existentes y se anadio una tercera prueba.

Mejoras:

- extraccion de helpers reutilizables
- menor dependencia de IDs fragiles o de supuestos de balance
- mejor manejo de dialogs
- uso del estado real del juego cuando conviene

Helpers introducidos:

- `attachDialogResponder`
- `startLocalGame`
- `totalActionPoints`
- `consumeAllActionPoints`

Pruebas cubiertas ahora:

- inicio de partida local y visualizacion de mercado/evento
- avance completo de una ronda local consumiendo todos los PA
- partida online real host/cliente con sincronizacion de accion

Problemas corregidos en los E2E:

- el test asumía 3 PA por jugador, pero la ronda inicial puede dar 4 por el evento `Festival`
- el test dependia de `#pa-2`, selector no existente en el DOM actual
- habia fragilidad por dialogs pendientes al cerrar paginas
- el helper de ronda tuvo que alinearse con el `setTimeout(500)` real del juego para no generar falsos negativos

### Documentacion

#### Nuevo documento de retomada del proyecto
Archivo nuevo: `IDEAS_RETOMAR_2026-04-17.md`

Se documento:

- por donde retomar el proyecto
- que expansion implementar primero
- ideas nuevas con mejor encaje
- una hoja de ruta por fases

### Verificacion realizada

Comandos ejecutados:

- `npm.cmd test`
- `npm.cmd run test:e2e`

Resultado final:

- tests unitarios: ok
- tests E2E Playwright: `3 passed`

### Notas

- la ejecucion de Playwright dentro del sandbox fallaba con `spawn EPERM`; la verificacion real se hizo fuera del sandbox
- la mejora de tests E2E permitio distinguir entre limitaciones del entorno y fallos reales del proyecto
