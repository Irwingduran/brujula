"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { CheckCircle, MagnifyingGlass, Scales } from "@phosphor-icons/react"

/**
 * Pantalla de espera mientras Estocolmo valida: sondea el estado por token cada
 * 5 segundos y recarga la página cuando el diagnóstico quedó publicado (o
 * cuando el servidor decidió mostrar el provisional). El tope duro de 5
 * minutos vive en el servidor (ESPERA_MAXIMA_MS); aquí sólo hay un respaldo
 * por si el sondeo mismo falla de corrido.
 */
export function EsperaValidacion({ token }: { token: string }) {
  const router = useRouter()
  const [fallas, setFallas] = useState(0)
  const terminadoRef = useRef(false)

  useEffect(() => {
    const revisar = async () => {
      if (terminadoRef.current) return
      try {
        const r = await fetch(`/api/resultado/${token}/estado`, { cache: "no-store" })
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        const { fase } = (await r.json()) as { fase: string }
        if (fase !== "validando") {
          terminadoRef.current = true
          router.refresh()
        }
      } catch {
        setFallas((n) => n + 1)
      }
    }
    const timer = setInterval(revisar, 5_000)
    // Respaldo: si el sondeo falló sin parar, el servidor igual resolverá la
    // fase al recargar (timeout incluido).
    const respaldo = setTimeout(() => {
      terminadoRef.current = true
      router.refresh()
    }, 6 * 60 * 1000)
    return () => {
      clearInterval(timer)
      clearTimeout(respaldo)
    }
  }, [token, router])

  const pasos = [
    { icono: CheckCircle, texto: "Lo que nos contaste de tu negocio", hecho: true },
    { icono: CheckCircle, texto: "Lo que un cliente nuevo encuentra de ti", hecho: true },
    { icono: Scales, texto: "Cruzando las dos miradas, componente por componente", hecho: false },
  ]

  return (
    <section className="glass-card mt-10 overflow-hidden rounded-2xl">
      <div className="space-y-6 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10"
          >
            <MagnifyingGlass className="h-5 w-5 text-primary" />
          </motion.div>
          <div>
            <p className="font-semibold text-foreground">Verificando tu diagnóstico desde fuera</p>
            <p className="text-sm text-muted-foreground">Suele tardar menos de dos minutos. No cierres esta página — se actualiza sola.</p>
          </div>
        </div>

        <ol className="space-y-3">
          {pasos.map((p, i) => (
            <li key={i} className="flex items-center gap-3 text-sm">
              {p.hecho ? (
                <CheckCircle weight="fill" className="h-5 w-5 shrink-0 text-accent" />
              ) : (
                <motion.span
                  className="h-5 w-5 shrink-0 rounded-full border-2 border-primary/60 border-t-transparent"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
                />
              )}
              <span className={p.hecho ? "text-muted-foreground" : "font-medium text-foreground"}>{p.texto}</span>
            </li>
          ))}
        </ol>

        {fallas >= 3 && (
          <p className="text-xs text-muted-foreground">
            La conexión anda lenta; seguimos intentando. Si esta pantalla no avanza, recarga en un minuto — tu enlace no caduca.
          </p>
        )}
      </div>
    </section>
  )
}
