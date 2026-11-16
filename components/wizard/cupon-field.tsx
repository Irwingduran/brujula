"use client"

import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { CheckCircle, Ticket } from "@phosphor-icons/react"
import { getCuponActivo, loadOrigen, setCuponOrigen, type Cupon } from "@/lib/origen"
import { cn } from "@/lib/utils"

/**
 * Código de campaña escrito a mano (para quien llegó sin el QR ni la URL con
 * ?cupon=). Se guarda en el mismo lugar que el cupón de la URL, así el resto del
 * flujo (creación del lead, beneficio en el resultado) no distingue de dónde vino.
 */
export function CuponField() {
  const [codigo, setCodigo] = useState("")
  const [cupon, setCupon] = useState<Cupon | null>(null)
  const [touched, setTouched] = useState(false)

  // localStorage sólo existe en el cliente; evita desajustes de hidratación.
  useEffect(() => {
    const guardado = loadOrigen()?.cupon
    if (!guardado) return
    setCodigo(guardado)
    setCupon(getCuponActivo(guardado))
  }, [])

  function aplicar(raw: string) {
    const limpio = raw.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32)
    setCodigo(limpio)
    const activo = getCuponActivo(limpio)
    setCupon(activo)
    setCuponOrigen(activo ? activo.codigo : null)
  }

  const invalido = touched && codigo.length >= 3 && !cupon

  return (
    <div className="px-2">
      <label htmlFor="cupon" className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Ticket className="h-4 w-4" />
        ¿Tienes un código? <span className="font-normal">(opcional)</span>
      </label>
      <div className="flex items-center gap-3">
        <input
          id="cupon"
          type="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          value={codigo}
          onChange={(e) => aplicar(e.target.value)}
          onBlur={() => setTouched(true)}
          placeholder="Código del cupón"
          className={cn(
            "w-full max-w-xs rounded-xl border-2 bg-white px-4 py-2.5 text-sm font-semibold uppercase tracking-wider text-foreground transition-all focus:outline-none focus:ring-4 focus:ring-primary/10",
            cupon ? "border-accent focus:border-accent" : invalido ? "border-destructive/60 focus:border-destructive" : "border-border focus:border-primary"
          )}
        />
        {cupon && <CheckCircle className="h-6 w-6 shrink-0 text-accent" weight="fill" />}
      </div>
      {cupon && (
        <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-2 text-sm font-medium text-emerald-700">
          {cupon.beneficio} <span className="font-normal text-muted-foreground">· {cupon.campana}</span>
        </motion.p>
      )}
      {invalido && <p className="mt-2 text-sm text-destructive font-medium">No reconocemos este código. Puedes continuar sin él.</p>}
    </div>
  )
}
