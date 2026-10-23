"use client"

import { useEffect, useRef, useState } from "react"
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
 * Fondo ambiental del sitio (receta 1 de la skill diseno1.1: constelación +
 * figuras en CSS 3D), adaptado a Brújula: antes de la brújula se navegaba por
 * las estrellas.
 *
 * - Capa lejana: campo de estrellas en canvas que avanza muy despacio hacia
 *   quien mira y se une en constelaciones. Una estrella fija y más brillante
 *   arriba a la derecha hace de estrella del norte.
 * - Capa cercana: esferas armilares (anillos que giran en 3D), el instrumento
 *   de navegación clásico, con más parallax que las estrellas.
 * - Parallax por scroll en ambas capas y por puntero fino en escritorio.
 * - Completa en la landing, tranquila en el resto; en /admin no se monta,
 *   porque sus pantallas tapan el fondo y sería trabajo invisible.
 * - Móvil: la mitad de estrellas y de esferas, `devicePixelRatio` máximo 2.
 * - El canvas se detiene con la pestaña oculta; con movimiento reducido se
 *   pinta un solo cuadro y nada se mueve.
 * - Sin aurora ni haces de luz de la receta original: la landing ya no usa
 *   manchas difuminadas.
 */

interface Esfera {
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

const COMPLETA: Esfera[] = [
  // Abajo a la derecha, fuera del panel del hero: dos círculos juntos se amontonan.
  { x: "84%", y: "88%", size: 260, depth: 0.85, spin: 48, mobile: true },
  { x: "-4%", y: "14%", size: 180, depth: 0.6, spin: 40 },
  { x: "30%", y: "86%", size: 120, depth: 0.4, spin: 34, mobile: true },
]

const TRANQUILA: Esfera[] = [{ x: "82%", y: "70%", size: 200, depth: 0.5, spin: 60, mobile: true }]

/** Inclinación de cada anillo de la esfera armilar. */
const ANILLOS = ["rotateY(0deg)", "rotateY(60deg)", "rotateY(120deg)", "rotateX(90deg)", "rotateX(90deg) scale(0.62)"]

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
  const cieloY = useTransform(scroll, (v) => v * -60)

  if (pathname.startsWith("/admin")) return null

  const completa = pathname === "/"
  const esferas = (completa ? COMPLETA : TRANQUILA).filter((e) => !movil || e.mobile)

  return (
    <div aria-hidden="true" className={`amb-root ${completa ? "amb-completa" : "amb-tranquila"}`}>
      <motion.div className="amb-cielo" style={{ y: reducir ? 0 : cieloY }}>
        <Constelacion densa={completa} movil={movil} reducir={reducir} px={px} py={py} />
        <span className="amb-norte" />
      </motion.div>
      <div className="amb-escena">
        {esferas.map((esfera, i) => (
          <Flotante key={`${esfera.x}-${esfera.y}`} esfera={esfera} indice={i} px={px} py={py} scroll={scroll} reducir={reducir} />
        ))}
      </div>
      <div className="amb-vineta" />
    </div>
  )
}

/**
 * Color de `--primary` en un formato que el canvas entienda. Se resuelve con
 * un canvas de prueba: si el navegador no acepta `oklch` en canvas, el
 * `fillStyle` no cambia y se usa el violeta de respaldo.
 */
function colorPrimario(): string {
  const valor = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim()
  const prueba = document.createElement("canvas").getContext("2d")
  if (!prueba || !valor) return "#4c1d95"
  prueba.fillStyle = "#010203"
  prueba.fillStyle = valor
  return prueba.fillStyle === "#010203" ? "#4c1d95" : prueba.fillStyle
}

/** Estrellas que vienen desde el fondo y se unen en constelaciones. */
function Constelacion({
  densa,
  movil,
  reducir,
  px,
  py,
}: {
  densa: boolean
  movil: boolean
  reducir: boolean
  px: MotionValue<number>
  py: MotionValue<number>
}) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ctx = el.getContext("2d")
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const cantidad = Math.round((densa ? 120 : 60) * (movil ? 0.5 : 1))
    const velocidad = densa ? 0.7 : 0.35
    const PROFUNDIDAD = 1000
    const ENLACE = movil ? 90 : 120
    const color = colorPrimario()

    type Estrella = { x: number; y: number; z: number }
    const estrellas: Estrella[] = []
    const nacer = (s: Estrella, lejos = true) => {
      s.x = (Math.random() - 0.5) * 2
      s.y = (Math.random() - 0.5) * 2
      s.z = lejos ? PROFUNDIDAD : Math.random() * PROFUNDIDAD
    }
    for (let i = 0; i < cantidad; i++) {
      const s = { x: 0, y: 0, z: 0 }
      nacer(s, false)
      estrellas.push(s)
    }

    let w = 0
    let h = 0
    let raf = 0
    const medir = () => {
      w = el.clientWidth
      h = el.clientHeight
      el.width = w * dpr
      el.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    medir()
    window.addEventListener("resize", medir)

    const pintar = (mover: boolean) => {
      ctx.clearRect(0, 0, w, h)
      const cx = w / 2 + px.get() * 24
      const cy = h / 2 + py.get() * 24
      const visibles: { x: number; y: number; a: number }[] = []
      ctx.fillStyle = color
      for (const s of estrellas) {
        if (mover) {
          s.z -= velocidad
          if (s.z < 1) nacer(s)
        }
        const k = 420 / s.z
        const x = cx + s.x * w * 0.6 * k
        const y = cy + s.y * h * 0.6 * k
        if (x < -20 || x > w + 20 || y < -20 || y > h + 20) {
          if (mover) nacer(s)
          continue
        }
        const cerca = 1 - s.z / PROFUNDIDAD
        const a = Math.min(1, cerca * 1.3)
        ctx.globalAlpha = a * 0.75
        ctx.beginPath()
        ctx.arc(x, y, Math.max(0.5, 2 * cerca), 0, Math.PI * 2)
        ctx.fill()
        if (a > 0.4) visibles.push({ x, y, a })
      }
      ctx.strokeStyle = color
      ctx.lineWidth = 0.6
      for (let i = 0; i < visibles.length; i++) {
        for (let j = i + 1; j < visibles.length; j++) {
          const dist = Math.hypot(visibles[i].x - visibles[j].x, visibles[i].y - visibles[j].y)
          if (dist >= ENLACE) continue
          ctx.globalAlpha = (1 - dist / ENLACE) * 0.32 * Math.min(visibles[i].a, visibles[j].a)
          ctx.beginPath()
          ctx.moveTo(visibles[i].x, visibles[i].y)
          ctx.lineTo(visibles[j].x, visibles[j].y)
          ctx.stroke()
        }
      }
      ctx.globalAlpha = 1
    }

    if (reducir) {
      pintar(false)
      return () => window.removeEventListener("resize", medir)
    }

    const ciclo = () => {
      pintar(true)
      raf = requestAnimationFrame(ciclo)
    }
    const visibilidad = () => {
      cancelAnimationFrame(raf)
      if (!document.hidden) raf = requestAnimationFrame(ciclo)
    }
    raf = requestAnimationFrame(ciclo)
    document.addEventListener("visibilitychange", visibilidad)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("resize", medir)
      document.removeEventListener("visibilitychange", visibilidad)
    }
  }, [densa, movil, reducir, px, py])

  return <canvas ref={ref} className="amb-estrellas" />
}

function Flotante({
  esfera,
  indice,
  px,
  py,
  scroll,
  reducir,
}: {
  esfera: Esfera
  indice: number
  px: MotionValue<number>
  py: MotionValue<number>
  scroll: MotionValue<number>
  reducir: boolean
}) {
  const rango = 40 * esfera.depth
  const x = useTransform(px, (v) => v * rango)
  const yPuntero = useTransform(py, (v) => v * rango)
  const yScroll = useTransform(scroll, (v) => -v * 260 * esfera.depth)
  const y = useTransform([yPuntero, yScroll] as MotionValue<number>[], ([a, b]: number[]) => a + b)

  return (
    <motion.div
      className="amb-flotante"
      style={{
        left: esfera.x,
        top: esfera.y,
        width: esfera.size,
        height: esfera.size,
        x: reducir ? 0 : x,
        y: reducir ? 0 : y,
        scale: 0.75 + esfera.depth * 0.35,
        opacity: 0.35 + esfera.depth * 0.5,
      }}
    >
      <div
        className={`amb-giro ${reducir ? "" : "amb-anima"}`}
        style={{
          width: esfera.size,
          height: esfera.size,
          animationDuration: `${esfera.spin}s`,
          animationDelay: `${-indice * 7}s`,
          ["--inclina" as string]: `${(indice % 3) * 14 - 10}deg`,
        }}
      >
        {ANILLOS.map((transform, i) => (
          <span key={transform} className="amb-anillo" style={{ transform, opacity: 1 - i * 0.14 }} />
        ))}
        <span className="amb-eje" />
      </div>
    </motion.div>
  )
}
