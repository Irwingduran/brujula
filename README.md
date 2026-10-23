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
  quedaba vacía. Ahora la entrada y la secuencia son animaciones CSS (`.hero-entra`, `.hero-brota`,
  `.hero-traza`, `.hero-subraya` en `app/globals.css`): corren sin JS y con movimiento reducido no
  se animan, se ve el estado final.
- **Textos de menos de 12 px en la ilustración del hero** (10 y 11 px): subieron a 12 px.
- **Tachado gris claro sobre blanco** ("Un CRM con automatizaciones") no llegaba a 4.5:1: pasó a
  `gray-500`.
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
- **Hero:** título más grande y apretado (hasta 4.1rem), con "qué arreglar primero" subrayado como
  se marca una prioridad. Entrada escalonada etiqueta → título → texto → botones; después, la
  secuencia de la convergencia (fuentes, hueco, "+", líneas, cruce, plan). Detrás, la carátula de
  una brújula (`dial-brujula.tsx`): es lo único con movimiento continuo (una vuelta cada 3 min) y se
  inclina un poco hacia el puntero.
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
2. Baja un poco: la ilustración arma la secuencia y termina en la tarjeta del plan.
3. Detrás se ven estrellas que forman constelaciones y una esfera de anillos girando; al hacer
   scroll el cielo y la esfera se mueven a distinto ritmo.
4. Toca "Empezar gratis" del menú y "Empezar mi diagnóstico gratis": responden al toque y llevan
   al diagnóstico.
5. Gira el celular a horizontal: no aparece scroll lateral.
6. En Ajustes, activa "Reducir movimiento" y recarga: todo aparece completo y quieto.
