# Brújula

Diagnóstico digital gratuito para pymes en México: qué arreglar primero y qué no comprar todavía.
Next.js 16 (App Router), React 19, Tailwind 4, framer-motion 12, Prisma.

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm build      # prisma generate + next build
```

## FIX_NOTES

- **El hero y su ilustración dependían de JavaScript para verse.** Se dibujaban con `opacity: 0`
  desde el servidor y Motion los mostraba al hidratar; si JS fallaba o tardaba, la primera pantalla
  quedaba vacía. Ahora la entrada es CSS (`.hero-entra`, `.hero-subraya` en `app/globals.css`):
  corre sin JS y con movimiento reducido no se anima, se ve el estado final. El instrumento del
  hero también se pinta completo desde el servidor (primer caso elegido).
- **Textos de menos de 12 px y de cuerpo bajo 16 px en el hero:** el panel usa 16 px y nada baja
  de 12 px.
- **La columna de la brújula cambiaba de ancho** según el texto del rumbo y movía el panel: ahora
  mide 15rem fijos.
- **Etiqueta del botón de pausa equivocada con movimiento reducido:** `useReducedMotion` de Motion
  lee la preferencia en el primer render del navegador; el servidor no la conoce, así que el
  `aria-label` quedaba con el valor del servidor ("Pausar") aunque estuviera en pausa. El hero usa
  `hooks/use-menos-movimiento.ts`, que arranca igual que el servidor y se actualiza al hidratar.
- **Botón del menú con espacios dobles** al convertirse en flex: el texto va en un solo nodo.

- **El botón "Ver qué recibes" era translúcido** y con el fondo nuevo se veía la letra N de la
  brújula a través: ahora es blanco opaco.

- **El contenido se transparentaba detrás del menú** al hacer scroll (fondo al 85 % con blur): la
  barra nueva es blanca sólida.
- **El logo del menú no alineaba con el contenido:** el menú ponía el relleno lateral dentro del
  ancho máximo y las secciones por fuera (24 px de diferencia); ahora usan el mismo.

- **Con movimiento reducido, todas las secciones bajo el hero quedaban invisibles.** `Reveal` usaba
  `useReducedMotion` de Motion, que en el primer render del navegador ya difiere del servidor; React
  no corregía el `opacity: 0` del HTML. Ahora usa `hooks/use-menos-movimiento.ts`.

## DESIGN_NOTES

- **Sistema de diseño:** `design-system/brujula/MASTER.md`, generado con UI/UX Pro Max
  (`search.py --design-system --motion 6`). Se tomó el patrón (hero + valor + CTA arriba y abajo),
  el estilo (minimalismo suizo) y la checklist. No se tomó su paleta (azul + CTA naranja) ni su
  tipografía (Outfit/Work Sans): la marca ya es violeta con un solo acento rosa para "lo que falla",
  en Geist. La adaptación está escrita al inicio del archivo.
- **Fondo 3D: una sola brújula** (`components/ambient-background.tsx`, `app/ambient.css`). Pedida
  explícitamente, así que no se tiró el dado; la receta más cercana es la 1/5 (figuras en CSS 3D),
  con una pieza grande en vez de muchas para no amontonar. Historial: brújulas flotando como
  monedas (se amontonaba) → constelación con esferas armilares → ésta.
  - Capa lejana: carta náutica tenue (anillos de distancia y líneas de rumbo), sólo con scroll.
  - Capa cercana: la brújula acostada en perspectiva (58°) a la derecha y recortada por el borde.
    Piezas a distinta altura con `translateZ`: canto (tres aros apilados), carátula con grados,
    rosa de los vientos, aguja y aro de cristal. El puntero la ladea y el scroll la acuesta; como
    las piezas están a distinta altura, cada una se desplaza distinto.
  - La carátula da una vuelta cada 4 minutos y la aguja casi no se mueve (tiembla ±5°), como una
    brújula real: gira la caja, la aguja sigue al norte.
  - La rosa asoma entre los botones del hero y su panel; el resto se ve a través del cristal del
    panel. Completa en `/`, tranquila en el resto, apagada en `/admin`. En móvil, sin números de
    grados y con la mitad de marcas. Con movimiento reducido, quieta.
- **Hero (tercera versión):** patrón *Product Demo* de UI/UX Pro Max, con reglas propias en
  `design-system/brujula/pages/landing.md`. Título editorial a todo lo ancho en dos renglones (lo
  que sí / lo que no), con "qué arreglar primero" subrayado; texto y botones debajo; y abajo el
  **instrumento** (`components/landing/instrumento-hero.tsx`).
  - Cada caso junta **las dos mitades del diagnóstico con el mismo peso**: lo que nos cuentas
    (adentro, una cita) + lo que vemos por fuera (un hallazgo) → la brújula las cruza y da el
    rumbo → el plan (primero, después, todavía no). La versión anterior se apoyaba casi sólo en
    lo de afuera; ahora dos de los tres casos nacen adentro (seguimiento y clientes que no regresan) y uno afuera
    (Google), igual que el producto, que empieza por dentro.
  - Los casos salen del catálogo real: el ejemplo de RECIBES, `VERDICTS` de
    `lib/presencia/veredicto.ts` y acciones de `lib/diagnostico/actions-catalog.ts`. Las citas
    son ejemplos de cómo responde un dueño y el panel lo dice.
  - **Avanza solo** cada 8 s, con una barra de progreso en la pestaña del caso. Se detiene con el
    botón de pausa, con el puntero encima, con el foco de teclado dentro y fuera de pantalla
    (regla UX "Auto-Rotating Content Controls"). Con movimiento reducido arranca en pausa. Las
    pestañas sirven para saltar a un caso. Mientras avanza solo, el plan no se anuncia a lectores
    de pantalla; en pausa sí.
  - La brújula del panel es la misma del fondo, en plano: carátula, rosa de los vientos de ocho
    puntas y aguja salen de `components/brujula-svg.tsx`, que comparten los dos para que nunca
    se separen. En el panel la carátula va sin números de grados (a ese tamaño serían ruido).
  - Aguja con resorte (pasa y regresa, como una brújula real) y un temblor de ±1.2°, el único
    movimiento continuo. Pestaña activa con `layoutId`; fuentes y plan con `AnimatePresence` y
    entrada escalonada.
  - Versiones anteriores en git: convergencia sobre carátula (`ab636bb`) y demo con síntomas que
    se elegían a mano (`6785aa9`).
- **Menú** (`components/landing/encabezado.tsx`): arriba no hay barra, el logo y el botón quedan
  sobre el hero. Al bajar 24 px aparece una barra blanca sólida de borde a borde, sin huecos por
  donde se asome el contenido, y en la base lo recorrido de la página es una línea casi blanca de la que
  sólo brilla la punta, en violeta (el rumbo recorrido). Una primera versión flotante y redondeada se descartó: dejaba ver
  el texto pasar por el hueco y desalineaba el logo. El logo y el botón alinean exacto con el
  título y el panel del hero (mismo relleno por fuera de `max-w-6xl`). La barra sólo cambia de
  opacidad; el menú mide 4rem y no tapa la primera sección. Logo de 32 px de alto.
- **Lo que recibes** (`components/landing/lo-que-recibes.tsx`): documento anotado. Antes una lista
  explicaba en párrafos cada parte y al lado el documento lo repetía (325 palabras); ahora es un
  solo ejemplo corto y, al margen de cada bloque, una nota de una línea con para qué sirve (178
  palabras). Las cuatro ideas siguen: cada hallazgo dice de dónde salió, la causa de fondo, el
  orden con lo que todavía no conviene comprar, y lo que no inventamos. El plan es el mismo del
  caso "Seguimiento" del hero. En escritorio la nota va a la izquierda unida por una línea
  punteada; en móvil, encima de su bloque. Al pasar el puntero, nota y bloque se resaltan juntos.
- **Tope de color:** el morado de la marca (`--primary`, `rgb(73, 24, 105)`) es el tono más oscuro
  permitido. En `app/globals.css`, `violet-800`, `violet-900` y `violet-950` valen lo mismo que él.
- **Todavía no** (`components/landing/todavia-no.tsx`): contrapunto en tarjetas partidas. En la mitad
  morada, el consejo que todos te dan («Cómprate un CRM»), en blanco y tachado con raya blanca; en la
  mitad blanca, lo que Brújula pone primero y una razón corta, sacados de `VERDICTS`. Se probaron
  fondos casi negro, violeta tinta, grafito, lavanda, piedra y rosa; se quedó el morado de la marca.
- **Cierre** (`components/landing/final-cta.tsx`): panel morado en lugar de franja; texto y botón a
  la izquierda y, a la derecha, la brújula del sitio, cuya aguja gira al entrar en pantalla hasta
  apuntar al botón (`brujula-cta.tsx`). Bajo el botón: «Gratis, sin tarjeta y sin llamadas de venta».
- **Se quitó el bloque "Quién está detrás"** de la landing.
- **Motion:** `MotionConfig reducedMotion="user"` en todo el sitio. Los botones principales
  (`boton-principal.tsx`) responden con resorte: 1.03 al pasar, 0.97 al presionar. Motion se usa en
  lo interactivo y continuo; las entradas son CSS para no depender de JS.
- **Pendientes conocidos:**
  - El sitio no tiene modo oscuro; los tokens `.dark` de la plantilla existen pero no se usan.
  - `components/landing/reveal.tsx` (las demás secciones) sigue pintando `opacity: 0` desde el
    servidor: sin JavaScript, todo lo que está debajo del hero queda invisible.

## Prueba de dos minutos en el celular

1. Abre la landing: el título, el texto y los botones entran en orden y "qué arreglar primero" se
   subraya.
2. Mira el panel de abajo sin tocarlo: cada 8 s cambia de caso, la aguja gira y el plan cambia.
   Toca el botón de pausa y comprueba que se queda quieto; toca "Google" para saltar a ese caso.
3. Detrás, a la derecha, se ve una brújula grande y tenue: la carátula gira muy despacio y la
   aguja tiembla; al hacer scroll se acuesta un poco más.
4. Toca "Empezar gratis" del menú y "Empezar mi diagnóstico gratis": responden al toque y llevan
   al diagnóstico.
5. Gira el celular a horizontal: no aparece scroll lateral.
6. En Ajustes, activa "Reducir movimiento" y recarga: todo aparece completo y quieto.
