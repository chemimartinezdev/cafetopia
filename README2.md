# Cafetopia - Proximos pasos logicos

Este documento resume una ruta corta y pragmatica para continuar el desarrollo del prototipo.

## Objetivo de corto plazo
- Definir el final de partida y la condicion de victoria.
- Convertir el prototipo en una partida completa y repetible.

## Paso 1: Condicion de fin y victoria
- Regla de fin (doble disparador):
- Fin si `ronda >= X` y (alguien cumple `8` contratos o alguien llega a `20 PV`).
- Fin si el mismo jugador cumple `8` contratos y llega a `20 PV` (sin condicion de ronda).
- Valores provisionales:
- `X` (rondas): 8 (provisional)
- `contratos`: 8
- `PV`: 20
- Implementar:
  - Contador de rondas maximo u objetivo de PV.
  - Pantalla final con ganador y resumen.
  - Bloqueo de acciones despues de terminar.
- Archivos probables:
  - `actions.js` (logica de fin de ronda y cierre de partida)
  - `index.html` (modal o panel de fin de partida)
  - `styles.css` (estilos de la pantalla final)

## Paso 2: Economia de mercado (precios variables)
- Cambiar `precioVentaEmergencia` para que dependa de la ronda y del stock total.
- Usar niveles discretos de precio (track) en vez de formulas complejas.
- Mostrar el precio actual por variedad en UI.
- Archivos probables:
  - `game.js` (estado de mercado y reglas)
  - `actions.js` (venta calcula precio dinamico)
  - `index.html` + `styles.css` (panel de precios)

## Paso 3: Eventos de ronda
- Al iniciar ronda, disparar un evento global (plagas, lluvias, etc).
- Aplicar impacto solo esa ronda.
- Mostrar el evento en el log y en un banner.
- Archivos probables:
  - `actions.js` (hook en `iniciarRonda`)
  - `game.js` (lista de eventos y efectos)
  - `index.html` (banner o tarjeta de evento)

## Paso 4: Reputacion con clientes
- Guardar progreso por cliente.
- Aplicar descuentos/bonos al cumplir contratos repetidos.
- Archivos probables:
  - `contratos.js` (estructura y calculo de pago)
  - `actions.js` (actualizacion de reputacion)

## Paso 5: Inversiones/edificios
- Agregar nuevas mejoras permanentes (cafeteria, centro de procesamiento).
- Limite por jugador y coste alto.
- Archivos probables:
  - `game.js` (activos, costes y efectos)
  - `index.html` (botones y panel)

## Paso 6: Balance y UX
- Ajustar costes, pagos y rendimientos.
- Simplificar textos y evitar sobrecarga en turnos tempranos.
- Revisar logs para que sean claros y cortos.

## Extra (si hay tiempo)
- Guardado/carga de partida local.
- Tutorial corto al iniciar.

---

Si quieres, puedo convertir cualquiera de estos pasos en tareas tecnicas concretas y empezar a implementarlas.
