import type { ComponentType } from "react"
import type { EscenaId, PasoId, TemaId } from "@/lib/landing-content"

/**
 * Escenas de la landing: una por tema interno de "Qué revisamos" (lo que nos
 * cuenta el dueño), una por eje del veredicto exterior y una por paso de
 * "Cómo funciona", dibujadas con la misma paleta que las tarjetas del
 * resultado: violeta para lo que hace Brújula y lo que está bien, rojo
 * para lo que falla. Sin un tercer acento, para que la landing entera use
 * los mismos dos colores.
 *
 * Son SVG puros: se renderizan en el servidor y no tienen movimiento. Cada
 * escena acompaña un texto que ya dice lo mismo, así que van `aria-hidden`.
 */

const PALETA = {
  trazo: "#D4D4D8",
  trazoSuave: "#E4E4E7",
  relleno: "#F4F4F5",
  texto: "#71717A",
  violeta: "#6D28D9",
  violetaSuave: "#EDE9FE",
  rojo: "#F43F5E",
  rojoSuave: "#FFE4E6",
} as const

const FONT = "ui-sans-serif, system-ui, sans-serif"

/** Marco de celular con pantalla blanca; el contenido se pinta dentro. */
function Celular({ children }: { children: React.ReactNode }) {
  return (
    <>
      <rect x="60" y="8" width="120" height="204" rx="18" fill="#fff" stroke={PALETA.trazo} strokeWidth="2" />
      <rect x="96" y="16" width="48" height="5" rx="2.5" fill={PALETA.trazoSuave} />
      {children}
    </>
  )
}

/** ¿Cómo te llegan clientes?: varios caminos desembocan en el mismo celular. */
function EscenaLlegan() {
  return (
    <svg viewBox="0 0 240 220" className="mx-auto h-auto w-full max-w-[260px]" aria-hidden="true" focusable="false">
      <Celular>
        {/* lista de chats */}
        {[34, 72, 110, 148].map((y, i) => (
          <g key={y}>
            <rect x="70" y={y} width="100" height="30" rx="6" fill="#fff" stroke={PALETA.trazoSuave} />
            <circle cx="83" cy={y + 15} r="7" fill={PALETA.relleno} stroke={PALETA.trazoSuave} />
            <rect x="96" y={y + 8} width="44" height="4" rx="2" fill={PALETA.trazo} />
            <rect x="96" y={y + 17} width="58" height="3" rx="1.5" fill={PALETA.trazoSuave} />
            {i < 2 && (
              <>
                <circle cx="162" cy={y + 15} r="6" fill={PALETA.violeta} />
                <text x="162" y={y + 17.5} fontSize="7" fontWeight="700" fontFamily={FONT} fill="#fff" textAnchor="middle">
                  {i === 0 ? "2" : "1"}
                </text>
              </>
            )}
          </g>
        ))}
      </Celular>

      {/* los caminos por los que llegan */}
      <rect x="2" y="44" width="52" height="16" rx="8" fill={PALETA.violetaSuave} />
      <text x="28" y="54.5" fontSize="6.5" fontWeight="700" fontFamily={FONT} fill={PALETA.violeta} textAnchor="middle">
        recomendado
      </text>
      <line x1="54" y1="52" x2="66" y2="52" stroke={PALETA.violeta} strokeWidth="1.5" strokeDasharray="3 2.5" />

      <rect x="186" y="84" width="52" height="16" rx="8" fill={PALETA.violetaSuave} />
      <text x="212" y="94.5" fontSize="6.5" fontWeight="700" fontFamily={FONT} fill={PALETA.violeta} textAnchor="middle">
        WhatsApp
      </text>
      <line x1="186" y1="92" x2="174" y2="92" stroke={PALETA.violeta} strokeWidth="1.5" strokeDasharray="3 2.5" />

      <rect x="2" y="124" width="52" height="16" rx="8" fill={PALETA.violetaSuave} />
      <text x="28" y="134.5" fontSize="6.5" fontWeight="700" fontFamily={FONT} fill={PALETA.violeta} textAnchor="middle">
        por la puerta
      </text>
      <line x1="54" y1="132" x2="66" y2="132" stroke={PALETA.violeta} strokeWidth="1.5" strokeDasharray="3 2.5" />

      {/* la pregunta de Brújula: ¿por dónde de verdad? */}
      <circle cx="198" cy="176" r="20" fill={PALETA.violetaSuave} />
      <text x="198" y="180" fontSize="9" fontWeight="700" fontFamily={FONT} fill={PALETA.violeta} textAnchor="middle">
        ¿por
      </text>
      <text x="198" y="190" fontSize="9" fontWeight="700" fontFamily={FONT} fill={PALETA.violeta} textAnchor="middle">
        dónde?
      </text>
    </svg>
  )
}

/** ¿Quién da seguimiento?: la conversación que quedó en visto. */
function EscenaSeguimiento() {
  return (
    <svg viewBox="0 0 240 220" className="mx-auto h-auto w-full max-w-[260px]" aria-hidden="true" focusable="false">
      <Celular>
        {/* el cliente escribe */}
        <rect x="70" y="34" width="72" height="24" rx="8" fill={PALETA.relleno} />
        <rect x="78" y="41" width="52" height="3.5" rx="1.75" fill={PALETA.trazo} />
        <rect x="78" y="48" width="38" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />

        {/* el negocio contesta */}
        <rect x="100" y="66" width="70" height="18" rx="8" fill={PALETA.violetaSuave} />
        <rect x="108" y="73" width="50" height="3.5" rx="1.75" fill={PALETA.violeta} opacity="0.5" />

        {/* el cliente pregunta de nuevo */}
        <rect x="70" y="92" width="80" height="24" rx="8" fill={PALETA.relleno} />
        <rect x="78" y="99" width="60" height="3.5" rx="1.75" fill={PALETA.trazo} />
        <rect x="78" y="106" width="44" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
        <text x="156" y="112" fontSize="6" fontFamily={FONT} fill={PALETA.texto}>
          ✓✓
        </text>

        {/* ...y nadie vuelve a contestar */}
        <rect
          x="76"
          y="132"
          width="88"
          height="26"
          rx="8"
          fill={PALETA.rojoSuave}
          stroke={PALETA.rojo}
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
        <text x="120" y="143" fontSize="7.5" fontWeight="700" fontFamily={FONT} fill={PALETA.rojo} textAnchor="middle">
          sin respuesta
        </text>
        <text x="120" y="152.5" fontSize="6.5" fontFamily={FONT} fill={PALETA.rojo} textAnchor="middle">
          hace 3 días
        </text>

        <rect x="70" y="172" width="100" height="30" rx="6" fill="#fff" stroke={PALETA.trazoSuave} />
        <rect x="78" y="181" width="60" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
        <rect x="78" y="189" width="42" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
      </Celular>

      {/* la pregunta de Brújula */}
      <circle cx="42" cy="52" r="20" fill={PALETA.violetaSuave} />
      <text x="42" y="56" fontSize="9" fontWeight="700" fontFamily={FONT} fill={PALETA.violeta} textAnchor="middle">
        ¿quién
      </text>
      <text x="42" y="66" fontSize="9" fontWeight="700" fontFamily={FONT} fill={PALETA.violeta} textAnchor="middle">
        sigue?
      </text>
    </svg>
  )
}

/** ¿Cómo cotizas y cobras?: dos cotizaciones de lo mismo con totales distintos. */
function EscenaCobras() {
  return (
    <svg viewBox="0 0 240 220" className="mx-auto h-auto w-full max-w-[260px]" aria-hidden="true" focusable="false">
      {/* cotización de la semana pasada */}
      <g transform="rotate(-6 100 92)">
        <rect x="56" y="36" width="82" height="108" rx="8" fill="#fff" stroke={PALETA.trazo} strokeWidth="2" />
        <rect x="66" y="48" width="40" height="5" rx="2.5" fill={PALETA.trazo} />
        {[62, 72, 82, 92].map((y) => (
          <g key={y}>
            <rect x="66" y={y} width="44" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
            <rect x="116" y={y} width="12" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
          </g>
        ))}
        <line x1="66" y1="106" x2="128" y2="106" stroke={PALETA.trazoSuave} />
        <text x="66" y="122" fontSize="7" fontFamily={FONT} fill={PALETA.texto}>
          total
        </text>
        <text x="128" y="123" fontSize="10" fontWeight="700" fontFamily={FONT} fill={PALETA.texto} textAnchor="end">
          $1,450
        </text>
      </g>

      {/* la misma cotización, hoy */}
      <g transform="rotate(5 148 116)">
        <rect x="106" y="58" width="82" height="108" rx="8" fill="#fff" stroke={PALETA.trazo} strokeWidth="2" />
        <rect x="116" y="70" width="40" height="5" rx="2.5" fill={PALETA.trazo} />
        {[84, 94, 104, 114].map((y) => (
          <g key={y}>
            <rect x="116" y={y} width="44" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
            <rect x="166" y={y} width="12" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
          </g>
        ))}
        <line x1="116" y1="128" x2="178" y2="128" stroke={PALETA.trazoSuave} />
        <text x="116" y="144" fontSize="7" fontFamily={FONT} fill={PALETA.texto}>
          total
        </text>
        <text x="178" y="145" fontSize="10" fontWeight="700" fontFamily={FONT} fill={PALETA.rojo} textAnchor="end">
          $980
        </text>
      </g>

      {/* lo mismo, dos precios */}
      <rect x="78" y="180" width="84" height="18" rx="9" fill={PALETA.rojoSuave} stroke={PALETA.rojo} strokeWidth="1.2" />
      <text x="120" y="192" fontSize="8" fontWeight="700" fontFamily={FONT} fill={PALETA.rojo} textAnchor="middle">
        ¿por lo mismo?
      </text>

      {/* la pregunta de Brújula */}
      <circle cx="204" cy="42" r="20" fill={PALETA.violetaSuave} />
      <text x="204" y="49" fontSize="14" fontWeight="700" fontFamily={FONT} fill={PALETA.violeta} textAnchor="middle">
        $
      </text>
    </svg>
  )
}

/** ¿Te encuentran?: la búsqueda "cerca de mí" lista a otros y deja tu lugar vacío. */
function EscenaEncuentran() {
  return (
    <svg viewBox="0 0 240 220" className="mx-auto h-auto w-full max-w-[260px]" aria-hidden="true" focusable="false">
      <Celular>
        {/* barra de búsqueda */}
        <rect x="70" y="30" width="100" height="18" rx="9" fill={PALETA.relleno} stroke={PALETA.trazoSuave} />
        <circle cx="80" cy="39" r="3.5" fill="none" stroke={PALETA.violeta} strokeWidth="1.5" />
        <line x1="82.5" y1="41.5" x2="85" y2="44" stroke={PALETA.violeta} strokeWidth="1.5" strokeLinecap="round" />
        <text x="90" y="42.5" fontSize="7" fontFamily={FONT} fill={PALETA.texto}>
          tornillería cerca
        </text>

        {/* resultados: otros negocios */}
        {[58, 96].map((y) => (
          <g key={y}>
            <rect x="70" y={y} width="100" height="30" rx="6" fill="#fff" stroke={PALETA.trazoSuave} />
            <path
              d={`M80 ${y + 8} c-3.5 0 -6 2.6 -6 6 c0 4.5 6 10 6 10 s6 -5.5 6 -10 c0 -3.4 -2.5 -6 -6 -6z`}
              fill={PALETA.trazo}
            />
            <rect x="92" y={y + 8} width="52" height="4" rx="2" fill={PALETA.trazo} />
            <rect x="92" y={y + 16} width="36" height="3" rx="1.5" fill={PALETA.trazoSuave} />
            {[0, 1, 2, 3, 4].map((i) => (
              <path
                key={i}
                transform={`translate(${150 + i * 4.2} ${y + 9}) scale(0.32)`}
                d="M6 0l1.8 3.9 4.2 .5-3.1 2.9.8 4.2L6 9.4 2.3 11.5l.8-4.2L0 4.4l4.2-.5z"
                fill={PALETA.violeta}
              />
            ))}
          </g>
        ))}

        {/* tu lugar: vacío */}
        <rect
          x="70"
          y="134"
          width="100"
          height="30"
          rx="6"
          fill={PALETA.rojoSuave}
          stroke={PALETA.rojo}
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
        <text x="120" y="152" fontSize="8" fontWeight="700" fontFamily={FONT} fill={PALETA.rojo} textAnchor="middle">
          ¿y tú?
        </text>

        <rect x="70" y="172" width="100" height="30" rx="6" fill="#fff" stroke={PALETA.trazoSuave} />
        <rect x="92" y="180" width="44" height="4" rx="2" fill={PALETA.trazoSuave} />
        <rect x="92" y="188" width="30" height="3" rx="1.5" fill={PALETA.trazoSuave} />
      </Celular>

      {/* la lupa de Brújula, sobre el marco */}
      <circle cx="198" cy="52" r="20" fill={PALETA.violetaSuave} />
      <circle cx="195" cy="49" r="9" fill="#fff" stroke={PALETA.violeta} strokeWidth="2.5" />
      <line x1="201.5" y1="55.5" x2="210" y2="64" stroke={PALETA.violeta} strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/** ¿Te entienden?: el sitio en celular, sin decir qué vende ni cómo contactar. */
function EscenaEntienden() {
  return (
    <svg viewBox="0 0 240 220" className="mx-auto h-auto w-full max-w-[260px]" aria-hidden="true" focusable="false">
      <Celular>
        {/* barra del navegador */}
        <rect x="70" y="28" width="100" height="12" rx="6" fill={PALETA.relleno} />
        <text x="120" y="36.5" fontSize="6.5" fontFamily={FONT} fill={PALETA.texto} textAnchor="middle">
          tunegocio.mx
        </text>

        {/* cabecera del sitio */}
        <rect x="70" y="48" width="26" height="8" rx="2" fill={PALETA.trazo} />
        <rect x="130" y="50" width="10" height="3" rx="1.5" fill={PALETA.trazoSuave} />
        <rect x="145" y="50" width="10" height="3" rx="1.5" fill={PALETA.trazoSuave} />
        <rect x="160" y="50" width="10" height="3" rx="1.5" fill={PALETA.trazoSuave} />

        {/* imagen grande que no dice nada */}
        <rect x="70" y="64" width="100" height="52" rx="6" fill={PALETA.relleno} />
        <path d="M78 108 l22 -24 l16 16 l12 -10 l24 18" fill="none" stroke={PALETA.trazo} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="150" cy="78" r="5" fill={PALETA.trazo} />

        {/* texto genérico */}
        <rect x="70" y="124" width="82" height="5" rx="2.5" fill={PALETA.trazo} />
        <rect x="70" y="133" width="100" height="3" rx="1.5" fill={PALETA.trazoSuave} />
        <rect x="70" y="139" width="92" height="3" rx="1.5" fill={PALETA.trazoSuave} />
        <rect x="70" y="145" width="60" height="3" rx="1.5" fill={PALETA.trazoSuave} />

        {/* el botón que falta */}
        <rect
          x="76"
          y="160"
          width="88"
          height="22"
          rx="11"
          fill={PALETA.rojoSuave}
          stroke={PALETA.rojo}
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
        <text x="120" y="174" fontSize="7.5" fontWeight="700" fontFamily={FONT} fill={PALETA.rojo} textAnchor="middle">
          ¿cómo te escribo?
        </text>
      </Celular>

      {/* reloj: diez segundos */}
      <circle cx="42" cy="176" r="20" fill={PALETA.violetaSuave} />
      <circle cx="42" cy="176" r="11" fill="#fff" stroke={PALETA.violeta} strokeWidth="2.5" />
      <line x1="42" y1="176" x2="42" y2="169" stroke={PALETA.violeta} strokeWidth="2" strokeLinecap="round" />
      <line x1="42" y1="176" x2="47" y2="179" stroke={PALETA.violeta} strokeWidth="2" strokeLinecap="round" />
      <text x="42" y="207" fontSize="8" fontWeight="700" fontFamily={FONT} fill={PALETA.violeta} textAnchor="middle">
        10 s
      </text>
    </svg>
  )
}

/** ¿Estás vivo?: reseñas viejas, pie de página caducado, redes que no se ven. */
function EscenaVivo() {
  return (
    <svg viewBox="0 0 240 220" className="mx-auto h-auto w-full max-w-[260px]" aria-hidden="true" focusable="false">
      <Celular>
        {/* ficha con reseña vieja */}
        <rect x="70" y="30" width="100" height="44" rx="6" fill="#fff" stroke={PALETA.trazoSuave} />
        <circle cx="82" cy="42" r="6" fill={PALETA.relleno} />
        <rect x="92" y="38" width="30" height="4" rx="2" fill={PALETA.trazo} />
        {[0, 1, 2, 3, 4].map((i) => (
          <path
            key={i}
            transform={`translate(${92 + i * 6} ${46}) scale(0.45)`}
            d="M6 0l1.8 3.9 4.2 .5-3.1 2.9.8 4.2L6 9.4 2.3 11.5l.8-4.2L0 4.4l4.2-.5z"
            fill={i < 4 ? PALETA.violeta : PALETA.trazoSuave}
          />
        ))}
        <rect x="76" y="58" width="76" height="3" rx="1.5" fill={PALETA.trazoSuave} />
        <rect x="76" y="64" width="50" height="3" rx="1.5" fill={PALETA.trazoSuave} />
        <rect x="126" y="34" width="40" height="11" rx="5.5" fill={PALETA.rojoSuave} />
        <text x="146" y="42" fontSize="6.5" fontWeight="700" fontFamily={FONT} fill={PALETA.rojo} textAnchor="middle">
          hace 2 años
        </text>

        {/* sitio con pie caducado */}
        <rect x="70" y="84" width="100" height="58" rx="6" fill="#fff" stroke={PALETA.trazoSuave} />
        <rect x="78" y="92" width="60" height="4" rx="2" fill={PALETA.trazo} />
        <rect x="78" y="100" width="84" height="3" rx="1.5" fill={PALETA.trazoSuave} />
        <rect x="78" y="106" width="70" height="3" rx="1.5" fill={PALETA.trazoSuave} />
        <line x1="70" y1="124" x2="170" y2="124" stroke={PALETA.trazoSuave} />
        <text x="78" y="135" fontSize="7" fontFamily={FONT} fill={PALETA.rojo} fontWeight="700">
          © 2019
        </text>
        <text x="120" y="135" fontSize="6.5" fontFamily={FONT} fill={PALETA.texto}>
          Todos los derechos
        </text>

        {/* redes: sin enlace */}
        <rect x="70" y="152" width="100" height="28" rx="6" fill="#fff" stroke={PALETA.trazoSuave} />
        {[84, 104, 124].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy="166" r="7" fill={PALETA.relleno} stroke={PALETA.trazoSuave} />
            <line x1={cx - 3} y1="166" x2={cx + 3} y2="166" stroke={PALETA.trazo} strokeWidth="1.5" strokeLinecap="round" />
          </g>
        ))}
        <text x="140" y="169" fontSize="6.5" fontFamily={FONT} fill={PALETA.texto}>
          sin enlace
        </text>

        {/* letrero */}
        <rect x="84" y="188" width="72" height="14" rx="4" fill={PALETA.rojoSuave} stroke={PALETA.rojo} strokeWidth="1.2" />
        <text x="120" y="198" fontSize="7.5" fontWeight="700" fontFamily={FONT} fill={PALETA.rojo} textAnchor="middle">
          ¿CERRADO?
        </text>
      </Celular>

      {/* pulso: lo que Brújula busca */}
      <circle cx="198" cy="176" r="20" fill={PALETA.violetaSuave} />
      <polyline
        points="184,176 190,176 193,168 197,184 201,172 204,176 212,176"
        fill="none"
        stroke={PALETA.violeta}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// ── Pasos de "Cómo funciona" ──
// Más bajas que las escenas (240×150): acompañan una columna de texto, no
// una tarjeta completa, y las tres juntas deben caber en una fila sin pelear
// con "Qué revisamos".

/** Nos dices quién eres: el formulario corto, con el sitio como campo activo. */
function PasoDatos() {
  return (
    <svg viewBox="0 0 240 150" className="mx-auto h-auto w-full max-w-[220px]" aria-hidden="true" focusable="false">
      <rect x="60" y="12" width="120" height="126" rx="10" fill="#fff" stroke={PALETA.trazo} strokeWidth="2" />

      <rect x="72" y="26" width="30" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
      <rect x="72" y="33" width="96" height="15" rx="5" fill={PALETA.relleno} />
      <text x="78" y="43" fontSize="6.5" fontFamily={FONT} fill={PALETA.texto}>
        Tornillería Ruiz
      </text>

      <rect x="72" y="56" width="24" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
      <rect x="72" y="63" width="96" height="15" rx="5" fill={PALETA.relleno} />
      <text x="78" y="73" fontSize="6.5" fontFamily={FONT} fill={PALETA.texto}>
        ruiz@correo.mx
      </text>

      <rect x="72" y="86" width="36" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
      <rect x="72" y="93" width="96" height="15" rx="5" fill="#fff" stroke={PALETA.violeta} strokeWidth="1.5" />
      <text x="78" y="103" fontSize="6.5" fontFamily={FONT} fill={PALETA.texto}>
        tornilleriaruiz.mx
      </text>
      <line x1="142" y1="96.5" x2="142" y2="104.5" stroke={PALETA.violeta} strokeWidth="1.5" strokeLinecap="round" />

      <rect x="72" y="116" width="96" height="14" rx="7" fill={PALETA.violeta} />
      <text x="120" y="125.5" fontSize="7" fontWeight="700" fontFamily={FONT} fill="#fff" textAnchor="middle">
        Empezar
      </text>
    </svg>
  )
}

/** Nos cuentas cómo vendes: una pregunta del wizard con su opción elegida. */
function PasoPreguntas() {
  return (
    <svg viewBox="0 0 240 150" className="mx-auto h-auto w-full max-w-[220px]" aria-hidden="true" focusable="false">
      <text x="120" y="26" fontSize="8.5" fontWeight="700" fontFamily={FONT} fill="#27272A" textAnchor="middle">
        ¿Cómo te llegan clientes?
      </text>

      <rect x="60" y="38" width="120" height="18" rx="9" fill="#fff" stroke={PALETA.trazoSuave} />
      <text x="120" y="49.5" fontSize="6.5" fontFamily={FONT} fill={PALETA.texto} textAnchor="middle">
        Me recomiendan
      </text>

      <rect x="60" y="62" width="120" height="18" rx="9" fill={PALETA.violetaSuave} stroke={PALETA.violeta} strokeWidth="1.5" />
      <circle cx="72" cy="71" r="5" fill={PALETA.violeta} />
      <path d="M69.7 71 l1.8 1.9 l3 -3.6" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <text x="124" y="73.5" fontSize="6.5" fontWeight="700" fontFamily={FONT} fill={PALETA.violeta} textAnchor="middle">
        Por WhatsApp
      </text>

      <rect x="60" y="86" width="120" height="18" rx="9" fill="#fff" stroke={PALETA.trazoSuave} />
      <text x="120" y="97.5" fontSize="6.5" fontFamily={FONT} fill={PALETA.texto} textAnchor="middle">
        Pasan y me ven
      </text>

      {/* el avance del cuestionario */}
      {[108, 120, 132].map((cx, i) => (
        <circle key={cx} cx={cx} cy="122" r="3" fill={i === 0 ? PALETA.violeta : PALETA.trazoSuave} />
      ))}
    </svg>
  )
}

/** Te lo contamos: el plan saliendo del sobre, ya en tu correo. */
function PasoResultado() {
  return (
    <svg viewBox="0 0 240 150" className="mx-auto h-auto w-full max-w-[220px]" aria-hidden="true" focusable="false">
      {/* el resultado, con la forma del plan */}
      <rect x="78" y="10" width="84" height="80" rx="8" fill="#fff" stroke={PALETA.trazo} strokeWidth="2" />
      <text x="86" y="24" fontSize="5.5" fontWeight="700" fontFamily={FONT} fill={PALETA.violeta}>
        TU RESULTADO
      </text>
      <rect x="86" y="32" width="22" height="8" rx="4" fill={PALETA.violeta} />
      <rect x="112" y="34" width="40" height="3.5" rx="1.75" fill={PALETA.trazo} />
      <rect x="86" y="46" width="22" height="8" rx="4" fill={PALETA.violetaSuave} />
      <rect x="112" y="48" width="32" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
      <rect x="86" y="60" width="22" height="8" rx="4" fill={PALETA.rojoSuave} />
      <rect x="112" y="62" width="36" height="3.5" rx="1.75" fill={PALETA.trazoSuave} />
      <line x1="110" y1="63.75" x2="150" y2="63.75" stroke={PALETA.rojo} strokeWidth="1.2" />

      {/* el sobre que lo trae */}
      <rect x="64" y="80" width="112" height="56" rx="8" fill={PALETA.violetaSuave} stroke={PALETA.violeta} strokeWidth="2" />
      <path d="M64 86 L120 118 L176 86" fill="none" stroke={PALETA.violeta} strokeWidth="2" strokeLinejoin="round" />

      {/* llegó */}
      <circle cx="196" cy="28" r="14" fill={PALETA.violetaSuave} />
      <path d="M190 28 l4 4 l8 -9" fill="none" stroke={PALETA.violeta} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export const ESCENAS_PASOS: Record<PasoId, ComponentType> = {
  datos: PasoDatos,
  preguntas: PasoPreguntas,
  resultado: PasoResultado,
}

export const ESCENAS_DENTRO: Record<TemaId, ComponentType> = {
  llegan: EscenaLlegan,
  seguimiento: EscenaSeguimiento,
  cobras: EscenaCobras,
}

export const ESCENAS: Record<EscenaId, ComponentType> = {
  encuentran: EscenaEncuentran,
  entienden: EscenaEntienden,
  vivo: EscenaVivo,
}
