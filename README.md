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
- **Hero (segunda versión, rediseño completo):** patrón *Product Demo* de UI/UX Pro Max, con
  reglas propias en `design-system/brujula/pages/landing.md`. Composición editorial: el título va
  a todo lo ancho en dos renglones (lo que sí / lo que no), con "qué arreglar primero" subrayado
  como una prioridad; texto y botones debajo; y abajo el **instrumento**
  (`components/landing/instrumento-hero.tsx`): eliges qué te pasa, la aguja de la brújula gira
  hacia un rumbo y aparece el plan de ese caso con primero, después y todavía no. Los tres casos
  salen del catálogo real (`VERDICTS` en `lib/presencia/veredicto.ts` y el ejemplo de RECIBES) y
  se etiquetan como ejemplo. Sin rotación automática: el caso lo elige quien lee.
  - Aguja: resorte con poco amortiguamiento (pasa y regresa, como una brújula real) y un temblor
    de ±1.2° que es el único movimiento continuo del hero.
  - Opción elegida con `layoutId` (el fondo se desliza), plan con `AnimatePresence` y entrada
    escalonada de 40 ms. Todo se puede interrumpir con otro clic.
  - La primera versión (ilustración de convergencia sobre una carátula) quedó en el historial de
    git (`ab636bb`).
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
2. En el panel de abajo toca "No me encuentran en Google": la aguja gira y el plan cambia. Prueba
   los tres casos.
3. Detrás se ven estrellas que forman constelaciones y una esfera de anillos girando; al hacer
   scroll el cielo y la esfera se mueven a distinto ritmo.
4. Toca "Empezar gratis" del menú y "Empezar mi diagnóstico gratis": responden al toque y llevan
   al diagnóstico.
5. Gira el celular a horizontal: no aparece scroll lateral.
6. En Ajustes, activa "Reducir movimiento" y recarga: todo aparece completo y quieto.
