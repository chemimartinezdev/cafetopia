# Cafetopia - Ideas para retomar el proyecto

Este documento recoge una propuesta practica para volver a mover el proyecto sin perder el foco. La idea no es anadir mecanicas por anadir, sino reforzar el nucleo jugable y elegir bien la siguiente expansion.

## Prioridad recomendada

### 1. Consolidar el nucleo actual
Antes de abrir sistemas nuevos grandes, conviene asegurar que las mecanicas ya implementadas funcionan bien juntas:

- mercado dinamico
- eventos de ronda
- contratos
- procesamiento
- almacenamiento y silos
- ritmo general de la partida

Preguntas a validar:

- El dinero inicial permite decisiones interesantes o ahoga demasiado pronto?
- Las 8 rondas dan margen para estrategias distintas o fuerzan siempre la misma linea?
- El almacenamiento mete tension tactica o castiga en exceso?
- Los contratos compensan realmente el tiempo y coste de prepararlos?

### 2. Mejorar la base tecnica
El proyecto ya es jugable, pero mucha logica sigue mezclada con la interfaz. Para poder iterar mejor en el diseno, merece la pena reforzar la separacion entre reglas y UI.

Prioridades tecnicas:

- mover mas logica pura a `rules.js`
- revisar las validaciones de `sync.js`
- alinear multijugador y estado local
- ampliar tests de reglas
- corregir problemas de encoding en archivos de texto

### 3. Revisar el multijugador antes de crecer
La parte de red parece anadida despues del prototipo local. Antes de meter mecanicas nuevas, conviene comprobar que:

- las acciones remotas validan el mismo modelo que el juego real
- las claves de inventario y activos son consistentes
- los snapshots no esconden errores de sincronizacion

## Primera expansion recomendada

### Reputacion con clientes
Es la mejor candidata para retomar el proyecto porque:

- encaja con el sistema de contratos ya existente
- anade estrategia a medio plazo
- diferencia estilos de juego
- no obliga a rehacer toda la economia

Version minima recomendada:

- la reputacion es por jugador y por cliente
- al cumplir un contrato, ganas `+1` reputacion con ese cliente
- al expirar un contrato de ese cliente, puedes perder `-1`
- ciertos umbrales desbloquean bonos simples

Bonos sugeridos:

- nivel 1: `+5%` al pago del contrato
- nivel 2: `+1 PV` extra al cumplir
- nivel 3: acceso a contratos permanentes o mas estables

Objetivo de diseno:

- premiar especializacion sin volver el juego demasiado complejo

## Ideas nuevas con mejor encaje

### 1. Contratos encadenados
Cumplir un contrato de un cliente puede desbloquear otro mejor del mismo cliente.

Ventajas:

- da sensacion de progresion
- aprovecha el sistema de contratos existente
- genera decisiones de especializacion

Ejemplo:

- cumples un contrato pequeno de Boutique Local
- en la siguiente reposicion puede aparecer uno mediano de ese mismo cliente
- si mantienes la relacion, puedes llegar a un contrato permanente

### 2. Especializacion de empresa
Cada jugador elige una orientacion que modifica su estilo de juego.

Opciones ejemplo:

- exportador: mejor venta de grano verde
- tostador: menor coste o mejor rendimiento de procesado
- premium: mejor pago en artesanal y Geisha

Ventajas:

- aumenta la rejugabilidad
- hace que dos jugadores no sigan siempre el mismo plan
- cambia prioridades sin anadir demasiadas reglas

### 3. Eventos con contramedida
En vez de limitarse a sufrir el evento, el jugador puede reaccionar.

Ideas:

- pagar dinero para reducir el impacto
- gastar 1 PA para mitigar un efecto negativo
- usar un edificio o mejora para inmunizar cierto tipo de evento

Ventajas:

- mantiene el espiritu eurogame
- reduce la sensacion de arbitrariedad
- convierte el evento en decision, no solo en castigo

### 4. Mercado por segmentos
Separar la venta en dos canales puede dar mucha profundidad con poco coste de implementacion.

Propuesta:

- mercado rapido: venta inmediata, peor precio
- mercado premium: mejor precio, cupo limitado o requisitos de calidad

Ventajas:

- mejora las decisiones de timing
- da mas valor al cafe procesado o de calidad
- refuerza el tema economico

### 5. Objetivos privados
Cada jugador recibe metas adicionales que cambian la forma de puntuar.

Ejemplos:

- completar X contratos premium
- vender mas Geisha que el rival
- terminar con menos penalizaciones de almacen
- construir al menos 2 infraestructuras

Ventajas:

- anade variedad entre partidas
- da direccion estrategica desde el inicio
- se puede implementar sin tocar demasiado el nucleo

## Ideas que dejaria para mas adelante

Estas ideas pueden ser buenas, pero ahora mismo las dejaria fuera de la siguiente fase:

- arbol tecnologico grande
- comercio libre entre jugadores
- muchos edificios a la vez
- tercer tipo de procesado complejo

Motivo:

- anaden bastante complejidad
- pueden tapar problemas del nucleo
- requieren mas balance y mas interfaz

## Hoja de ruta sugerida

### Fase 1. Estabilizacion

- limpiar inconsistencias entre local y multijugador
- mover reglas a logica pura reutilizable
- arreglar encoding y textos
- reforzar tests de reglas

### Fase 2. Ajuste del nucleo

- revisar economia inicial
- ajustar contratos
- revisar ritmo de ronda y fin de partida
- probar aperturas distintas de juego

### Fase 3. Expansion pequena

- implementar reputacion con clientes
- anadir feedback visual de niveles o bonos
- probar si genera decisiones nuevas reales

### Fase 4. Segunda capa de profundidad

- contratos encadenados
- especializacion de empresa
- eventos con contramedida

## Recomendacion corta

Si hubiera que escoger una unica direccion clara:

1. estabilizar reglas y multijugador
2. balancear el nucleo actual
3. implementar reputacion con clientes como primera expansion

Esa ruta parece la mas solida para convertir el prototipo en un juego mas consistente sin perder agilidad.
