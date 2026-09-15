# Cafetopia — Reglas actuales del juego (snapshot técnico)

> Documento generado a partir del código fuente real (`game.js`, `rules.js`, `actions.js`, `contratos.js`, `network-integration.js`) en la rama `main`, tras la recalibración de sept. 2026 (Geisha jugable, victoria por dinero, oxígeno de caja, 12 rondas). Pensado como referencia completa para análisis de diseño/balance por un tercero (humano o IA) que no tiene acceso al código.

---

## 1. Estructura general de la partida

- **Duración fija**: la partida dura siempre **12 rondas** (`maxRondas`). Al llegar a la ronda 12 termina, sin excepción ni condición de victoria anticipada.
- **Dinero inicial**: cada jugador empieza con **6000 €**.
- **PA (Puntos de Acción) por ronda**: cada jugador recibe **3 PA** al inicio de cada ronda (modificable por el evento "Festival", +1 PA esa ronda).
- **Turnos**: alternados. Casi toda acción que cuesta PA hace pasar el turno automáticamente al rival. Excepciones sin coste de turno: pedir el préstamo, y la primera venta "gratis" del turno (0 PA).
- **País asimétrico**: antes de la ronda 1 cada jugador elige (o sortea) un tablero de país con 1-2 bonus temáticos fuertes (ver sección 3).
- **Flujo de ronda**: se resuelven las cosechas que maduran (con el evento de la ronda que **acaba**, no el nuevo), avanza el número de ronda, se alterna quién empieza, se sortea el evento de la nueva ronda, se recalculan precios de mercado, se reparten los PA, se cobra mantenimiento de almacén y renta de infraestructura, y se reponen/expiran contratos.
- **Fin de partida y ganador**:
  1. Se liquidan los préstamos pendientes (se resta la devolución a quien lo tomó) **antes** de comparar a los jugadores.
  2. Gana quien tenga **más dinero**.
  3. Empate en dinero → gana quien tenga **más contratos completados**.
  4. Empate también ahí → gana quien tenga **más valor de inventario** (liquidado a precio de mercado del verde).
  5. Los **Puntos de Victoria/prestigio no deciden nada**: son un contador informativo que solo otorgan los contratos.

---

## 2. Variedades de café

| Variedad | Coste plantar | Rondas hasta cosecha | Sacos/parcela | Coste real €/saco | Precio venta emergencia (base) | Coste almacenaje €/saco/ronda |
|---|---|---|---|---|---|---|
| **Robusta** | 500 € | 1 | 5 | 100 € | 160 € | 20 € |
| **Arábica** | 1000 € | 2 | 3 | ≈333 € | 530 € | 30 € |
| **Geisha** | 2000 € | 3 | 2 | 1000 € | 1600 € | 40 € |
| **Blend** | no se planta | — | — (se fabrica) | ≈178 €* | 1000 € | 35 € |

\* Coste de Blend = ingredientes (2 Robusta + 1 Arábica por cada 3 sacos producidos) + la inversión fija de desbloquearlo (ver Blend abajo).

**Jerarquía de precios de venta**: Robusta < Arábica < Blend < Geisha, deliberada.

**Blend de la Casa**: no se cultiva. Se fabrica con la receta `BLEND_CASA`: consume **2 sacos de Robusta + 1 de Arábica → produce 3 de Blend** (sin pérdida de masa), coste de proceso 20 €/saco de entrada, 1 PA. Requiere:
1. Tener construida la loseta **Laboratorio**.
2. Haber investigado la mejora "Desarrollar el Blend de la Casa" (coste único 2000 €).
3. El Blend solo se puede vender **en verde** — no existe versión tostada de Blend.

---

## 3. Tableros de país (asimetría)

Cada país da 1-2 bonus fuertes y un texto de lore. Se elige una vez al inicio de la partida.

| País | Bonus |
|---|---|
| **Brasil** | Robusta: plantar 500€ → 400€ |
| **Vietnam** | Empieza con la tostadora de Robusta ya construida (ahorra 1500€) |
| **Colombia** | Arábica: +40€/saco al vender en el mercado de emergencia (570€ en vez de 530€) |
| **Indonesia** | Tostado Industrial: −5€/saco procesado (25€ en vez de 30€) |
| **Etiopía** | Geisha: plantar 2000€ → 1600€ |
| **Uganda** | Robusta: 5 → 6 sacos por parcela |
| **India** | Tostadora de Arábica: 2000€ → 1700€ |
| **Honduras** | Arábica crece en 1 ronda en vez de 2, pero cuesta 2000€ en vez de 1000€ al plantar (mismo coste efectivo por saco-ronda que la Arábica estándar, solo más rápida) |

---

## 4. Mejoras e investigación

Dos edificios desbloquean sendos árboles de mejora, cada mejora cuesta dinero + 1 PA.

### Laboratorio (coste construir: 5000€) → Investigación de variedades
Coste por defecto de cada mejora: **1200 €**.

- **Robusta resistente** (repetible): +1 saco por parcela de Robusta.
- **Arábica productiva** (repetible): +1 saco por parcela de Arábica.
- **Vivero de Geisha** (repetible): −400€ al plantar Geisha.
- **Arábica de ciclo corto** (única): Arábica crece 1 ronda menos.
- **Marca de Robusta** (repetible): +10€/saco al vender Robusta en emergencia.
- **Desarrollar el Blend de la Casa** (única, coste propio 2000€): desbloquea la receta de Blend.

> Los deltas de estas mejoras se suman sobre lo que se **plante a partir de ahora**; no afectan retroactivamente a parcelas ya sembradas.

### Taller (coste construir: 5000€) → Mejoras de infraestructura
- **Silos**: `+3 sacos por silo` (1500€, repetible) / `+1 al máximo de silos` (2500€, hasta 3 veces → máximo de 5 a 8 silos).
- **Tostadoras**: `−300€ en cada tostadora aún no comprada` (1000€, única) / Industrial +1 saco por lote (2000€, única) / Artesanal −10€/saco procesado (2000€, única).
- **Losetas** (requieren tener ya la loseta base): Cafetería +15€/saco extra de venta de verde (1800€) / Centro de Procesamiento +10€/saco extra de descuento (1800€) / Almacén Ampliado +50 sacos extra de capacidad (1800€).
- **Defensa contra eventos**: Plagas mitigada de −2 a −1 saco (1500€, única) / Huelga mitigada de −5 a −3 sacos (2000€, única).

---

## 5. Procesamiento (verde → tostado)

| Proceso | Tostadora | Coste/saco | Lote entrada→salida | Límite de lotes/acción | PA |
|---|---|---|---|---|---|
| **Tostado Artesanal** | 2000 € | 35 € | 5 → 4 sacos (pierde 20%) | sin tope | 1 |
| **Tostado Industrial** | 5000 € | 30 € | 10 → 9 sacos (pierde 10%) | máx. 2 lotes (20 sacos verdes) | 1 |
| **Blend de la Casa** | no requiere | 20 € | 3 → 3 (sin pérdida) | sin tope | 1 |

- La tostadora es **por variedad de grano**, no por proceso: comprada una vez, sirve para tostar esa variedad tanto en artesanal como en industrial.
- Coste de tostadoras: Robusta 1500€, Arábica 2000€, Geisha 2500€ (ajustable por país/mejoras).
- **Alquiler forzoso**: si no tienes la tostadora de una variedad pero el rival sí, puedes procesar igualmente pagando una tarifa que va íntegra al dueño. La tarifa depende del **grano** (escala con el coste de montar esa tostadora) y del **proceso** (el artesanal cuesta más alquilar que el industrial, porque paga más por saco en los contratos):

  | Grano | Alquiler Industrial | Alquiler Artesanal |
  |---|---|---|
  | Robusta | 250 € | 350 € |
  | Arábica | 350 € | 500 € |
  | Geisha | 450 € | 600 € |
- El café tostado se vende siempre a **precio del verde × 1.3** en el mercado de emergencia — es la "red de seguridad", deliberadamente peor que cualquier contrato.

---

## 6. Mercado de emergencia (venta libre)

El precio real de venta de cada saco se calcula como:

```
precio = max(1, round(basePrice × factorOferta × factorRonda × factorCompetencia × factorEvento))
```

- **Factor de oferta** (según stock total de esa variedad entre todos los jugadores, con tramos propios por variedad): `1.15` (stock bajo) → `1.0` (medio) → `0.85` (alto) → `0.7` (sobreoferta).
- **Factor de ronda**: `1.0` (rondas 1-4) → `1.1` (rondas 5-7) → `1.2` (ronda 8 en adelante).
- **Factor de competencia** (nº de jugadores con stock de esa variedad): `1.05` (solo tú) → `1.0` (nadie) → `0.95` (2+ jugadores, precio baja por saturación).
- **Evento "Pico de demanda"**: +20€/saco fijo, se suma al final (no multiplica).

Rango del multiplicador combinado: de **0.665×** (peor caso: sobreoferta + máxima competencia) a **1.449×** (mejor caso: poca oferta + ronda tardía + sin competencia).

**Precios base actuales** (recalibrados para garantizar +20-30% de margen sobre el coste real en condiciones normales de mercado, no en el peor caso extremo):

| Variedad | Precio base | Coste real/saco | Margen normal |
|---|---|---|---|
| Robusta | 160 € | 100 € | +20-30% en caso normal |
| Arábica | 530 € | ≈333 € | +20-30% en caso normal |
| Geisha | 1600 € | 1000 € | +20-30% en caso normal |
| Blend | 1000 € | ≈178 € | amplio (justificado por la barrera de entrada) |

> En el peor caso extremo (sobreoferta + máxima competencia simultánea) el precio puede acercarse al coste sin llegar a ser una pérdida sistemática como ocurría antes de esta recalibración.

Existe además un "track de precios físico" de 8 casillas por variedad (para representación visual tipo tablero), que no cambia el precio real, solo su lectura aproximada.

---

## 7. Contratos

Siempre hay **8 contratos visibles** simultáneamente:
- **6 temporales**, con una cuota fija: **2 pequeños + 2 medianos + 2 grandes** en todo momento (al expirar uno se repone respetando esa cuota).
- **2 permanentes**, que nunca caducan (uno de categoría mediana, otro de categoría grande, sorteados de las mismas plantillas que los temporales).

### Duración de los temporales
- Pequeños: 2-3 rondas de vida.
- Medianos: 3-4 rondas.
- Grandes: 4-5 rondas.
(La caducidad se fija como "ronda N" en el momento de crear el contrato, no como contador decreciente.)

### Ejemplos de plantillas y pagos actuales

**Pequeños** (1-4 sacos): 1 saco verde (Robusta 500€/Arábica 950€/Geisha 2600€) · 2 sacos verde (700€/1650€) · 3 sacos tostado artesanal (1600€/3350€) · 4 sacos verde Robusta (1400€).

**Medianos** (5-8 sacos): 5 sacos verde (1600€/3950€/10600€) · 6 sacos tostado artesanal (Arábica 6100€/Geisha 16150€) · 7 sacos tostado industrial (2600€/6250€) · 8 sacos verde (2200€/5950€).

**Grandes** (9-12 sacos): 9 sacos tostado industrial (4100€/8750€) · 10 sacos verde (Robusta 3500€/Geisha 21500€) · 11 sacos tostado artesanal (Arábica 11600€/Geisha 30000€) · 12 sacos tostado industrial Robusta (5250€).

### Prestigio (PV) que da cada contrato
- Cantidad ≤ 2 sacos → 1 PV.
- Categoría "grandes" → `3 + floor(cantidad/4)` PV.
- Resto → `2 + floor(cantidad/3)` PV.

### Reputación de clientes
Cada jugador tiene 3 "carriles" (pequeños/medianos/grandes) de 4 casillas cada uno. Cada contrato cumplido de esa categoría avanza 1 casilla; al llenar el carril se cobra un bono fijo (900€ pequeños / 4100€ medianos / 6650€ grandes) y el carril se reinicia a cero.

---

## 8. Préstamo ("oxígeno de caja")

- Un jugador puede pedir **una sola vez** en toda la partida un préstamo de **3000€** inmediatos.
- No cuesta PA ni cambia el turno.
- Al final de la partida se le descuentan **3600€** (interés del 20%) antes de calcular el ganador.
- Es pensado como colchón anti-quiebra, no como jugada estratégica ofensiva.

---

## 9. Infraestructura (grid personal)

Cada jugador tiene un grid de **3×3 casillas**, con un máximo de **4 losetas construidas** por partida (aunque el grid tenga 9 huecos).

- Construir junto a otra loseta ya ocupada (vecino ortogonal, no diagonal) da un bono fijo de **+150€** una sola vez, en el momento de construir.

| Loseta | Coste | Efecto |
|---|---|---|
| **Cafetería Propia** | 2000 € | +15€/saco extra al vender verde, más 500€/ronda de renta pasiva automática (desde la ronda 2) |
| **Centro de Procesamiento** | 6000 € | −10€/saco procesado |
| **Almacén Ampliado** | 4000 € | +50 sacos de capacidad de almacén |
| **Laboratorio** | 5000 € | Desbloquea el árbol de investigación de variedades |
| **Taller** | 5000 € | Desbloquea el árbol de mejoras de infraestructura |

---

## 10. Almacenamiento y penalización por exceso

- Capacidad gratuita base: **20 sacos** (solo cuenta el grano **verde**, no el tostado).
- Silos: 2500€ cada uno, +15 sacos de capacidad cada uno (ampliable a +18 con mejora), máximo 5 silos base (ampliable a 8 con Taller).
- **Hasta 10 sacos de exceso** sobre la capacidad: se paga una tarifa de mantenimiento repartida proporcionalmente por variedad según su `costeAlmacenamiento` (20/30/40€ base).
- **Más de 10 sacos de exceso**: los sacos excedentes se **venden forzosamente al 50%** del precio de mercado normal — no hay opción de negarse.
- Esto se evalúa cada ronda a partir de la ronda 2.

---

## 11. Eventos de ronda

Se sortea 1 evento por ronda de un mazo barajado al inicio de la partida (2 copias de cada uno de los 5 eventos, barajado con semilla determinista compartida entre host y cliente en partidas online).

| Evento | Efecto |
|---|---|
| **Plagas** | −2 sacos en la próxima cosecha de Robusta (mitigable a −1 con la mejora de defensa) |
| **Lluvias** | +1 saco extra en la próxima cosecha de Arábica |
| **Pico de demanda** | +20€ por cada saco vendido esa ronda |
| **Festival** | +1 PA para todos esa ronda |
| **Huelga** | El tostado industrial produce 5 sacos menos esa ronda (mitigable a −3 con la mejora de defensa) |

---

## 12. Acciones disponibles y sus condiciones de legalidad

Todas las acciones (salvo excepciones marcadas) requieren al menos 1 PA disponible:

- **Iniciar ronda**: en la ronda 1 solo el host puede iniciarla; después, requiere que ambos jugadores hayan agotado sus PA y que la pida quien empezó la ronda.
- **Pedir préstamo**: 0 PA, una sola vez por partida.
- **Vender**: la primera venta del turno es gratis (0 PA); las siguientes cuestan 1 PA. Cantidad debe ser ≤ stock disponible. El Blend solo se puede vender en verde.
- **Plantar**: requiere dinero suficiente; el Blend no es plantable.
- **Comprar tostadora**: no se puede duplicar la misma variedad.
- **Procesar café**: cantidad debe ser múltiplo exacto del lote de entrada del proceso, dentro de la capacidad y del límite de lotes si existe; requiere tostadora propia o pagar alquiler al rival.
- **Cumplir contrato**: requiere tener en stock la cantidad y tipo exactos que pide el contrato.
- **Comprar silo**: no se puede superar el límite de silos.
- **Construir loseta**: no se puede superar el límite de 4 losetas; la casilla del grid debe estar libre.
- **Investigar variedad**: requiere Laboratorio construido; las mejoras únicas no se pueden repetir.
- **Mejorar infraestructura**: requiere Taller construido, y si la mejora lo pide, también la loseta base correspondiente (Cafetería/Centro/Almacén).
- **Mezclar Blend**: requiere Laboratorio + receta desbloqueada + stock suficiente de ambos granos de entrada.

---

## 13. Multijugador

El juego soporta partida online host/cliente sobre WebSockets. El host fija la semilla aleatoria de la partida (que determina el orden del mazo de eventos) y el estado inicial; cada acción se propaga al otro jugador y se verifica mediante checksum que ambas copias del estado sigan sincronizadas. Solo el host puede iniciar la primera ronda.

---

## Notas para quien analice este documento

- El diseño está pensado para jugarse también en formato "tablero físico impreso": muchas fórmulas dinámicas (precios de mercado, track de precios) tienen una versión "de carta" fija y precomputada para que sea jugable sin calculadora.
- Los contratos permanentes de Geisha son deliberadamente caros (requieren varias plantaciones y bastante capital inicial) porque no caducan — están pensados como objetivo de medio/largo plazo, no un contrato oportunista de relleno.
- Toda cifra de este documento es el valor vigente en el código en el momento de generar este documento; si se han hecho cambios de balance posteriores, este documento puede haber quedado desactualizado.
