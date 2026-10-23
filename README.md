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

## DESIGN_NOTES

- **Sistema de diseño:** `design-system/brujula/MASTER.md`, generado con UI/UX Pro Max
  (`search.py --design-system --motion 6`). Se tomó el patrón (hero + valor + CTA arriba y abajo),
  el estilo (minimalismo suizo) y la checklist. No se tomó su paleta (azul + CTA naranja) ni su
  tipografía (Outfit/Work Sans): la marca ya es violeta con un solo acento rosa para "lo que falla",
  en Geist. La adaptación está escrita al inicio del archivo.
- **Fondo 3D:** la primera versión (receta 5, brújulas flotando como monedas) no gustó y se
  reemplazó. El dado volvió a dar la 5; se tiró otra vez y salió la **receta 1** (constelación +
  figuras en CSS 3D), que encaja con la marca: antes de la brújula se navegaba por las estrellas.
  `components/ambient-background.tsx` y `app/ambient.css`:
  - Capa lejana: estrellas en canvas que avanzan muy despacio y se unen en constelaciones, con una
    estrella del norte fija que titila. Parallax de scroll suave y un poco de puntero.
  - Capa cercana: esferas armilares (anillos girando en 3D, el instrumento de navegación clásico),
    con más parallax. Una se movió abajo a la derecha para no encimarse con el dial del hero.
  - Completa en `/` (120 estrellas, 3 esferas), tranquila en el resto (60 estrellas, 1 esfera),
    apagada en `/admin` (sus pantallas la tapan). En móvil, la mitad.
  - De la receta se quitaron la aurora y los haces de luz: la landing ya no usa manchas
    difuminadas. Tampoco hay resplandores en los anillos: líneas finas en violeta de la marca.
  - El color del canvas sale de `--primary`; si el navegador no acepta `oklch` en canvas, usa un
    violeta de respaldo.
- **Hero (tercera versión):** patrón *Product Demo* de UI/UX Pro Max, con reglas propias en
  `design-system/brujula/pages/landing.md`. Título editorial a todo lo ancho en dos renglones (lo
  que sí / lo que no), con "qué arreglar primero" subrayado; texto y botones debajo; y abajo el
  **instrumento** (`components/landing/instrumento-hero.tsx`).
  - Cada caso junta **las dos mitades del diagnóstico con el mismo peso**: lo que nos cuentas
    (adentro, una cita) + lo que vemos por fuera (un hallazgo) → la brújula las cruza y da el
    rumbo → el plan (primero, después, todavía no). La versión anterior se apoyaba casi sólo en
    lo de afuera; ahora dos de los tres casos nacen adentro (seguimiento y precios) y uno afuera
    (Google), igual que el producto, que empieza por dentro.
  - Los casos salen del catálogo real: el ejemplo de RECIBES, `VERDICTS` de
    `lib/presencia/veredicto.ts` y acciones de `lib/diagnostico/actions-catalog.ts`. Las citas
    son ejemplos de cómo responde un dueño y el panel lo dice.
  - **Avanza solo** cada 8 s, con una barra de progreso en la pestaña del caso. Se detiene con el
    botón de pausa, con el puntero encima, con el foco de teclado dentro y fuera de pantalla
    (regla UX "Auto-Rotating Content Controls"). Con movimiento reducido arranca en pausa. Las
    pestañas sirven para saltar a un caso. Mientras avanza solo, el plan no se anuncia a lectores
    de pantalla; en pausa sí.
  - Aguja con resorte (pasa y regresa, como una brújula real) y un temblor de ±1.2°, el único
    movimiento continuo. Pestaña activa con `layoutId`; fuentes y plan con `AnimatePresence` y
    entrada escalonada.
  - Versiones anteriores en git: convergencia sobre carátula (`ab636bb`) y demo con síntomas que
    se elegían a mano (`6785aa9`).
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
3. Detrás se ven estrellas que forman constelaciones y una esfera de anillos girando; al hacer
   scroll el cielo y la esfera se mueven a distinto ritmo.
4. Toca "Empezar gratis" del menú y "Empezar mi diagnóstico gratis": responden al toque y llevan
   al diagnóstico.
5. Gira el celular a horizontal: no aparece scroll lateral.
6. En Ajustes, activa "Reducir movimiento" y recarga: todo aparece completo y quieto.
