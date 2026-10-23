# Landing: reglas que mandan sobre MASTER.md

## Hero (instrumento interactivo)

Patrón tomado de UI/UX Pro Max (`--domain landing "interactive product demo hero"`):
**Product Demo**. Se usa porque ver cómo un caso se convierte en plan explica Brújula mejor que
una ilustración fija.

- Título editorial a todo lo ancho, dos renglones en escritorio. Texto y botones debajo, a la
  izquierda.
- Debajo, un solo panel (no tarjetas sueltas). Cada caso junta las **dos mitades del diagnóstico
  con el mismo peso**: lo que nos cuentas (adentro, una cita) + lo que vemos por fuera (un
  hallazgo) → la brújula cruza las dos y da el rumbo → el plan (primero, después, todavía no).
  De los tres casos, dos nacen adentro (seguimiento, clientes que no regresan) y uno afuera (Google): la
  landing dice que el diagnóstico empieza por dentro y el hero no debe contradecirlo.
- Los casos salen del catálogo real (`lib/presencia/veredicto.ts`,
  `lib/diagnostico/actions-catalog.ts` y el ejemplo de RECIBES) y se etiquetan como ejemplo.
- **Avance automático con control** (regla UX "Auto-Rotating Content Controls", severidad alta):
  cada caso dura unos 8 s con una barra de progreso en su pestaña; botón de pausa/reanudar con
  `aria-label`; se detiene con el puntero encima, con el foco dentro, fuera de pantalla y con la
  pestaña oculta. Con movimiento reducido no avanza solo (se puede reanudar a mano). Las pestañas
  siguen sirviendo para saltar a un caso.
- Mientras avanza solo, el plan no se anuncia a lectores de pantalla (`aria-live="off"`); en pausa
  sí (`polite`), para no interrumpir cada 8 s.
- El caso inicial se pinta completo desde el servidor: sin JS se ve el primer plan.
- Cambio de caso: estado inmediato y animación interrumpible: `AnimatePresence mode="wait"`,
  resorte en la aguja, `layoutId` en la pestaña activa.
- La brújula del panel es la del fondo en plano (piezas de `components/brujula-svg.tsx`): una sola
  brújula en todo el sitio. Sin números de grados en el panel.
- Movimiento continuo: sólo la aguja, que tiembla apenas como una brújula real.
- Entrada del texto en CSS (visible sin JS); con movimiento reducido todo queda quieto.
- Botones: área táctil ≥ 44 px; pestañas con `aria-pressed`.
