"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion"

/**
 * Fondo ambiental del sitio (receta 5 de la skill diseno1.1: objetos del tema
 * en CSS 3D). El objeto de Brújula es la brújula: discos con dos caras y canto
 * real que giran despacio a distintas profundidades, sobre una cuadrícula de
 * mapa que se desliza con el scroll.
 *
 * - Dos capas con parallax distinto: la cuadrícula (lejana, sólo scroll) y las
 *   brújulas (cercanas, scroll y puntero según su profundidad).
 * - Completa en la landing, tranquila en el resto; en /admin no se monta,
 *   porque sus pantallas tapan el fondo y sería trabajo invisible.
 * - Móvil: la mitad de brújulas y sin parallax de puntero.
 * - Sólo `transform` y `opacity`. Con movimiento reducido todo queda quieto.
 * - Los colores salen de `--primary` (ver app/ambient.css), no de hex sueltos.
 */

interface Pieza {
  x: string
  y: string
  /** Diámetro en px. */
  size: number
  /** 0 lejos … 1 cerca: escala, opacidad y fuerza del parallax. */
  depth: number
  /** Segundos por vuelta. */
  spin: number
  /** Se queda en móvil. */
  mobile?: boolean
}

const COMPLETA: Pieza[] = [
  { x: "84%", y: "10%", size: 132, depth: 0.9, spin: 16, mobile: true },
  { x: "4%", y: "22%", size: 92, depth: 0.7, spin: 13, mobile: true },
  { x: "62%", y: "70%", size: 76, depth: 0.5, spin: 11 },
  { x: "3%", y: "84%", size: 110, depth: 0.6, spin: 18, mobile: true },
  { x: "44%", y: "6%", size: 52, depth: 0.3, spin: 10 },
  { x: "92%", y: "58%", size: 60, depth: 0.35, spin: 12 },
]

const TRANQUILA: Pieza[] = [
  { x: "86%", y: "12%", size: 96, depth: 0.55, spin: 22, mobile: true },
  { x: "5%", y: "64%", size: 72, depth: 0.4, spin: 18, mobile: true },
  { x: "60%", y: "86%", size: 48, depth: 0.25, spin: 16 },
]

/** Segmentos del canto: suficientes para que de lado se lea como cilindro. */
const SEGMENTOS = 16

export function AmbientBackground() {
  const pathname = usePathname()
  const reducir = useReducedMotion() ?? false
  const [movil, setMovil] = useState(true)

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)")
    const actualizar = () => setMovil(mq.matches)
    actualizar()
    mq.addEventListener("change", actualizar)
    return () => mq.removeEventListener("change", actualizar)
  }, [])

  // Parallax de puntero (sólo puntero fino), suavizado con un resorte.
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const px = useSpring(rawX, { stiffness: 40, damping: 18 })
  const py = useSpring(rawY, { stiffness: 40, damping: 18 })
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
  const scroll = useSpring(scrollYProgress, { stiffness: 60, damping: 20 })
  const mapaY = useTransform(scroll, (v) => v * -80)

  if (pathname.startsWith("/admin")) return null

  const completa = pathname === "/"
  const piezas = (completa ? COMPLETA : TRANQUILA).filter((p) => !movil || p.mobile)

  return (
    <div aria-hidden="true" className={`amb-root ${completa ? "amb-completa" : "amb-tranquila"}`}>
      <motion.div className="amb-mapa" style={{ y: reducir ? 0 : mapaY }} />
      <div className="amb-escena">
        {piezas.map((pieza, i) => (
          <Flotante key={`${pieza.x}-${pieza.y}`} pieza={pieza} indice={i} px={px} py={py} scroll={scroll} reducir={reducir} />
        ))}
      </div>
      <div className="amb-vineta" />
    </div>
  )
}

function Flotante({
  pieza,
  indice,
  px,
  py,
  scroll,
  reducir,
}: {
  pieza: Pieza
  indice: number
  px: MotionValue<number>
  py: MotionValue<number>
  scroll: MotionValue<number>
  reducir: boolean
}) {
  const rango = 36 * pieza.depth
  const x = useTransform(px, (v) => v * rango)
  const yPuntero = useTransform(py, (v) => v * rango)
  const yScroll = useTransform(scroll, (v) => -v * 240 * pieza.depth)
  const y = useTransform([yPuntero, yScroll] as MotionValue<number>[], ([a, b]: number[]) => a + b)

  return (
    <motion.div
      className="amb-flotante"
      style={{
        left: pieza.x,
        top: pieza.y,
        width: pieza.size,
        height: pieza.size,
        x: reducir ? 0 : x,
        y: reducir ? 0 : y,
        scale: 0.75 + pieza.depth * 0.4,
        opacity: 0.35 + pieza.depth * 0.5,
      }}
    >
      <div
        className={`amb-giro ${reducir ? "" : "amb-anima"}`}
        style={{
          width: pieza.size,
          height: pieza.size,
          animationDuration: `${pieza.spin}s`,
          animationDelay: `${-indice * 2.7}s`,
          ["--inclina" as string]: `${(indice % 3) * 16 - 16}deg`,
        }}
      >
        <Brujula size={pieza.size} />
      </div>
    </motion.div>
  )
}

/** Disco de brújula: cara, reverso y canto de `SEGMENTOS` piezas. */
function Brujula({ size }: { size: number }) {
  const grosor = Math.max(6, size * 0.09)
  const r = size / 2
  const ancho = (2 * Math.PI * r) / SEGMENTOS + 0.5

  return (
    <>
      <span className="amb-cara" style={{ width: size, height: size, transform: `translateZ(${grosor / 2}px)` }}>
        <Caratula />
      </span>
      <span
        className="amb-cara amb-reverso"
        style={{ width: size, height: size, transform: `rotateY(180deg) translateZ(${grosor / 2}px)` }}
      />
      {Array.from({ length: SEGMENTOS }, (_, i) => (
        <span
          key={i}
          className="amb-canto"
          style={{
            width: ancho,
            height: grosor,
            left: r - ancho / 2,
            top: r - grosor / 2,
            transform: `rotateZ(${(360 / SEGMENTOS) * i}deg) translateY(${-r}px) rotateX(90deg)`,
          }}
        />
      ))}
    </>
  )
}

/** Carátula: aro, cuatro marcas cardinales y la aguja (mitad violeta, mitad gris). */
function Caratula() {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.5" />
      {[0, 90, 180, 270].map((a) => (
        <line
          key={a}
          x1="50"
          y1="12"
          x2="50"
          y2="19"
          stroke="currentColor"
          strokeOpacity=".6"
          strokeWidth="2"
          strokeLinecap="round"
          transform={`rotate(${a} 50 50)`}
        />
      ))}
      <path d="M50 22 L57 50 L43 50 Z" fill="currentColor" />
      <path d="M50 78 L57 50 L43 50 Z" fill="currentColor" fillOpacity=".25" />
      <circle cx="50" cy="50" r="3.5" fill="currentColor" />
    </svg>
  )
}
