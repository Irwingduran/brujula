"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { motion, useMotionValue, useScroll, useSpring, useTransform, type MotionValue } from "framer-motion"
import { useMenosMovimiento } from "@/hooks/use-menos-movimiento"

/**
 * Fondo ambiental del sitio: una sola brújula en CSS 3D, grande y tenue,
 * acostada en perspectiva a la derecha y recortada por el borde, para que
 * acompañe sin amontonar. Detalle de la marca, no decoración genérica.
 *
 * Dos capas con parallax distinto:
 * - Lejana: una carta náutica (anillos de distancia y líneas de rumbo) que
 *   sólo se desliza con el scroll.
 * - Cercana: la brújula, con canto, carátula, rosa de los vientos, aguja y
 *   aro de cristal a distintas alturas (`translateZ`). Al inclinarse con el
 *   puntero (escritorio) y acostarse con el scroll, cada pieza se mueve
 *   distinto: profundidad real, no una imagen plana.
 *
 * La carátula gira muy despacio y la aguja casi no: como una brújula de
 * verdad, la caja se mueve y la aguja sigue al norte, con un temblor leve.
 * Completa en la landing, tranquila en el resto, apagada en /admin (sus
 * pantallas la tapan). En móvil, sin números ni la mitad de las marcas.
 * Con movimiento reducido todo queda quieto. Colores desde `--primary`.
 */
export function AmbientBackground() {
  const pathname = usePathname()
  const reducir = useMenosMovimiento()
  const [movil, setMovil] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)")
    const actualizar = () => setMovil(mq.matches)
    actualizar()
    mq.addEventListener("change", actualizar)
    return () => mq.removeEventListener("change", actualizar)
  }, [])

  // Puntero (sólo puntero fino), suavizado con un resorte: inclina la brújula.
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const px = useSpring(rawX, { stiffness: 30, damping: 16 })
  const py = useSpring(rawY, { stiffness: 30, damping: 16 })
  useEffect(() => {
    if (reducir || !window.matchMedia("(pointer: fine)").matches) return
    const mover = (e: PointerEvent) => {
      rawX.set((e.clientX / window.innerWidth - 0.5) * 2)
      rawY.set((e.clientY / window.innerHeight - 0.5) * 2)
    }
    window.addEventListener("pointermove", mover, { passive: true })
    return () => window.removeEventListener("pointermove", mover)
  }, [reducir, rawX, rawY])

  const { scrollYProgress } = useScroll()
  const scroll = useSpring(scrollYProgress, { stiffness: 50, damping: 20 })
  const cartaY = useTransform(scroll, (v) => v * -40)

  if (pathname.startsWith("/admin")) return null

  const completa = pathname === "/"

  return (
    <div aria-hidden="true" className={`amb-root ${completa ? "amb-completa" : "amb-tranquila"}`}>
      <motion.div className="amb-carta" style={{ y: reducir ? 0 : cartaY }}>
        <Carta movil={movil} />
      </motion.div>
      <Brujula px={px} py={py} scroll={scroll} reducir={reducir} movil={movil} />
      <div className="amb-vineta" />
    </div>
  )
}

/** Inclinación base: la brújula acostada como sobre una mesa. */
const INCLINACION = 58

function Brujula({
  px,
  py,
  scroll,
  reducir,
  movil,
}: {
  px: MotionValue<number>
  py: MotionValue<number>
  scroll: MotionValue<number>
  reducir: boolean
  movil: boolean
}) {
  // Con el scroll se acuesta un poco más y sube; con el puntero se ladea.
  const rotateX = useTransform([py, scroll] as MotionValue<number>[], ([y, s]: number[]) => INCLINACION + y * -4 + s * 10)
  const rotateY = useTransform(px, (x) => x * 5)
  const y = useTransform(scroll, (s) => s * -90)

  return (
    <motion.div className="amb-escena" style={{ y: reducir ? 0 : y }}>
      <motion.div
        className="amb-plano"
        style={{ rotateX: reducir ? INCLINACION : rotateX, rotateY: reducir ? 0 : rotateY }}
      >
        {/* Canto: aros apilados hacia abajo, dan el grosor de la caja. */}
        {[-16, -11, -6].map((z) => (
          <span key={z} className="amb-canto" style={{ transform: `translateZ(${z}px)` }} />
        ))}

        {/* La caja (carátula y rosa) gira despacio; la aguja no va aquí. */}
        <div className={`amb-caja ${reducir ? "" : "amb-anima"}`}>
          <div className="amb-capa" style={{ transform: "translateZ(0px)" }}>
            <Caratula movil={movil} />
          </div>
          <div className="amb-capa" style={{ transform: "translateZ(14px)" }}>
            <Rosa />
          </div>
        </div>

        <div className="amb-capa" style={{ transform: "translateZ(34px)" }}>
          <div className={`amb-aguja ${reducir ? "" : "amb-anima"}`}>
            <Aguja />
          </div>
        </div>

        {/* Aro de cristal, lo más alto: el borde que atrapa la luz. */}
        <span className="amb-cristal" style={{ transform: "translateZ(44px)" }} />
      </motion.div>
    </motion.div>
  )
}

/** Carátula: aros, marcas cada 5° (10° en móvil) y grados cada 30°. */
function Caratula({ movil }: { movil: boolean }) {
  const paso = movil ? 10 : 5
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
      {!movil &&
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

/** Rosa de los vientos de ocho puntas, con las cuatro cardinales más largas. */
function Rosa() {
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
        { l: "N", x: 200, y: 44 },
        { l: "E", x: 356, y: 200 },
        { l: "S", x: 200, y: 356 },
        { l: "O", x: 44, y: 200 },
      ].map(({ l, x, y }) => (
        <text
          key={l}
          x={x}
          y={y}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="26"
          fontWeight="700"
          className={l === "N" ? "amb-norte" : "amb-texto"}
        >
          {l}
        </text>
      ))}
    </svg>
  )
}

/** Aguja: mitad violeta hacia el norte, mitad gris hacia el sur. */
function Aguja() {
  return (
    <svg viewBox="0 0 400 400" className="amb-svg">
      <path d="M200 70 L214 200 L186 200 Z" className="amb-aguja-norte" />
      <path d="M200 330 L214 200 L186 200 Z" className="amb-aguja-sur" />
      <circle cx="200" cy="200" r="11" className="amb-eje" strokeWidth="3" />
    </svg>
  )
}

/** Carta náutica: anillos de distancia y 16 líneas de rumbo (8 en móvil). */
function Carta({ movil }: { movil: boolean }) {
  const rumbos = Array.from({ length: movil ? 8 : 16 }, (_, i) => (i * 360) / (movil ? 8 : 16))
  return (
    <svg viewBox="0 0 1000 1000" className="amb-carta-svg" preserveAspectRatio="xMidYMid meet">
      {[120, 240, 360, 480].map((r) => (
        <circle key={r} cx="500" cy="500" r={r} fill="none" className="amb-carta-trazo" strokeWidth="1" />
      ))}
      {rumbos.map((a) => (
        <line
          key={a}
          x1="500"
          y1="500"
          x2="500"
          y2="0"
          className="amb-carta-trazo"
          strokeWidth="1"
          strokeDasharray="2 8"
          transform={`rotate(${a} 500 500)`}
        />
      ))}
    </svg>
  )
}
