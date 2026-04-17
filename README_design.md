# ☕ Cafetopia - Notas de diseno (borrador)

![Cafetopia banner](banner.jpg)

Este documento recoge la informacion acordada y las dudas actuales para seguir afinando el juego.

## ✅ Estado actual (implementado en el prototipo)
1. Precios de mercado variables
2. Eventos de ronda
3. Limites de almacenamiento (capacidad base, silos, penalizacion por exceso)

## 📈 Precios de mercado variables (resumen tecnico)
La venta de grano usa un precio dinamico por variedad:
`precio = base * factorOferta * factorRonda * factorCompetencia * factorEvento`

Factores actuales:
1. `base`: `precioVentaEmergencia` por variedad
2. `factorOferta`: tramos segun stock total (limites distintos por A/B/E)
3. `factorRonda`: 1.0 hasta ronda 4, 1.1 desde ronda 5, 1.2 desde ronda 8
4. `factorCompetencia`: baja si ambos jugadores tienen stock, sube si solo uno
5. `factorEvento`: multiplicador del evento de ronda

## 🎲 Eventos de ronda (listado)

### ✅ Implementados
1. 🐛 Plagas: -30% produccion de Robusta
2. 🌧️ Lluvias: +20% produccion de Arabica
3. 📈 Pico de demanda: +40% precio de venta
4. 🎉 Festival: +1 PA para todos
5. 🪧 Huelga: -50% rendimiento industrial

### 🧪 Propuestos
1. ❄️ Helada temprana: Produccion Robusta x0.8, Arabica x0.9 esta ronda
2. 🔥 Ola de calor: Produccion Geisha x0.7 esta ronda
3. 🌟 Cosecha excepcional: Produccion de todas las variedades x1.2 esta ronda
4. 🧾 Subvencion agricola: Coste de plantacion -20% esta ronda
5. 🧺 Escasez de sacos: Coste de almacenamiento x1.5 esta ronda
6. ☕ Boom de cafeterias: Precio de venta de grano verde x1.2 esta ronda
7. 🚢 Cierre de puerto: Pago de contratos industriales x0.8 esta ronda
8. 🚚 Innovacion logistica: Coste de almacenamiento -30% esta ronda
9. 🧑‍🌾 Reformas laborales: PA disponibles -1 para todos esta ronda
10. 🎪 Feria internacional: Pago de contratos premium (artesanal) x1.2 esta ronda

## 🧩 Sugerencia clave de diseno (eventos con contramedidas)
Como es un euro, los eventos deberian poder mitigarse con decisiones del jugador.
Opciones propuestas:
1. Fichas de mitigacion (pagar PA/dinero para amortiguar el efecto)
2. Edificios o tecnologias anti-evento
3. Contratos de cobertura (pagar prima, reducir impacto negativo)

## 🧭 Orden acordado para afinar (backlog)
1. Reputacion con clientes
2. Inversiones / edificios
3. Arbol tecnologico (dependiente de edificios)
4. Cafe fermentado

## 🤝 Reputacion con clientes (propuesta base)
1. Reputacion por cliente y jugador
2. Al cumplir contrato, +1 reputacion con ese cliente
3. Bonos sugeridos
4. Nivel 1: +5% pago
5. Nivel 2: +10% pago
6. Nivel 3: el cliente puede generar contratos permanentes para ese jugador

Decisiones abiertas:
1. La reputacion decae si un contrato expira sin cumplirse
2. Reputacion privada por jugador o global
3. Penalizacion por rechazar o expirar muchos contratos

## 🎴 Propuesta: Contrato misterioso (1 de 3)
Idea: junto a contratos fijos visibles, existe un hueco "misterio" por ronda.
Al elegirlo, se revela un set de 3 contratos aleatorios ocultos y el jugador
debe escoger uno. Los otros dos se descartan.

Reglas propuestas:
1. Mantener contratos fijos visibles (como ahora)
2. 1 hueco de contrato "misterio" disponible por ronda
3. Al tomarlo: aparecen 3 contratos ocultos aleatorios
4. El jugador elige 1 y ese contrato queda aceptado
5. No se puede cumplir en el mismo turno en que se elige

Decisiones abiertas:
1. Cuantos contratos fijos se mantienen visibles
2. Si el misterio aparece siempre o solo al liberar el hueco
3. Coste en PA para elegir el misterio (ej. 1 PA)
4. Si los contratos ocultos tienen mas riesgo/recompensa que la media
5. Posible accion de "inspeccionar" (pagar PA para revelar 1 de 3 antes de elegir)

## 🏗️ Inversiones / edificios (propuesta base)
1. Compra con 1 PA y coste alto
2. Limite de 2 edificios por jugador
3. Efecto inmediato o activacion en la siguiente ronda

Ejemplos de edificios:
1. Cafeteria propia: ingreso fijo por ronda
2. Centro de procesamiento: -15% coste de tostado
3. Almacen ampliado: +50 capacidad
4. Centro de investigacion: habilita tech avanzada

## 🌳 Arbol tecnologico (propuesta base)
1. T1 sin requisito
2. T2 requiere Centro de investigacion
3. Coste en dinero + 1 PA por tecnologia

Ejemplos de tecnologias:
1. Semillas mejoradas: +1 saco por cosecha
2. Tostado eficiente: -10€ por saco
3. Logistica: -15% coste almacenamiento
4. Comercio digital: +20% pago contratos

Decisiones abiertas:
1. Arbol por ramas o linea simple
2. Limite de tecnologias por ronda

## 🍯 Cafe fermentado (propuesta base)
Concepto:
1. Tercer procesamiento intermedio, con reposo de 1 ronda
2. Precio medio-alto con coherencia tematica

Reglas propuestas:
1. Requiere edificio "Fermentador"
2. Coste de procesado medio
3. Duracion 1 ronda
4. Multiplicador de precio 2.5
5. Rendimiento 1.0
6. Variedades sugeridas: Arabica y Geisha

Decisiones abiertas:
1. Permitir o no Robusta
2. Aplica a contratos, mercado, o ambos
3. Capacidad de fermentacion por ronda (limite o no)
