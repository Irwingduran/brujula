# Landing: reglas que mandan sobre MASTER.md

## Hero (instrumento interactivo)

Patrón tomado de UI/UX Pro Max (`--domain landing "interactive product demo hero"`):
**Product Demo**. Se usa porque elegir un síntoma y ver el plan explica Brújula mejor que una
ilustración fija.

- Título editorial a todo lo ancho, dos renglones en escritorio. Texto y botones debajo, a la
  izquierda.
- Debajo, un solo panel (no tarjetas sueltas) con tres zonas: qué te pasa (opciones) · brújula
  (la aguja gira hacia el rumbo) · el plan de ese caso (primero, después, todavía no).
- Los casos salen del catálogo real (`lib/presencia/veredicto.ts` y el ejemplo de RECIBES) y se
  etiquetan como ejemplo. Nada inventado.
- Sin autoplay ni rotación automática de casos (regla UX "Auto-Rotating Content Controls").
- El caso inicial se pinta completo desde el servidor: sin JS se ve el primer plan.
- Cambio de caso: estado semántico inmediato y animación interrumpible (regla "Cancellable State
  Transitions"): `AnimatePresence mode="popLayout"` en el plan, resorte en la aguja, `layoutId` en
  el indicador de la opción elegida.
- Movimiento continuo: sólo la aguja, que tiembla apenas como una brújula real.
- Entrada del texto en CSS (visible sin JS); con movimiento reducido todo queda quieto.
- Botones: área táctil ≥ 44 px; opciones con `aria-pressed` y el plan con `aria-live="polite"`.
