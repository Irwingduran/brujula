# Landing: reglas que mandan sobre MASTER.md

## Hero (instrumento interactivo)

Patrón tomado de UI/UX Pro Max (`--domain landing "interactive product demo hero"`):
**Product Demo**. Se usa porque ver cómo un caso se convierte en plan explica Brújula mejor que
una ilustración fija.

- **El titular es el instrumento (4 de noviembre).** La promesa viene partida en sus dos mitades y
  entre ellas pasa el eje de la brújula: arriba, «qué arreglar primero», en relleno y con el
  subrayado violeta; una línea de horizonte con la aguja asentándose en el norte; abajo, «y qué no
  comprar todavía», **en contorno y no en relleno** (`.hero-contorno`, `-webkit-text-stroke`).
  Ocupa lo mismo y pesa menos, que es exactamente lo que significa «todavía no». El trazo va a
  0.92 de negro, no atenuado: el peso lo quita el contorno, no el contraste. Sin letras N y S: la
  aguja y las dos mitades ya lo dicen. El texto sigue siendo texto —seleccionable y leído por el
  lector de pantalla—, y si el navegador no entiende `-webkit-text-stroke` se ve en relleno.
- Texto, botones y las tres garantías debajo, en una sola columna a la izquierda.
- **El hero explica el producto, no sólo lo promete (7 de noviembre).** Patrón `lead-magnet-form`
  de UI/UX Pro Max: el diagnóstico gratuito *es* el imán, el wizard es el formulario, y lo que
  convierte es enseñar el valor antes de pedir nada. Dos piezas nuevas: (a) la **mecánica en tres
  pasos** con sus tiempos reales —1 minuto, 5 minutos, al terminar—, tomada tal cual de
  `COMO_FUNCIONA.pasos`, bajo una línea divisoria; y (b) el **rótulo «Así se ve tu resultado»**
  encima del instrumento, que lo convierte de panel suelto en muestra de lo que te llevas. La
  mecánica cabe sobre el pliegue a 900 px de alto; por debajo se corta y no pasa nada.
- **Dos columnas desde `lg` (4 de noviembre):** la promesa a la izquierda y el instrumento a la
  derecha, visible sin bajar. Antes el demo empezaba fuera de pantalla en un portátil. El
  instrumento perdió la tarjeta —borde, sombra y fondo opaco— y se quedó con un velo claro: vive
  en la página, al lado de la promesa, y no parece la captura de pantalla de otro producto. Su
  contenido pasó de tres columnas a una sola, de arriba abajo: lo que nos cuentas y lo que vemos →
  la brújula cruza y da el rumbo → el plan. Las dos columnas llevan `min-w-0`: sin eso, el
  contenido del instrumento ensancha la pista de la rejilla y arrastra al texto (se veía a 320 px).
- Con el hero ocupando las dos columnas, la brújula del fondo se recoge a la esquina inferior
  derecha desde `lg` (`.amb-completa`): antes asomaba justo donde ahora vive el instrumento.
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

## Banda de soluciones (4 de noviembre)

Va después de «Todavía no» y antes de «Cómo funciona». El orden es el argumento: primero lo que no
te vamos a vender, luego lo que sí existe cuando el plan lo pide. Tres muestras, no las 29; su
contenido sale de `lib/soluciones-content.ts`, el mismo que `/soluciones`, para que las dos páginas
no se contradigan. Cada tarjeta repite las dos mitades («Hoy» / «Con esto») en chico, sin tachado:
en «Todavía no» la raya cruza tres palabras, aquí cruzaría tres renglones. Levantar con el puntero
y hundirse al tocar, con resorte; con movimiento reducido, quieta.

## El rumbo de la aguja (4 de noviembre)

La aguja del fondo apunta a un rumbo distinto por sección: 32° por sección, con resorte lento, con
`IntersectionObserver` y no con el scroll. No es decoración: la idea del producto es que leer un
negocio da un rumbo. Con movimiento reducido se queda en cero.
