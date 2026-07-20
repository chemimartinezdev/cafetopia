# Changelog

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
