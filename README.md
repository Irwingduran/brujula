# Brújula

Plan de desarrollo modular para pymes en México. El diagnóstico gratuito es la puerta de entrada.
Next.js 16 (App Router), React 19, Tailwind 4, framer-motion 12, Prisma.

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm build      # prisma generate + next build
```

## Qué es Brújula

Un plan de desarrollo modular para negocios pequeños en México. El diagnóstico
gratuito es solo la puerta de entrada y el primer paso del plan: dice qué
arreglar primero y qué no comprar todavía.

Lo que viene después son módulos, y los módulos están aislados. Cada uno se
contrata, se entrega y se cobra por separado, y ninguno depende de haber
comprado otro: se puede empezar por el que haga falta y parar ahí.

Los nombres, el contenido y los precios de los módulos son **[POR DEFINIR]**.

## Agentes

Tres agentes apoyan al dueño, cada uno en lo suyo:

- **Kioto** — visitas por fuera: mira el negocio como lo vería un cliente.
- **Estocolmo** — validación de diagnósticos.
- **Lisboa** — seguimiento de clientes.

**Ningún agente envía mensajes a clientes**: eso lo hace una persona, a mano.

Lo que sí cambia por agente es cuánta revisión hay en medio, y conviene saberlo
tal como está en el código:

- **Kioto** deja su visita para que el dueño la apruebe. Solo se aprueba sola
  con `AGENTE_VISITAS_AUTOMATICAS=1`, y ni entonces si la confianza es «baja» o
  no hay criterios con evidencia.
- **Estocolmo** publica su resultado **solo** mientras el ajuste
  `publicacion_automatica` siga prendido, y **nace prendido**. Apagarlo deja el
  resultado esperando el botón del admin.
- **Lisboa** todavía no tiene API en `main`: hoy trabaja en modo manual.

Los tres comparten el núcleo de `lib/agentes/core`: credenciales guardadas como
hash, bitácora de cada llamada, idempotencia por agente y cupos de uso.

## Mapa de carpetas

- `app/` — las rutas. `app/diagnostico/` es el wizard, `app/resultado/` lo que
  ve el negocio, `app/admin/(panel)/` el panel interno y `app/api/` la API.
- `components/` — la interfaz, compartida entre el wizard, el resultado y el panel.
- `lib/diagnostico/` — el diagnóstico: cómo se arma y cómo se guarda.
- `lib/agentes/` — el núcleo de agentes (`core/`) y lo que cuelga de él.
- `lib/comercial/` — contactos y seguimiento: etapas, historial y consentimiento.
- `lib/validador/` — el contrato con Estocolmo y lo que hace con su resultado.
- `lib/visitas/` — el contrato con Kioto: encargo, resultado y aprobación.
- `prisma/` — `schema.prisma`, las `migrations/` y el diagrama en `ERD.md`.
- `scripts/` — herramientas de línea de comandos: `agentes/` para operar los
  agentes y `ci/` para los candados del build.
- `tests/` — `unit/` sin base ni servidor, `api/` contra la app y una base
  local desechable, `e2e/` con Playwright, y `support/` con el arnés.

## Correr y probar

```bash
pnpm install
pnpm dev                    # http://localhost:3000

pnpm lint
pnpm exec tsc --noEmit

pnpm test:unit              # sin base ni servidor
pnpm test:api               # levanta la app y una base local desechable
pnpm test:e2e               # Playwright
pnpm build                  # prisma generate + next build
```

`pnpm test:api` necesita **Postgres 17 con pgvector** en la máquina. Crea una
base nueva en cada corrida y la borra al terminar: **nunca toca producción**.
Por defecto busca los binarios en `/opt/homebrew/opt/postgresql@17/bin`; con
otra instalación, apúntalos con `PG_BIN`.

Para las variables de entorno, copia [`.env.example`](.env.example) a `.env` y
llena lo que necesites. Ese archivo explica para qué sirve cada una; los
valores no están ahí y no se suben al repo.

## Migraciones

Se aplican con `pnpm exec prisma migrate deploy`, **antes** del deploy. El build
de producción falla a propósito si hay migraciones sin aplicar
(`scripts/ci/verificar-migraciones.mjs`): más vale un deploy que no sale que un
sitio pidiendo columnas que no existen.

## FIX_NOTES

- **El hero prometía pero no explicaba qué es Brújula.** Quien llegaba en frío leía «te decimos
  qué arreglar primero» sin saber que es un diagnóstico en línea, que lo contesta uno mismo en
  unos seis minutos y que el resultado llega al correo. Ahora el hero trae la mecánica en tres
  pasos con sus tiempos y el panel lleva el rótulo «Así se ve tu resultado»; ambos reutilizan
  texto que ya existía en `lib/landing-content.ts`, a media página de distancia.
- **El demo del hero empezaba fuera de pantalla.** En un portátil había que bajar para ver la
  parte que explica el producto. Ahora el hero es una sola pieza a dos columnas: promesa a la
  izquierda, instrumento a la derecha, todo sobre el pliegue.
- **Desborde horizontal a 320 px:** el contenido del instrumento ensanchaba la pista de la rejilla
  y arrastraba a la columna del texto. `min-w-0` en las dos columnas, y el titular con `clamp`
  para que encoja con la pantalla.
- **El hero decía la promesa en un bloque plano.** Ahora el titular es el instrumento: las dos
  mitades de la promesa separadas por el eje de la brújula, con la aguja asentándose en el norte
  al cargar, y la mitad de «todavía no» en contorno en vez de relleno. Es el mismo texto de
  `lib/landing-content.ts`, sin una palabra nueva.
- **`/soluciones` era un bloque de seis tarjetas idénticas de siete pantallas, sin mapa.** Ahora
  tiene carta de rumbos: cada problema lleva su rumbo en grados y la lista queda pegada mientras
  lees (riel a la izquierda en escritorio, fichas bajo el menú en el celular, con la activa traída
  a la vista). La tarjeta adelgazó: el contraste pasó de dos cajas a un viaje con la aguja en medio.
- **Etiquetas de 11 px en las piezas nuevas.** Subieron a 12 px, que es el mínimo del proyecto.
- **Desborde horizontal en el celular de `/soluciones`:** la fila de fichas crecía con su contenido
  dentro de la rejilla; `min-w-0` la contiene y la lista se desliza por dentro.
- **El riel no se quedaba pegado:** en una rejilla el hijo se estira a lo alto de la fila y `sticky`
  se queda sin recorrido. `self-start` lo ancla.
- **Los botones del hero vivían lejos de la frase que los justifica.** En escritorio el bloque era
  `justify-between`: el texto quedaba a la izquierda y los dos botones se iban al extremo derecho,
  sueltos. Ahora texto, botones y garantías van en una sola columna de 38 rem: la mirada baja en
  línea recta (promesa → cómo → empezar). Las tres garantías («Gratis», «Sin tarjeta», «Sin
  llamadas de venta») ya existían en `COMO_FUNCIONA.gratis`, a media página de distancia; se
  reutilizan aquí, donde quitan el miedo al clic.
- **Las anclas saltaban.** `html { scroll-behavior: smooth }` en `app/globals.css`, apagado con
  `prefers-reduced-motion` (guía UX "Smooth Scroll", severidad alta).
- **Los enlaces del pie medían 20 px de alto.** Pasan a `min-h-11` (44 px), que es el mínimo
  táctil. Verificado: en la landing sólo queda bajo 44 px el enlace "Saltar al contenido", que
  está oculto hasta recibir el foco.
- **`/soluciones` no era alcanzable.** Se enlaza desde el menú (escritorio), el pie y una banda
  nueva en la landing, y se sumó al `sitemap.xml`.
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

- **Sistema de diseño:** partió de uno generado con UI/UX Pro Max
  (`search.py --design-system --motion 6`). Se tomó el patrón (hero + valor + CTA arriba y abajo),
  el estilo (minimalismo suizo) y la checklist. No se tomó su paleta (azul + CTA naranja) ni su
  tipografía (Outfit/Work Sans): la marca ya es violeta con un solo acento rosa para "lo que falla",
  en Geist. Las reglas vigentes son las de estas notas y los comentarios de cada componente.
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
- **Hero (tercera versión):** patrón *Product Demo* de UI/UX Pro Max, con reglas propias
  (abajo y en `components/landing/hero.tsx`). Título editorial a todo lo ancho en dos renglones (lo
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
  donde se asome el contenido, separada del contenido por una sombra suave. Sin línea de progreso: al hacer
  scroll el menú no se mueve. Una primera versión flotante y redondeada se descartó: dejaba ver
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

- **Banda de soluciones en la landing** (`components/landing/soluciones-banda.tsx`), después de
  «Todavía no» y antes de «Cómo funciona». El orden es el argumento: primero lo que no te vamos a
  vender, luego lo que sí existe. Lee su contenido de `lib/soluciones-content.ts`, el mismo archivo
  que `/soluciones`, para que las dos páginas no se contradigan. Sin tachado en las muestras: en
  «Todavía no» la raya cruza un consejo de tres palabras; aquí cruzaría tres renglones y dejaría de
  leerse.
- **La aguja del fondo apunta al rumbo de la sección que estás leyendo** (`useRumboDeSeccion` en
  `components/ambient-background.tsx`). Es la subida de nivel del fondo 3D que ya existía: en una
  brújula de verdad la aguja no gira porque sí, marca hacia dónde vas, y aquí cada sección tiene su
  rumbo. 32° por sección —poco más de media vuelta en toda la página, sin marear—, con resorte
  lento (rigidez 26, amortiguación 14). Se mide con `IntersectionObserver`, sin escuchar el scroll;
  con movimiento reducido se queda en cero. El temblor de la aguja sigue siendo CSS, dentro, para
  que las dos animaciones no se peleen.
- **`/soluciones` usa la variante completa del fondo**, como la landing: es una página de lectura
  larga, no una pantalla de trabajo.
- **Reglas de `/soluciones`:** la que manda: cada
  pieza dice qué hace, no qué cuesta, y recuerda que aparece en un plan sólo si el diagnóstico lo
  pide. Sin precios (`BUG-024`) ni promesas de resultado (`DEC-027`) mientras esas dos sigan
  abiertas.

- **El dial de `/soluciones`** (`components/soluciones/entrada.tsx`): la brújula del sitio con seis
  marcas, una por problema, cada una en su rumbo. Dice de un vistazo lo que la página tarda siete
  pantallas en contar. Como la página ya trae su brújula, el fondo pasa a la variante «sólo carta»
  (`amb-solo-carta`): conserva la carta náutica y retira la del fondo, porque la regla del sistema
  es que a la vista haya una sola.
- **La aguja dentro de cada tarjeta** gira de un rumbo al otro cuando la tarjeta recibe el puntero
  o el foco. Es el paso de «Hoy» a «Con esto» hecho con el instrumento del producto, en vez de un
  «VS» de video.

- **Hero: el titular como dial** (`components/landing/hero.tsx` + `eje-hero.tsx`). Patrón
  `editorial-grid-magazine` de UI/UX Pro Max —rejilla asimétrica, alto contraste, tipografía de
  revista— llevado a la marca: la promesa partida en norte y sur, el eje en medio y la aguja de
  `components/brujula-svg.tsx`, la misma del fondo y del panel, girando desde el sur hasta
  asentarse en el norte con un resorte largo (rigidez 18, amortiguación 11, 0.5 s de retardo).
  El contorno de la mitad de abajo (`.hero-contorno`) es el detalle que sólo este proyecto
  tendría: «todavía no» pesa menos sin dejar de ser enorme. La entrada sigue siendo CSS, así que
  el titular se lee completo sin JavaScript; con movimiento reducido la aguja ya está en el norte
  y lo único que se pierde es el viaje.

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
7. Baja hasta «Lo que podemos construir»: las tres tarjetas se levantan al tocarlas y llevan a
   `/soluciones`.
8. En `/soluciones`, cada tarjeta parte en dos («Hoy» y «Con esto»), con el caso en monoespaciada
   debajo. En el celular se apilan, «Hoy» arriba.
9. En `/soluciones`, baja: la fila de fichas se queda bajo el menú y la del rumbo que lees se trae
   sola a la vista. Toca una y salta a ese problema.
10. Recarga la landing y mira el titular: la aguja viene del sur y se asienta apuntando a «qué
    arreglar primero». Con «Reducir movimiento» ya está en el norte desde el principio.
