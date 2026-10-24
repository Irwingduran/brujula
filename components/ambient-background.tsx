"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { motion, useMotionValue, useScroll, useSpring, useTransform, type MotionValue } from "framer-motion"
import { AgujaBrujula, Caratula, Rosa } from "@/components/brujula-svg"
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
            <Caratula paso={movil ? 10 : 5} numeros={!movil} />
          </div>
          <div className="amb-capa" style={{ transform: "translateZ(14px)" }}>
            <Rosa />
          </div>
        </div>

        <div className="amb-capa" style={{ transform: "translateZ(34px)" }}>
          <div className={`amb-aguja ${reducir ? "" : "amb-anima"}`}>
            <AgujaBrujula />
          </div>
        </div>

        {/* Aro de cristal, lo más alto: el borde que atrapa la luz. */}
        <span className="amb-cristal" style={{ transform: "translateZ(44px)" }} />
      </motion.div>
    </motion.div>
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
