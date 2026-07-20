# Cafetopia — Ideas pensando en el salto a juego de mesa físico

Fecha: 2026-07-18

Contexto: Cafetopia es un economic euro de gestión cafetera (plantar → procesar → vender / cumplir contratos), con 3 variedades (Robusta, Arábica, Geisha), 2 tipos de procesado (artesanal/industrial), PA limitados por ronda, mercado con presión de oferta/ronda/competencia, almacenamiento con silos y contratos temporales/permanentes. El objetivo final es que esto se pueda jugar físicamente en una mesa, no solo en pantalla. Eso cambia las reglas del juego de diseño: todo lo que hoy resuelve el motor de JS en silencio (redondeos, decimales, fórmulas con varios factores encadenados) tiene que poder resolverse con cabeza, un lápiz o, como mucho, una tabla/track impresa.

---

## 0. La premisa transversal: cero decimales, en cualquier sitio (no es una idea, es un requisito)

Esto no es una mecánica nueva, es una restricción de diseño que debería aplicar retroactivamente a todo lo que ya existe, y filtrar todo lo que se añada a partir de ahora.

**Dónde ya se cuela hoy:**
- El dinero se muestra y probablemente se calcula con `.toFixed(2)` en varios sitios (`actions.js`) — un juego de mesa no reparte céntimos.
- `getEffectiveYield` multiplica un rendimiento base por un `industrialModifier` que suena a factor tipo `1.15`, `0.85`, etc. — eso son porcentajes, no enteros. Si ese modificador no cae siempre en un entero tras aplicarse a producciones típicas, es un bug de diseño esperando pasar a la mesa.
- `computeMarketPrice` encadena 4 multiplicadores (`offer × round × competition × event`) y redondea solo al final. Eso funciona en digital porque el motor no se equivoca, pero un jugador con una calculadora en la mesa **sí** se equivoca, y sobre todo **se aburre**. En euro games serios (Agricola, Le Havre, Terraforming Mars) el precio nunca es "aplica 3 multiplicadores en cadena": es una tabla, un track de mercado, o una carta que dice directamente el número.

**Regla de diseño propuesta para todo lo nuevo de este documento:**
1. Todo coste, pago o producción es un entero. Sin excepciones.
2. Ningún efecto se expresa como "×1.15" o "−30%" salvo que ese porcentaje, aplicado a las cantidades típicas del juego (sacos en tramos de 1 a ~20, dinero en tramos de 100), dé **siempre** un entero exacto — y aun así, mejor evitarlo y usar una tabla.
3. Cualquier fórmula con más de 2 factores encadenados se sustituye por una tabla/track consultable (como ya recomendaba el propio README.md en la nota de diseño del punto 1: "usar tramos discretos, evitando fórmulas complejas"). Esa nota ya estaba ahí — hay que aplicarla también al precio de mercado actual, no solo a las ideas nuevas.
4. El dinero se maneja en unidades de 5, 10 o 50 (como fichas reales), nunca en unidades de 1 ni con decimales.

**Acción concreta e inmediata que yo aplicaría ya:**
- Redondear `getEffectiveYield` para que siempre devuelva entero (`Math.round`), y hacerlo explícito con un test.
- Sustituir el precio de mercado encadenado por una **tabla de precio por tramo de stock** (ronda × oferta), precalculada, en vez de multiplicar factores en caliente. Esto además es más fácil de imprimir en una carta o tablero físico.
- Auditar todos los `.toFixed()` del código: si existen para "disimular" que el resultado no es entero, es señal de que la fórmula subyacente está mal pensada para mesa, no solo mal formateada.

**Caso de estudio ya implementado: almacenamiento y silos (`game.js:158-167`, `actions.js:895-960` y `1282-1321`)**

Este sistema ya existe y es, en general, un buen ejemplo de "cómo debería ser" el resto del juego:
- Capacidad base gratis: 20 sacos. Cada silo cuesta 2500€ + 1 PA y añade +15 sacos, con un límite de 5 silos por jugador (máx. 95 sacos). Todo en enteros, sin fórmulas encadenadas — exactamente el patrón a imitar en el resto del motor.
- Solo cuenta el grano verde del inventario, no el café ya procesado.
- Al pasarte de capacidad hay dos tramos: exceso de 1-10 sacos paga una tarifa ("Don Miguel") proporcional por variedad; más de 10 sacos de exceso dispara venta forzada.

El único punto que rompe la regla de "sin fórmulas complejas en mesa" está en el cálculo de esa tarifa por exceso: reparte el exceso proporcionalmente entre variedades con `cantidad / sacosTotal` y luego `Math.ceil(exceso * proporcion)` por cada una. El resultado final es entero (gracias al `Math.ceil`), pero el *cálculo* requiere una división y varios redondeos encadenados — nada que un jugador quiera hacer a mano con fichas en la mesa. Si esto pasa a físico, mejor sustituirlo por una regla directa, por ejemplo: "el exceso se paga con los sacos que tú elijas quitar/pagar, sin reparto proporcional automático" (delegar la decisión al jugador en vez de calcularla), o una tabla fija de coste por saco de exceso independiente de la mezcla de variedades.

---

## Ideas nuevas (todas ya pensadas en enteros / tablas, no en fórmulas)

### 1. Mercado como track físico, no como fórmula — ✅ IMPLEMENTADO
En vez de calcular el precio con factores, usar un **track de precios** por variedad: una fila de casillas con valores fijos (ej. 8, 7, 7, 6, 6, 5...), y un marcador que se mueve 1 o 2 casillas según eventos concretos ("baja 1" por sobreoferta, "sube 1" en ronda 5+). Es literalmente lo que ya proponía el README, pero llevado también al precio base, no solo a las bonificaciones.
- **Por qué encaja con mesa:** un marcador que se mueve por un track es la mecánica más estándar y legible del género (Puerto Rico, Race for the Galaxy, Agricola). Cero cálculo.
- **Cómo migra desde el digital:** la app puede seguir generando la tabla con la fórmula actual *en tiempo de diseño* (para balancear), pero en tiempo de juego solo consulta la tabla precalculada. Esto también simplifica el propio código.
- **Estado:** hecho en sesión anterior. `MARKET_TRACK_CASILLAS` (8 casillas fijas por variedad) + `getMarketTrack`/`getMarketTrackIndex` en `rules.js:127-151`. `computeMarketPrice` sigue calculando el precio real internamente (para balanceo), pero la UI solo consulta el track precalculado para mostrar el marcador — el jugador nunca ve la fórmula encadenada.

### 2. Dados en vez de rendimientos fraccionarios
Si en algún momento se quiere introducir variabilidad en la cosecha (algo típico del género: mala cosecha vs. buena cosecha), la tentación digital es "×0.8 rendimiento". En mesa, eso se resuelve con un dado o una tabla de resultado por variedad:
- Robusta: 1d6 → 1-2: cosecha normal, 3-5: +1 saco, 6: +2 sacos.
- Nunca "×1.2 sacos", siempre "+N sacos" en tabla.
- **Por qué encaja:** aporta la misma tensión (incertidumbre en la producción) sin romper la regla de enteros, y además añade un elemento táctil (tirar dados) que es puro placer de juego de mesa, algo que el digital no necesita pero la mesa premia.

### 3. Cartas de evento en vez de "eventos globales con % de efecto" — ✅ IMPLEMENTADO
El README ya propone eventos (plagas, lluvias, pico de demanda...) con efectos en porcentaje. Para mesa, cada evento debería ser una carta con un efecto absoluto y simple: "Plaga de Robusta: pierdes 2 sacos de Robusta verde" en vez de "−30% producción". Esto es coherente con la premisa 0, pero merece mención aparte porque cambia el *tono*: las cartas de evento son objetos físicos coleccionables, dan variedad visual a la mesa, y permiten mezclar mazos (expansión modular) sin tocar código.
- **Bonus de diseño:** con cartas físicas puedes hacer un mazo con distribución controlada (por ejemplo, solo 2 cartas "malas" por cada 6), algo que un `Math.random()` no te garantiza de forma intuitiva para el jugador.
- **Estado:** hecho en sesión anterior. `eventosRonda` en `game.js` (Plagas, Lluvias, Pico de demanda, Festival, Huelga) usa `efectos` absolutos (sacos, €, PA) en vez de multiplicadores — ver comentario en `game.js:199-204`.

### 4. Ficha de reputación físico: pasaporte de cliente — ✅ IMPLEMENTADO
Para el sistema de reputación con clientes (ya en el roadmap), en vez de un contador numérico por cliente, usar un **tablero de reputación tipo "casillas de sello"**: cada vez que cumples un contrato de un cliente, avanzas una ficha por un carril corto (3-4 casillas) hasta un tope que da el bono. Es la versión física de una barra de progreso, pero con una casilla final claramente marcada como "cliente fiel" (en vez de calcular "nivel 3 = +X%").
- **Encaje con mesa:** un carril corto con 3-4 paradas es mucho más manejable en una mesa que "acumula puntos de reputación y compara contra umbrales" — es lo mismo pero tangible.
- **Estado:** hecho en esta sesión (2026-07-20). El sistema no existía como concepto, así que se diseñó desde cero directamente como carril físico (nunca como contador comparado contra umbrales), evitando el problema que #4 señalaba de tener que rediseñarlo más tarde.
  - **Granularidad:** 13 nombres de cliente distintos ya existían como flavor text aleatorio en `plantillasContratos` (sin identidad persistente — el nombre se descartaba tras cada contrato), demasiados para carriles imprimibles. Se agrupó por **categoría** de contrato (`pequenos`/`medianos`/`grandes`, dato que `plantillasContratos` ya tenía) en vez de por cliente individual: 3 carriles por jugador, no 13.
  - `reputacionConfig` en `game.js` (`casillasPorCarril: 4`, `bonoPorCategoria`) — carril de 4 casillas por categoría; al llenarse se cobra un bono fijo en € (450€/2.750€/4.900€ para pequeños/medianos/grandes, calibrado como el pago medio real de cada categoría en `plantillasContratos`, redondeado a múltiplos de 50) y el carril vuelve a 0. `jugador.reputacionClientes = {pequenos, medianos, grandes}` en el estado del jugador; incremento y bono en `intentarCumplirContratoInterno` (`contratos.js`), justo después de `contratosCompletados++`. Carril renderizado con `actualizarTrackReputacion()` (`actions.js`), reutilizando el lenguaje visual `.mercado-track-*` ya validado por el track de precios (#1).
  - `rules.js`/`bot.js` no necesitaron ningún cambio: la reputación es un efecto secundario del cumplimiento de contrato, no una precondición nueva en `validateAction`.
  - **Ideas futuras descartadas de esta tarea por alcance** (documentadas aquí, no implementadas): (a) descuento de PA o pago extra permanente en contratos futuros de una categoría fidelizada — requeriría tocar `rules.js`/`bot.js`; (b) contrato exclusivo "cliente fiel" desbloqueado al fidelizar una categoría — requeriría tocar `generarContratos`/`plantillasContratos`. Ambas son extensiones naturales sobre el carril ya construido, no un rediseño.

### 5. "Recetas" de procesado en carta, no en fórmula de coste — ✅ IMPLEMENTADO
Actualmente el procesado (artesanal/industrial) tiene coste y capacidad calculados. Para mesa, cada tipo de procesado podría representarse como una **carta de receta**: "3 sacos verdes → 2 sacos tostados, coste 30€, requiere tostadora". Esto hace que añadir un tercer tipo de procesado (fermentado, mencionado en el README como idea futura) sea tan simple como imprimir una carta nueva, sin tocar ninguna fórmula ni preocuparse de que la conversión dé fracciones de saco.
- **Ventaja añadida:** las cartas de receta se pueden repartir de forma asimétrica entre jugadores (una mecánica de especialización de empresa, ya mencionada en las ideas previas) sin duplicar reglas — cada jugador simplemente tiene acceso a un subconjunto de cartas de receta distintas.
- **Estado:** hecho en esta sesión (2026-07-20). `procesos` en `game.js:169-197` define cada receta con `loteEntrada`/`loteSalida`/`lotesMaximos`/`costeProcesado` fijos en vez del antiguo `rendimiento` fraccionario (`0.9`/`1.25`) aplicado a cantidad arbitraria. Los ratios finales son fieles a la física real del tueste (siempre se pierde masa, nunca se gana):
  - **Artesanal:** 5 sacos verdes → 4 tostados (pierde 20%), sin tope de lotes.
  - **Industrial:** 10 sacos verdes → 9 tostados (pierde 10%), máx. 2 lotes por acción (20 sacos verdes tope).
  - La primera versión de esta sesión tenía el industrial en 4→5 (ganaba masa), que no tiene equivalente físico real — se corrigió tras revisión con el usuario.
  - Lógica genérica en `rules.js` (`getMaxBatches`, `getProcessingCapacity`, `getProcessingCost`, `getProcessingOutput`) soporta cualquier receta nueva sin tocar fórmulas — añadir un proceso futuro (fermentado) es solo añadir una entrada más a `procesos`.

### 6. Contratos como cartas con "coste de oportunidad" visible, no como lista dinámica — ✅ IMPLEMENTADO
Los contratos ya existen como sistema, pero para mesa conviene que cada contrato sea una carta física con: variedad requerida, cantidad (entera, claro), pago fijo y una "fecha de caducidad" representada por un marcador de ronda en la propia carta (no un contador oculto en el estado). Esto hace que la decisión de "me comprometo a esto o no" sea visualmente evidente sin mirar ningún panel de estado — la información vive en el objeto físico, como en Agricola o Puerto Rico.
- **Estado:** hecho en esta sesión (2026-07-20). Los contratos ya se renderizaban como tarjetas DOM (`.contrato-card`); lo que faltaba era eliminar los dos cálculos "en caliente" que quedaban:
  - **Caducidad:** `rondasRestantes` (contador que se restaba cada ronda en `avanzarContratos`) sustituido por `rondaExpira` — un marcador de ronda fijo calculado una única vez en `crearContrato` (`contratos.js`) como `gameState.rondaActual + rondasIniciales`. La carta ahora imprime "Caduca: Ronda N" en vez de un texto que se recalculaba cada render. La expiración se comprueba con `gameState.rondaActual >= contrato.rondaExpira`, sin decrementos.
  - **Pago:** `calcularPago` (encadenaba 3 multiplicadores decimales — rareza × volumen × proceso — y solo redondeaba al final, la misma deuda de diseño que la premisa 0 señala) se elimina. `plantillasContratos` se mueve a `game.js:204-233` (junto a `variedades`/`procesos`, incluida en la nueva sección "PLANTILLAS DE CONTRATOS") con un campo `pagos` fijo por variedad en cada plantilla — el pago es un número impreso, no derivado. Se aprovechó el cambio para reequilibrar la escala: la fórmula antigua pagaba hasta 9x más por Geisha que por Robusta en la misma cantidad, con contratos grandes de Geisha llegando a 71.400€-96.483€ (muy por encima del dinero inicial de 5000€); la tabla nueva mantiene el orden relativo (Geisha > Arábica > Robusta, tostado > verde, más cantidad = más pago) en un rango jugable (150€-11.500€).
  - `rules.js` y `bot.js` no necesitaron cambios — `CUMPLIR_CONTRATO` valida por `tipo`/`grano`/`cantidadRequerida`, y el bot solo lee `contrato.pago`/`contrato.prestigio` como campos numéricos planos, sin importar cómo se calcularon.

### 7. Doble uso del dinero como recurso *y* como marcador de PV — evitar solaparlo con fichas
Si Puntos de Victoria y dinero van a convivir en la mesa física, hay que evitar que se confundan visualmente. Sugerencia: usar dinero en billetes de colores por denominación (5/10/50, ya cubierto en la premisa 0) y PV en un track separado tipo tablero de puntuación perimetral (como en la mayoría de euros modernos), nunca fichas del mismo color/material que el dinero. Esto no es una mecánica nueva, es una nota de producción física, pero conviene decidirlo ahora porque condiciona cómo se diseñan los futuros contadores en el digital (para que el digital "enseñe" al jugador la misma separación visual que tendrá la caja física).

### 8. Losetas de infraestructura con orientación/rotación como mecánica de espacio — ✅ IMPLEMENTADO
Las inversiones/edificios propuestas en el README (cafetería, centro de procesamiento, almacén) podrían representarse como **losetas físicas** que ocupan espacio en un tablero personal con una cuadrícula pequeña (ej. 3x3), en vez de solo "compras y activas un flag". Esto introduce una capa espacial ligera (qué loseta encaja dónde, si hay sinergias por adyacencia) que es una mecánica muy propia de juegos de mesa modernos y que el todo-digital raramente aprovecha porque no hay fricción física real en colocar iconos en pantalla. Ojo: esto añade complejidad real, encaja mejor como módulo opcional avanzado, no en el núcleo.
- **Estado:** hecho en esta sesión (2026-07-20). Implementación completa con grid, no solo los edificios sin espacio:
  - `jugador.activos.cafeterias_propias` (campo muerto sin ninguna acción asociada, confirmado en esta sesión) se sustituyó por `jugador.activos.infraestructura.grid` — un array de 9 posiciones (cuadrícula 3x3), cada casilla `null` o el tipo de loseta construida. 1 loseta = 1 casilla (sin formas multi-casilla ni rotación real de forma).
  - Los 3 edificios del README (Cafetería Propia, Centro de Procesamiento, Almacén Ampliado) ya tenían precio y efecto especificados, pero como porcentajes (+20% venta, −15% coste) — se tradujeron a bonos fijos en € por unidad (`infraestructuraConfig` en `game.js`): Cafetería +15€/saco de verde vendido, Centro de Procesamiento −10€/saco procesado (con suelo en 0), Almacén Ampliado +50 sacos (ya era entero). Límite de 2 losetas por jugador, como recomendaba el README, aunque el grid tenga 9 casillas — deja hueco visual para futuros tipos sin tocar el límite.
  - **Bono de adyacencia:** construir una loseta junto a otra ya ocupada (vecino ortogonal, no diagonal) da un bono fijo único (150€) en el momento de construir — se calcula una vez, nunca se recalcula ronda a ronda. Nuevo helper puro `getGridVecinos(casilla, tamanoGrid)` en `rules.js`, reutilizado tanto por la construcción real como por el scoring del bot.
  - Nueva acción `CONSTRUIR_LOSETA` con su propio caso en `validateAction` (mismo patrón que `COMPRAR_SILO`: dinero, casilla libre, límite de losetas). `bot.js` genera candidatas por cada combinación tipo×casilla vacía y puntúa más alto las casillas con bono de adyacencia.
  - UI nueva: cuadrícula 3x3 en el panel de jugador (`#infraestructura-grid`) con casillas vacías clicables y un modal de selección de tipo de loseta — primera pieza espacial real de la interfaz, todo lo anterior era listas/tracks lineales.

---

## Ideas propuestas por Chemi (usuario, 2026-07-20)

Las cuatro ideas de esta sección son autoría de Chemi, aportadas en conversación tras cerrar #4/#5/#6. Se documentan aquí con un comentario técnico breve de encaje con el código actual, pero **ninguna está implementada todavía** — quedan como propuestas a evaluar, no como roadmap comprometido.

### 9. Tableros de jugador asimétricos por país productor de café — ✅ IMPLEMENTADO
Idea de Chemi: en vez de que todos los jugadores empiecen con el mismo tablero/reglas, cada uno podría jugar con un tablero asimétrico basado en un país real de alta producción cafetera (Brasil, Vietnam, Colombia, Etiopía...), con ventajas/penalizaciones de partida distintas (p. ej. Brasil con bonus de volumen/Robusta, Etiopía con bonus de Geisha/calidad, Vietnam con ventaja en tostado industrial).
- **Encaje técnico:** conecta directamente con la idea ya anotada en #5 ("las cartas de receta se pueden repartir de forma asimétrica entre jugadores... mecánica de especialización de empresa"). Es el mismo concepto de asimetría aplicado también a variedades/mercado, no solo a procesado. En digital es sencillo (una plantilla de jugador por país, con overrides sobre `variedades`/`procesos`); en físico serían tableros personales distintos, un patrón muy manejado en euros modernos (Terra Mystica, Great Western Trail: The Dice Game).
- **Estado:** hecho en esta sesión (2026-07-20). Refactor completo, no un parche superficial: antes de esta sesión los dos jugadores eran plantillas idénticas salvo el nombre, y `variedades`/`procesos`/`costeTostadoras` eran objetos globales únicos leídos directamente en ~30 sitios de `actions.js`/`contratos.js`.
  - `paisesConfig` en `game.js` define 8 países (Brasil, Vietnam, Colombia, Indonesia, Etiopía, Uganda, India, Honduras) con 1-2 overrides temáticos fuertes cada uno sobre las tablas base, calibrados contra los valores reales del juego: Brasil (Robusta -100€ plantación), Colombia (Arábica +40€/saco al vender), Indonesia (Tostado Industrial -5€/saco procesado), Etiopía (Geisha -500€ plantación), Uganda (Robusta +1 saco/parcela), India (tostadora Arábica -300€), Honduras (Arábica crece 1 ronda menos), Vietnam (tostadora de Robusta ya construida gratis).
  - Tres helpers puros en `rules.js` (`getVariedadesJugador`, `getProcesosJugador`, `getCosteTostadorasJugador`) fusionan tabla base + overrides parciales del `jugador.paisConfig` bajo demanda, sin mutar nunca la tabla base. `validateAction` los usa internamente para `PLANTAR`/`PROCESAR_CAFE`/`COMPRAR_TOSTADORA`; `bot.js` y los ~15 call sites reales (no solo texto de log) en `actions.js`/`contratos.js` migrados al mismo patrón.
  - **Matiz de diseño encontrado durante la implementación:** el override de Colombia sobre `precioVentaEmergencia` no podía aplicarse en el cálculo del mercado dinámico (`gameState.preciosMercado`), porque ese objeto es único y compartido por ambos jugadores — aplicarlo ahí habría subido el precio para el rival también. Se resolvió tratándolo como un bono directo sumado en el momento de vender (`ejecutarVenta()`), igual que ya funciona el bono de la Cafetería Propia (#8) — el mercado global se sigue calculando siempre con la tabla base.
  - Selector manual de país por jugador antes de la primera ronda (`#seleccion-paises` en `index.html`), con "Aleatorio" como opción por defecto; badge de país visible en el panel de jugador durante toda la partida.
  - 8 tests nuevos cubriendo los tres helpers, la fusión parcial de overrides, y un caso end-to-end de `validateAction` con país aplicado.

### 10. Mapa mundial central con los países consumidores
Idea de Chemi: un mapa (idealmente un mapamundi visual) que muestre los principales países consumidores de café, como tablero central compartido — posible destino de las ventas/exportaciones en vez de un "mercado" abstracto.
- **Encaje técnico:** esta es la idea de mayor alcance de las cuatro — no es un ajuste sobre un sistema existente, sino un tablero compartido nuevo. Podría sustituir o complementar el mercado actual (`preciosMercado`) dándole geografía: distintos países podrían pagar distinto por variedad (ej. mercados que premian Robusta vs. mercados que premian Geisha), en vez de un precio único por variedad como ahora. Requeriría bastante diseño previo (¿cuántos países caben en una tabla legible en mesa?, ¿cómo se reparte demanda entre jugadores en el mismo país?) antes de tocar código — no es un punto de partida trivial como #1/#3.

#### 10.1 Los 16 países del mapa (8 productores + 8 consumidores)
Decisión de Chemi (2026-07-20): el juego soportará hasta 4 jugadores simultáneos pero ofrecerá 8 tableros de país para elegir (idea #9), y el mapa central (idea #10) interactuará con esos mismos 8 países productores más los 8 mayores consumidores — 16 en total. Brasil e Indonesia aparecen en ambas listas (grandes productores y grandes consumidores a la vez) y jugarán **ambos roles**, sin sustituirse por el siguiente país del ranking.

**8 productores** (ranking por volumen, temporada 2025/26 — fuentes: Statista, USDA/ICO vía agregadores del sector, ver enlaces al final de esta sección): Brasil, Vietnam, Colombia, Indonesia, Etiopía, Uganda, India, Honduras.

**8 consumidores** (ranking por volumen total, no per cápita — los rankings per cápita dan un resultado muy distinto, dominado por países nórdicos como Finlandia/Noruega/Luxemburgo, que aquí se descartan a propósito por tener poblaciones demasiado pequeñas para representar "demanda de mercado"): Estados Unidos, Brasil, Alemania, Francia, Italia, Rusia, Japón, Indonesia.

Nota de fiabilidad: las cifras de producción varían algo según la fuente/temporada consultada (algunos rankings ponen a México o Perú por delante de Honduras en el 8º puesto) — si se quiere cerrar el ranking definitivo contra una única fuente autorizada (ICO/USDA) antes de comprometerlo al diseño, es un paso pendiente, no ya resuelto aquí.

#### 10.2 Ideas de diseño para el doble rol de Brasil e Indonesia
Propuesta (no de Chemi, aportada en la conversación al resolver el solapamiento — a evaluar):
- **Como tablero de jugador (rol productor):** ningún cambio de concepto respecto a los otros 6 países productores — Brasil/Indonesia son simplemente dos tableros asimétricos más entre los 8 disponibles.
- **Como nodo del mapa (rol consumidor):** un país que es simultáneamente tablero-de-jugador-disponible y nodo-de-demanda-en-el-mapa abre una pregunta de diseño interesante: ¿puede un jugador que eligió jugar como "Brasil" vender también en el nodo "Brasil" del mapa (vendiéndose a sí mismo/a su propio mercado doméstico), o ese nodo se bloquea/rota para quien juega ese país? Un precedente cómodo de otros euros: tratarlo como **ventaja de mercado doméstico** — el jugador que juega Brasil podría vender en el nodo Brasil con mejor precio o sin coste de "exportación" (si esa mecánica llega a existir), mientras que el resto de jugadores venden ahí en igualdad de condiciones que en cualquier otro nodo. Esto convierte el solapamiento en una ventaja temática con sentido narrativo (el productor también es su propio mejor cliente) en vez de en un conflicto de reglas a resolver con una excepción rara.
- Con solo 4 jugadores activos sobre 8 tableros posibles, es probable que en la mayoría de partidas Brasil/Indonesia como tablero de jugador y como nodo de mapa ni siquiera coincidan en la misma sesión — la regla de arriba solo se activa cuando alguien elige explícitamente jugar uno de esos dos países.

Fuentes consultadas para el ranking (julio 2026): [Top 10 Coffee Producing Countries in 2025 — statranker.org](https://statranker.org/economy/top-10-coffee-producing-countries-in-2025-a-global-perspective/), [Leading coffee producers globally 2025/26 — Statista](https://www.statista.com/statistics/277137/world-coffee-production-by-leading-countries/), [List of countries by coffee production — Wikipedia](https://en.wikipedia.org/wiki/List_of_countries_by_coffee_production), [Ranked: Which Country Consumes the Most Coffee? — Visual Capitalist](https://www.visualcapitalist.com/ranked-which-country-consumes-the-most-coffee/), [Coffee Consumption by Country 2026 — World Population Review](https://worldpopulationreview.com/country-rankings/coffee-consumption-by-country).

### 11. Estructuras construibles: laboratorio de investigación y defensas contra eventos
Idea de Chemi (inspirada en XCOM: Enemy Unknown y StarCraft): añadir una acción de "construir estructura", incluyendo un laboratorio de investigación y estructuras que protejan al jugador frente a eventos aleatorios negativos, con posibilidad de mejorar dichas estructuras.
- **Encaje técnico:** son en realidad dos piezas separables:
  - **Construir estructuras** ya tiene un hueco real en el código: `jugador.activos.cafeterias_propias` existe en `game.js` desde antes de esta sesión, pero no tiene ninguna acción asociada (ni botón, ni `validateAction`, ni lógica en `actions.js`) — es un campo muerto esperando esta mecánica. Encaja también con #8 (losetas de infraestructura), que ya proponía representar edificios como piezas físicas en vez de "comprar y activar un flag".
  - **Defensa/mitigación frente a eventos** conecta directamente con el sistema de `eventosRonda` ya implementado (#3, con efectos absolutos como "-2 sacos de Robusta"): una estructura defensiva podría reducir o anular el efecto absoluto de una carta de evento concreta (p. ej. "con el Almacén Reforzado construido, Plagas pierde solo -1 saco en vez de -2"), lo cual sigue perfectamente la regla de enteros — son tablas de excepción, no multiplicadores nuevos.
  - El "laboratorio de investigación" en sí mismo es la base de la idea #12 de Chemi (justo debajo) — mejor pensarlas juntas.

### 12. Acciones de investigación: mejorar silos o crear cafés mezcla
Idea de Chemi: una acción de "investigación" (posiblemente vía el laboratorio de la idea #11) que permita, por ejemplo, aumentar la capacidad de los silos más allá del tope actual, o crear un nuevo tipo de café resultado de mezclar dos variedades existentes.
- **Encaje técnico:** tiene dos mitades con dificultad muy distinta:
  - **Mejorar silos vía investigación** es sencillo de encajar: `almacenamientoConfig` ya define `capacidadPorSilo`/`limiteSilos` como constantes en `game.js` — una mejora de investigación podría simplemente desbloquear un `limiteSilos` mayor o un `capacidadPorSilo` mayor, en la misma línea de "tabla de tramos" que ya usa el resto del motor.
  - **Café mezcla de 2 variedades** es la parte más delicada de las cuatro ideas frente a la regla de enteros del documento: hay que decidir con qué proporciones se mezclan los sacos (¿1:1 fijo, como una receta más de #5? ¿proporción libre, que puede acabar en fracciones de saco?) y qué pasa con el precio de venta de un café "sin variedad pura" (el `preciosMercado` actual está indexado por las 3 variedades existentes A/B/E, un cuarto "tipo mezcla" necesitaría su propio precio o entrar en el track de una de las variedades base). Recomendación si se retoma: tratar cada mezcla como una receta más de #5 (p. ej. "2 sacos Robusta + 1 saco Arábica → 2 sacos Blend", lote fijo, sin proporciones libres) para no reabrir el problema de fracciones que el resto del roadmap ya resolvió.

---

## Resumen de prioridad sugerida

1. ~~**Antes que nada:** aplicar la regla de enteros/tablas a lo que ya existe (precio de mercado, rendimientos, dinero) — esto es limpieza de deuda de diseño, no una feature, pero bloquea todo lo demás si se deja para el final.~~ ✅ Hecho (track de precios, ver #1).
2. ~~**Corto plazo, bajo esfuerzo, alto impacto en "sensación de juego de mesa":** track de precios físico (#1), cartas de evento (#3).~~ ✅ Hecho.
3. ~~**Con la reputación con clientes ya planeada:** implementarla directamente como carril de casillas (#4) en vez de contador, para no tener que rehacerla después.~~ ✅ Hecho (2026-07-20) — el sistema se diseñó y construyó desde cero directamente como carril, sin pasar por un contador intermedio.
4. ~~**Cuando se aborden contratos e inversiones:** migrarlos a representación de carta/loseta (#5, #6, #8) en vez de solo estado interno — así el salto a mesa física, cuando llegue, es una traducción directa y no un rediseño.~~ ✅ Hecho (2026-07-20) — las tres piezas completadas:
   - #5 (recetas de procesado) → ✅ Hecho (2026-07-20).
   - #6 (contratos como cartas físicas) → ✅ Hecho (2026-07-20).
   - #8 (losetas de infraestructura) → ✅ Hecho (2026-07-20).

### Estado actual (2026-07-20)
**Roadmap original completo:** #1 (track de mercado), #3 (cartas de evento), #4 (reputación de clientes como carril por categoría), #5 (recetas de procesado en lote fijo), #6 (contratos como cartas físicas con pago y caducidad fijos), #8 (losetas de infraestructura con grid 3x3 y adyacencia). No queda nada pendiente del roadmap original de `2026_07_18_IDEASCLAUDE.md`.

Lo único abierto ahora son las ideas nuevas propuestas por Chemi (#9-#12, ver sección siguiente), que no forman parte del roadmap comprometido — quedan como propuestas a evaluar cuando se decida retomarlas.
