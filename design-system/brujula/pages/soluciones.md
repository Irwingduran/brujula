# /soluciones: reglas que mandan sobre MASTER.md

Página aparte para detallar lo que Brújula puede construir. Nace de una tensión real: la landing
está construida sobre que **el diagnóstico no depende de lo que vendemos** —por eso existe «Todavía
no»—, y un catálogo mal puesto destruye ese argumento. Bien puesto lo demuestra.

**Regla madre de la página:** cada pieza dice qué hace, no qué cuesta, y recuerda que aparece en un
plan sólo si el diagnóstico lo pide. Si una sección no puede sostener esa frase, no va.

## Qué no lleva

- **Precios.** Los 29 servicios del catálogo traen `price_monthly` y la landing promete «pagas por
  ese trabajo, no una iguala mensual de agencia» (`BUG-024`). El precio tiene su lugar prometido:
  la propuesta después de la llamada de 20 minutos.
- **Promesas de resultado.** Los 29 traen `roi_estimate` escrito a mano («recupera hasta 15
  horas/semana»). Hasta que `DEC-027` se resuelva, no se publican.
- Logos de clientes, testimonios, cifras de casos de éxito: no existen y no se inventan.
- Iconos genéricos de stock. El sitio ya tiene su lenguaje: una brújula, escenas propias, el
  documento anotado.

## Estructura

Mismo armazón que la landing: `Encabezado` flotante arriba, `Footer` abajo. Es el mismo sitio, no
un micrositio. **El fondo va en variante «sólo carta»** (`amb-solo-carta`): conserva la carta
náutica y retira la brújula, porque esta página trae la suya en la entrada y la regla del sistema
es que a la vista haya una sola.

1. **Entrada corta, no hero.** El hero con demo es del inicio y no se repite. Aquí: título
   editorial a dos renglones, una frase que fija la regla —«Esto es lo que existe. Qué de esto te
   toca lo dice tu diagnóstico, no esta página»— y un enlace secundario al diagnóstico. Sin panel
   interactivo, sin rotación automática.
2. **Carta de rumbos.** Los seis dolores del wizard, cada uno con **su rumbo en grados** —000°,
   060°… 300°, repartidos en la rosa—. En escritorio es un riel pegajoso a la izquierda
   (`self-start`, o la rejilla lo estira y `sticky` deja de tener recorrido); en el celular, una
   fila de fichas que se queda bajo el menú, se desliza y trae la activa a la vista sola. La marca
   activa viaja con `layoutId`. Son anclas: funciona sin JS, y con JS marca `aria-current`.
   Existe porque la página mide siete pantallas: sin ella, a la tercera solución ya no sabes
   cuántas faltan.
3. **Las piezas.** Seis a ocho en la primera versión, no las 29: están redactadas para el panel,
   no para un cliente.
4. **Cierre.** El mismo patrón de `final-cta`, con la brújula apuntando al botón, con copy propio:
   la pregunta no es cuál comprar, es cuál te toca.

## La pieza: tarjeta de contraste

Es el corazón de la página. Nace de una referencia que el dueño trajo —una tarjeta «chatbot /
agente: te dice cómo hacerlo / lo hace por ti»— de la que se toma **la idea**, no el diseño: una
solución se entiende por contraste y con un caso concreto, no por una lista de características.

Anatomía, de arriba abajo:

- **Nombre en una línea,** en el idioma del dueño. No el nombre del catálogo.
- **El rumbo en monoespaciada** encabeza la tarjeta, para que siempre sepas en qué parte de la
  carta estás.
- **Dos mitades, pero como viaje y no como cajas.** «Hoy» queda hundido —gris, sobre el fondo de la
  tarjeta— con su etiqueta en rosa, que en este sitio es el único color de «lo que falla». «Con
  esto» sale en firme, más oscuro, separado por una línea. En móvil se apilan, «Hoy» arriba.
- **Entre las dos, la aguja de la brújula del sitio,** en un disco con borde. Al pasar el puntero o
  al recibir el foco gira de un rumbo al otro, con resorte: es literalmente lo que hace el
  producto. No un «VS»: no hay rival, hay un antes y un después del mismo negocio. El «VS» es
  lenguaje de video, no de esta marca.
- **El caso concreto.** Lo que el cliente escribe y lo que pasa, en Geist Mono, con el mismo
  lenguaje de documento anotado que ya usa «Lo que recibes». Es la parte que convence; si una
  pieza no tiene caso concreto, no está lista para publicarse.
- **Qué recibes:** tres líneas máximo, de `deliverables` del catálogo.
- **Cuánto tarda:** de `timeline` («1-2 semanas»). Concreto y sin prometer resultados.
- **Pie fijo en todas:** «Aparece en tu plan sólo si tu diagnóstico lo pide.»

## Movimiento

Movimiento 6/10, como el resto. Entradas de 300-450 ms con el `Reveal` que ya existe. El dial de la
entrada llega con un resorte corto. La aguja de cada tarjeta gira sólo cuando esa tarjeta recibe el
puntero o el foco; nunca sola. La marca del riel se desplaza con `layoutId`. **Sin rotación
automática:** el hero del inicio ya la tiene y arrastra obligaciones de accesibilidad que aquí no
hacen falta. Con `prefers-reduced-motion` todo queda quieto —el riel pierde el `layoutId`, la aguja
no gira, el dial no entra— y nada depende de una animación para entenderse.

## Accesibilidad y responsive

- Móvil primero: una columna, tarjetas apiladas, el contraste se lee de arriba abajo.
- El contraste no se codifica sólo por color: «Hoy» y «Con esto» van escritos, para quien no
  distingue rosa de violeta.
- Área táctil ≥ 44 px en filtros y botones.
- La página entera se entiende sin JS: las piezas se pintan desde el servidor y los filtros son
  anclas.
- Jerarquía de encabezados real: `h1` el título, `h2` cada dolor, `h3` cada pieza.

## SEO

Es la página que puede traer tráfico de búsqueda que la landing no trae: la gente busca «sistema de
pedidos sin comisiones», no «diagnóstico digital». Título y descripción propios, un `h1` distinto
al del inicio, y enlace desde el menú y el pie. Si más adelante cada pieza merece su URL, la
estructura por dolor ya deja el camino hecho.

## De dónde sale el contenido

Del catálogo real (`lib/servicios/catalog.ts`, 29 servicios en 8 categorías), pero **reescrito**:
del catálogo se toman nombre, `deliverables`, `timeline` y `pain_points`; se dejan fuera
`price_monthly` y `roi_estimate`. El «Hoy», el «Con esto» y el caso concreto se escriben a mano,
como ya se escribió `lib/landing-content.ts`. Vive en su propio archivo de contenido, con la misma
disciplina: el texto no se mezcla con el componente.
