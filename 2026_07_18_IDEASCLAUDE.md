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

### 1. Mercado como track físico, no como fórmula
En vez de calcular el precio con factores, usar un **track de precios** por variedad: una fila de casillas con valores fijos (ej. 8, 7, 7, 6, 6, 5...), y un marcador que se mueve 1 o 2 casillas según eventos concretos ("baja 1" por sobreoferta, "sube 1" en ronda 5+). Es literalmente lo que ya proponía el README, pero llevado también al precio base, no solo a las bonificaciones.
- **Por qué encaja con mesa:** un marcador que se mueve por un track es la mecánica más estándar y legible del género (Puerto Rico, Race for the Galaxy, Agricola). Cero cálculo.
- **Cómo migra desde el digital:** la app puede seguir generando la tabla con la fórmula actual *en tiempo de diseño* (para balancear), pero en tiempo de juego solo consulta la tabla precalculada. Esto también simplifica el propio código.

### 2. Dados en vez de rendimientos fraccionarios
Si en algún momento se quiere introducir variabilidad en la cosecha (algo típico del género: mala cosecha vs. buena cosecha), la tentación digital es "×0.8 rendimiento". En mesa, eso se resuelve con un dado o una tabla de resultado por variedad:
- Robusta: 1d6 → 1-2: cosecha normal, 3-5: +1 saco, 6: +2 sacos.
- Nunca "×1.2 sacos", siempre "+N sacos" en tabla.
- **Por qué encaja:** aporta la misma tensión (incertidumbre en la producción) sin romper la regla de enteros, y además añade un elemento táctil (tirar dados) que es puro placer de juego de mesa, algo que el digital no necesita pero la mesa premia.

### 3. Cartas de evento en vez de "eventos globales con % de efecto"
El README ya propone eventos (plagas, lluvias, pico de demanda...) con efectos en porcentaje. Para mesa, cada evento debería ser una carta con un efecto absoluto y simple: "Plaga de Robusta: pierdes 2 sacos de Robusta verde" en vez de "−30% producción". Esto es coherente con la premisa 0, pero merece mención aparte porque cambia el *tono*: las cartas de evento son objetos físicos coleccionables, dan variedad visual a la mesa, y permiten mezclar mazos (expansión modular) sin tocar código.
- **Bonus de diseño:** con cartas físicas puedes hacer un mazo con distribución controlada (por ejemplo, solo 2 cartas "malas" por cada 6), algo que un `Math.random()` no te garantiza de forma intuitiva para el jugador.

### 4. Ficha de reputación físico: pasaporte de cliente
Para el sistema de reputación con clientes (ya en el roadmap), en vez de un contador numérico por cliente, usar un **tablero de reputación tipo "casillas de sello"**: cada vez que cumples un contrato de un cliente, avanzas una ficha por un carril corto (3-4 casillas) hasta un tope que da el bono. Es la versión física de una barra de progreso, pero con una casilla final claramente marcada como "cliente fiel" (en vez de calcular "nivel 3 = +X%").
- **Encaje con mesa:** un carril corto con 3-4 paradas es mucho más manejable en una mesa que "acumula puntos de reputación y compara contra umbrales" — es lo mismo pero tangible.

### 5. "Recetas" de procesado en carta, no en fórmula de coste
Actualmente el procesado (artesanal/industrial) tiene coste y capacidad calculados. Para mesa, cada tipo de procesado podría representarse como una **carta de receta**: "3 sacos verdes → 2 sacos tostados, coste 30€, requiere tostadora". Esto hace que añadir un tercer tipo de procesado (fermentado, mencionado en el README como idea futura) sea tan simple como imprimir una carta nueva, sin tocar ninguna fórmula ni preocuparse de que la conversión dé fracciones de saco.
- **Ventaja añadida:** las cartas de receta se pueden repartir de forma asimétrica entre jugadores (una mecánica de especialización de empresa, ya mencionada en las ideas previas) sin duplicar reglas — cada jugador simplemente tiene acceso a un subconjunto de cartas de receta distintas.

### 6. Contratos como cartas con "coste de oportunidad" visible, no como lista dinámica
Los contratos ya existen como sistema, pero para mesa conviene que cada contrato sea una carta física con: variedad requerida, cantidad (entera, claro), pago fijo y una "fecha de caducidad" representada por un marcador de ronda en la propia carta (no un contador oculto en el estado). Esto hace que la decisión de "me comprometo a esto o no" sea visualmente evidente sin mirar ningún panel de estado — la información vive en el objeto físico, como en Agricola o Puerto Rico.

### 7. Doble uso del dinero como recurso *y* como marcador de PV — evitar solaparlo con fichas
Si Puntos de Victoria y dinero van a convivir en la mesa física, hay que evitar que se confundan visualmente. Sugerencia: usar dinero en billetes de colores por denominación (5/10/50, ya cubierto en la premisa 0) y PV en un track separado tipo tablero de puntuación perimetral (como en la mayoría de euros modernos), nunca fichas del mismo color/material que el dinero. Esto no es una mecánica nueva, es una nota de producción física, pero conviene decidirlo ahora porque condiciona cómo se diseñan los futuros contadores en el digital (para que el digital "enseñe" al jugador la misma separación visual que tendrá la caja física).

### 8. Losetas de infraestructura con orientación/rotación como mecánica de espacio
Las inversiones/edificios propuestas en el README (cafetería, centro de procesamiento, almacén) podrían representarse como **losetas físicas** que ocupan espacio en un tablero personal con una cuadrícula pequeña (ej. 3x3), en vez de solo "compras y activas un flag". Esto introduce una capa espacial ligera (qué loseta encaja dónde, si hay sinergias por adyacencia) que es una mecánica muy propia de juegos de mesa modernos y que el todo-digital raramente aprovecha porque no hay fricción física real en colocar iconos en pantalla. Ojo: esto añade complejidad real, encaja mejor como módulo opcional avanzado, no en el núcleo.

---

## Resumen de prioridad sugerida

1. **Antes que nada:** aplicar la regla de enteros/tablas a lo que ya existe (precio de mercado, rendimientos, dinero) — esto es limpieza de deuda de diseño, no una feature, pero bloquea todo lo demás si se deja para el final.
2. **Corto plazo, bajo esfuerzo, alto impacto en "sensación de juego de mesa":** track de precios físico (#1), cartas de evento (#3).
3. **Con la reputación con clientes ya planeada:** implementarla directamente como carril de casillas (#4) en vez de contador, para no tener que rehacerla después.
4. **Cuando se aborden contratos e inversiones:** migrarlos a representación de carta/loseta (#5, #6, #8) en vez de solo estado interno — así el salto a mesa física, cuando llegue, es una traducción directa y no un rediseño.
