/**
 * Piezas de la brújula de Brújula, en SVG, sobre una caja de 400 × 400.
 * Las comparten el fondo (components/ambient-background.tsx, en 3D) y el
 * panel del hero (components/landing/instrumento-hero.tsx, en plano), para
 * que siempre sean la misma brújula. Cada pieza llena su contenedor; quien
 * las usa decide si van apiladas en plano o a distintas alturas.
 *
 * Los colores son clases `amb-*` de app/ambient.css, derivadas de --primary.
 */

/** Carátula: aros, marcas cada `paso` grados y, opcionalmente, los grados cada 30°. */
export function Caratula({ paso = 5, numeros = true }: { paso?: number; numeros?: boolean }) {
  const marcas = Array.from({ length: 360 / paso }, (_, i) => i * paso)
  return (
    <svg viewBox="0 0 400 400" className="amb-svg">
      <circle cx="200" cy="200" r="196" className="amb-relleno" />
      <circle cx="200" cy="200" r="196" className="amb-trazo" strokeWidth="2" fill="none" />
      <circle cx="200" cy="200" r="150" className="amb-trazo-suave" strokeWidth="1.5" fill="none" />
      <circle cx="200" cy="200" r="60" className="amb-trazo-suave" strokeWidth="1" fill="none" strokeDasharray="3 5" />
      {marcas.map((a) => {
        const larga = a % 30 === 0
        return (
          <line
            key={a}
            x1="200"
            y1="10"
            x2="200"
            y2={larga ? 32 : 22}
            className={larga ? "amb-trazo" : "amb-trazo-suave"}
            strokeWidth={larga ? 2.5 : 1.2}
            strokeLinecap="round"
            transform={`rotate(${a} 200 200)`}
          />
        )
      })}
      {numeros &&
        Array.from({ length: 12 }, (_, i) => i * 30).map((a) => (
          <text
            key={a}
            x="200"
            y="52"
            textAnchor="middle"
            fontSize="13"
            fontWeight="600"
            className="amb-texto"
            transform={`rotate(${a} 200 200)`}
          >
            {a}
          </text>
        ))}
    </svg>
  )
}

/**
 * Rosa de los vientos de ocho puntas, con las cuatro cardinales más largas.
 * `tamLetra` agranda N, E, S y O cuando la brújula se dibuja chica, y
 * `radioLetra` las acerca al centro para que no toquen las marcas del aro.
 */
export function Rosa({ tamLetra = 26, radioLetra = 156 }: { tamLetra?: number; radioLetra?: number }) {
  const punta = (largo: number, ancho: number, angulo: number, clase: string) => (
    <g key={`${clase}-${angulo}`} transform={`rotate(${angulo} 200 200)`}>
      <path d={`M200 ${200 - largo} L${200 + ancho} 200 L200 200 Z`} className={clase} />
      <path d={`M200 ${200 - largo} L${200 - ancho} 200 L200 200 Z`} className="amb-rosa-sombra" />
    </g>
  )
  return (
    <svg viewBox="0 0 400 400" className="amb-svg">
      {[45, 135, 225, 315].map((a) => punta(95, 16, a, "amb-rosa-clara"))}
      {[0, 90, 180, 270].map((a) => punta(138, 22, a, "amb-rosa"))}
      {[
        { l: "N", x: 200, y: 200 - radioLetra },
        { l: "E", x: 200 + radioLetra, y: 200 },
        { l: "S", x: 200, y: 200 + radioLetra },
        { l: "O", x: 200 - radioLetra, y: 200 },
      ].map(({ l, x, y }) => (
        <text
          key={l}
          x={x}
          y={y}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={tamLetra}
          fontWeight="700"
          className={l === "N" ? "amb-norte" : "amb-texto"}
        >
          {l}
        </text>
      ))}
    </svg>
  )
}

/** Aguja: mitad violeta hacia el norte, mitad gris hacia el sur. Apunta al norte; quien la usa la gira. */
export function AgujaBrujula() {
  return (
    <svg viewBox="0 0 400 400" className="amb-svg">
      <path d="M200 70 L214 200 L186 200 Z" className="amb-aguja-norte" />
      <path d="M200 330 L214 200 L186 200 Z" className="amb-aguja-sur" />
      <circle cx="200" cy="200" r="11" className="amb-eje" strokeWidth="3" />
    </svg>
  )
}
