import type { ComponentType } from "react"
import type { EscenaId } from "@/lib/landing-content"

/**
 * Escenas de "Qué revisamos": una por eje del veredicto, dibujadas con la
 * misma paleta que las tarjetas del resultado (violeta para lo que hace
 * Brújula, rojo para lo que falla, verde para lo que está bien).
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
  verde: "#10B981",
  ambar: "#F59E0B",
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
                fill={PALETA.ambar}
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
            fill={i < 4 ? PALETA.ambar : PALETA.trazoSuave}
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

export const ESCENAS: Record<EscenaId, ComponentType> = {
  encuentran: EscenaEncuentran,
  entienden: EscenaEntienden,
  vivo: EscenaVivo,
}
