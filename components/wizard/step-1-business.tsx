"use client"

import { INDUSTRIES, COMPANY_SIZES, PAIN_POINTS, CURRENT_TOOLS, INDUSTRY_PAIN_SUGGESTIONS, INDUSTRY_PAIN_HINTS, INDUSTRY_PAIN_OVERRIDES } from "@/lib/constants"
import type { WizardStep1Data, PainPoint, CompanySize, CurrentTool, WebsiteAnalysis, PresenciaAnalysis } from "@/lib/types"
import type { PrecargaVisita } from "@/lib/visitas/precarga"
import { useState, useEffect, useRef, useCallback } from "react"
import { motion } from "framer-motion"
import { Check, CaretDown, Buildings, UsersThree, Warning, Wrench, ArrowRight, SpinnerGap, Sparkle, CheckCircle, Globe, User, Storefront } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"
import { StepNavTop, scrollToFirstError } from "./step-nav-top"
import { CuponField } from "./cupon-field"
import { AvisoPrivacidadLink } from "@/components/shared/aviso-privacidad-link"
import { TEXTOS_PRIVACIDAD } from "@/lib/privacidad"

interface Step1Props {
  data: WizardStep1Data | null
  /** Lo que ya sabíamos del negocio por su visita por fuera; `data` manda sobre esto. */
  precarga?: PrecargaVisita | null
  onComplete: (data: WizardStep1Data) => void
  // DEC-004/FORM-005: se llama una sola vez, cuando el nombre queda
  // disponible por primera vez (al perder foco), para crear la
  // WizardSession lo antes posible en el recorrido (DATA-011).
  onNombreCapturado?: (nombre: string) => void
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
}

// Ver next.config.mjs: sólo se pide el negocio cuando Google Places está configurado.
const PRESENCIA_GOOGLE = process.env.NEXT_PUBLIC_PRESENCIA_GOOGLE === "1"

/**
 * Cache de la personalización con IA de "¿Cuáles son tus principales
 * desafíos?", a nivel de módulo (sobrevive a que Step1Business se desmonte).
 * Sin esto, volver del paso 2 con "Atrás" remonta el componente, pierde
 * `aiOverrides`/`aiHints` y vuelve a llamar a /api/ai/pain-points — que al
 * tener temperatura alta devuelve etiquetas distintas cada vez, así que las
 * tarjetas que el dueño ya había marcado cambian de texto bajo sus ojos
 * (ver docs/tasks/PLAN-MEJORAS-APP.md #3).
 */
type PainOverrideMap = Partial<Record<PainPoint, { label: string; description: string }>>
const painPointsCache = new Map<string, { overrides: PainOverrideMap; hints: string[] }>()
// Ejemplos concretos por industria para el campo "¿Y en concreto qué ofreces?".
const EJEMPLOS_QUE_VENDE: Record<string, string> = {
  restaurante: "Ej: tacos de trompo, sushi, comida corrida",
  retail: "Ej: ropa para niños, refacciones, ferretería",
  servicios_profesionales: "Ej: despacho contable, abogados laborales, arquitectura",
  salud: "Ej: dentista, nutrióloga, fisioterapia",
  educacion: "Ej: clases de inglés, regularización, cursos de barbería",
  inmobiliaria: "Ej: renta de departamentos, venta de terrenos, administración de condominios",
  tecnologia: "Ej: desarrollo de apps, soporte de redes, cámaras de seguridad",
  manufactura: "Ej: uniformes industriales, muebles de madera, inyección de plástico",
  logistica: "Ej: fletes locales, mudanzas, paquetería",
}
function placeholderQueVende(industria: string): string {
  return EJEMPLOS_QUE_VENDE[industria] ?? "Ej: uniformes industriales, taller mecánico, clases de inglés"
}

function painPointsCacheKey(industria: string, industriaOtra?: string): string {
  return industria === "otra" ? `otra:${(industriaOtra ?? "").trim().toLowerCase()}` : industria
}

const presenciaKey = (negocio?: string, ciudad?: string, vende?: string) =>
  [negocio ?? "", ciudad ?? "", vende ?? ""].map((v) => v.trim().toLowerCase()).join("|")

export function Step1Business({ data, precarga, onComplete, onNombreCapturado }: Step1Props) {
  // `data` es el borrador guardado y manda siempre; `precarga` son los datos
  // que ya conocíamos del negocio cuando llega desde el enlace de su visita.
  // Esa precedencia es la que garantiza que nunca se pise lo que el dueño
  // escribió: si hay borrador, trae el paso 1 completo y gana.
  const [nombre, setNombre] = useState(data?.nombre ?? "")
  const nombreSessionCreated = useRef(Boolean(data?.nombre))
  const [industria, setIndustria] = useState(data?.industria ?? precarga?.industria ?? "")
  const [industriaOtra, setIndustriaOtra] = useState(data?.industria_otra ?? "")
  const [tamano, setTamano] = useState<CompanySize | "">(data?.tamano_empresa ?? "")
  const [dolores, setDolores] = useState<PainPoint[]>(data?.dolores_principales ?? [])
  const [dolorOtro, setDolorOtro] = useState(data?.dolor_otro ?? "")
  const [herramientas, setHerramientas] = useState<CurrentTool[]>(data?.herramientas_actuales ?? [])
  const [herramientaOtra, setHerramientaOtra] = useState(data?.herramienta_otra ?? "")
  
  // Website analysis states
  const [urlSitio, setUrlSitio] = useState(data?.url_sitio ?? precarga?.url_sitio ?? "")
  const [websiteAnalyzed, setWebsiteAnalyzed] = useState(!!data?.website_analysis)
  const [websiteError, setWebsiteError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const websiteAnalysisRef = useRef<WebsiteAnalysis | null>(data?.website_analysis ?? null)
  const lastAnalyzedUrl = useRef(data?.url_sitio ?? "")

  // Tu negocio: nombre y ciudad (obligatorios) y qué vende; alimentan la presencia exterior
  const [nombreNegocio, setNombreNegocio] = useState(data?.nombre_negocio ?? precarga?.nombre_negocio ?? "")
  const [ciudad, setCiudad] = useState(data?.ciudad ?? precarga?.ciudad ?? "")
  const [queVende, setQueVende] = useState(data?.que_vende ?? precarga?.que_vende ?? "")
  const presenciaRef = useRef<PresenciaAnalysis | null>(data?.presencia ?? null)
  const lastPresenciaKey = useRef(data?.presencia ? presenciaKey(data.nombre_negocio, data.ciudad, data.que_vende) : "")

  const [errors, setErrors] = useState<Record<string, string>>({})

  // AI-powered dynamic pain overrides. Se inicializa desde painPointsCache
  // (módulo) para que volver con "Atrás" no muestre un parpadeo genérico
  // mientras se re-personaliza.
  const initialPainCache = data?.industria
    ? painPointsCache.get(painPointsCacheKey(data.industria, data.industria_otra))
    : undefined
  const [aiOverrides, setAiOverrides] = useState<PainOverrideMap>(initialPainCache?.overrides ?? {})
  const [aiHints, setAiHints] = useState<string[]>(initialPainCache?.hints ?? [])
  const [aiLoading, setAiLoading] = useState(false)
  const [aiLoaded, setAiLoaded] = useState(Boolean(initialPainCache))
  const lastFetchedIndustria = useRef(initialPainCache ? (data?.industria ?? "") : "")

  const fetchAiPainPoints = useCallback(async (ind: string, indOtra?: string) => {
    if (!ind || ind === lastFetchedIndustria.current) return
    lastFetchedIndustria.current = ind

    const cacheKey = painPointsCacheKey(ind, indOtra)
    const cached = painPointsCache.get(cacheKey)
    if (cached) {
      setAiOverrides(cached.overrides)
      setAiHints(cached.hints)
      setAiLoaded(true)
      return
    }

    setAiLoading(true)
    setAiLoaded(false)
    try {
      const res = await fetch("/api/ai/pain-points", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ industria: ind, industria_otra: indOtra }),
      })
      if (res.ok) {
        const data = await res.json()
        const overrides: PainOverrideMap = data.overrides && Object.keys(data.overrides).length > 0
          ? data.overrides
          : INDUSTRY_PAIN_OVERRIDES[ind] ?? {}
        const hints: string[] = Array.isArray(data.hints) && data.hints.length > 0 ? data.hints : INDUSTRY_PAIN_HINTS[ind] ?? []
        setAiOverrides(overrides)
        setAiHints(hints)
        setAiLoaded(true)
        painPointsCache.set(cacheKey, { overrides, hints })
      } else {
        throw new Error("fetch failed")
      }
    } catch {
      // Sin cachear: no fue una personalización real, así que el próximo
      // intento (otra vuelta al paso, u otro cambio de industria) debe
      // reintentar la llamada en vez de repetir el genérico para siempre.
      setAiOverrides(INDUSTRY_PAIN_OVERRIDES[ind] ?? {})
      setAiHints(INDUSTRY_PAIN_HINTS[ind] ?? [])
      setAiLoaded(true)
    } finally {
      setAiLoading(false)
    }
  }, [])

  useEffect(() => {
    if (industria && industria !== "otra") {
      fetchAiPainPoints(industria)
    } else if (industria === "otra" && industriaOtra.trim().length > 2) {
      fetchAiPainPoints(industria, industriaOtra)
    } else {
      setAiOverrides({})
      setAiHints([])
      setAiLoaded(false)
      lastFetchedIndustria.current = ""
    }
  }, [industria, fetchAiPainPoints])

  // Re-fetch for "otra" once user types enough
  useEffect(() => {
    if (industria !== "otra" || industriaOtra.trim().length < 3) return
    const timer = setTimeout(() => {
      lastFetchedIndustria.current = "" // force re-fetch
      fetchAiPainPoints("otra", industriaOtra)
    }, 800)
    return () => clearTimeout(timer)
  }, [industriaOtra, industria, fetchAiPainPoints])

  // ✅ Limpia estados del sitio web al cambiar de industria
  useEffect(() => {
    setWebsiteAnalyzed(false)
    setWebsiteError("")
    websiteAnalysisRef.current = null
  }, [industria])

  const suggestedPainPoints = industria ? INDUSTRY_PAIN_SUGGESTIONS[industria] ?? [] : []
  const painOverrides = aiLoaded ? aiOverrides : (industria ? INDUSTRY_PAIN_OVERRIDES[industria] ?? {} : {})
  const painHints = aiLoaded ? aiHints : (industria ? INDUSTRY_PAIN_HINTS[industria] ?? [] : [])
  const industriaLabel = INDUSTRIES.find((i) => i.value === industria)?.label

  function togglePain(pain: PainPoint) {
    setDolores((prev) =>
      prev.includes(pain) ? prev.filter((p) => p !== pain) : [...prev, pain]
    )
  }

  function toggleTool(tool: CurrentTool) {
    setHerramientas((prev) =>
      prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool]
    )
  }

  function normalizeWebsiteUrl(value: string): string {
    const trimmed = value.trim()
    if (!trimmed) return ""
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  }

  function isValidUrl(value: string): boolean {
    try {
      const parsed = new URL(normalizeWebsiteUrl(value))
      return parsed.protocol === "http:" || parsed.protocol === "https:"
    } catch {
      return false
    }
  }

  function handleNombreBlur() {
    const trimmed = nombre.trim()
    if (trimmed && !nombreSessionCreated.current) {
      nombreSessionCreated.current = true
      onNombreCapturado?.(trimmed)
    }
  }

  function validate(): boolean {
    const e: Record<string, string> = {}
    if (!nombre.trim()) e.nombre = "Ingresa tu nombre"
    if (!industria) e.industria = "Selecciona tu industria"
    if (industria === "otra" && !industriaOtra.trim()) e.industriaOtra = "Especifica tu industria"
    if (!tamano) e.tamano = "Selecciona el tamaño de tu empresa"
    if (dolores.length === 0) e.dolores = "Selecciona al menos un problema"
    if (dolores.includes("otro") && !dolorOtro.trim()) e.dolorOtro = "Cuéntanos un poco más para afinar el diagnóstico"
    if (herramientas.length === 0) e.herramientas = "Selecciona al menos una herramienta"
    if (herramientas.includes("otro") && !herramientaOtra.trim()) e.herramientaOtra = "Cuéntanos un poco más para afinar el diagnóstico"
    // ✅ Validación opcional de URL si se proporcionó
    if (urlSitio.trim() && !isValidUrl(urlSitio)) {
      e.urlSitio = "Ingresa un dominio válido (ej: tunegocio.com)"
    }
    if (!nombreNegocio.trim()) e.nombreNegocio = "Escribe el nombre de tu negocio"
    if (!ciudad.trim()) e.ciudad = "¿En qué ciudad está tu negocio?"
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const analyzeWebsite = useCallback(async (url: string): Promise<void> => {
    const normalizedUrl = normalizeWebsiteUrl(url)
    if (!normalizedUrl || !isValidUrl(normalizedUrl)) return
    try {
      const res = await fetch("/api/website/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: normalizedUrl }),
      })
      const data = await res.json()
      if (data.error) {
        setWebsiteError("No pudimos acceder al sitio. Puedes continuar igual.")
      } else {
        setWebsiteAnalyzed(true)
      }
      websiteAnalysisRef.current = data
    } catch {
      setWebsiteError("Error al analizar el sitio.")
    }
  }, [])

  // Busca el negocio en Google como lo haría un cliente nuevo. Nunca bloquea:
  // si falla, el diagnóstico sigue sin la capa de presencia exterior.
  const analyzePresencia = useCallback(async (negocio: string, city: string, vende: string): Promise<void> => {
    try {
      const res = await fetch("/api/presencia/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre_negocio: negocio, ciudad: city, que_vende: vende || undefined }),
      })
      if (!res.ok) return
      const data = await res.json()
      if (data && typeof data === "object" && data.google) presenciaRef.current = data as PresenciaAnalysis
    } catch {
      // silencioso: es una capa opcional
    }
  }, [])

  async function handleSubmit() {
    if (!validate()) {
      scrollToFirstError()
      return
    }
    setSubmitting(true)

    const tasks: Promise<void>[] = []

    // Auto-analyze website if URL provided and not yet analyzed (or URL changed)
    const normalizedUrl = normalizeWebsiteUrl(urlSitio)
    if (normalizedUrl && isValidUrl(normalizedUrl) && normalizedUrl !== lastAnalyzedUrl.current) {
      lastAnalyzedUrl.current = normalizedUrl
      tasks.push(analyzeWebsite(normalizedUrl))
    }

    const negocio = nombreNegocio.trim()
    const city = ciudad.trim()
    const vende = queVende.trim()
    const key = presenciaKey(negocio, city, vende)
    if (PRESENCIA_GOOGLE && negocio && city && key !== lastPresenciaKey.current) {
      lastPresenciaKey.current = key
      presenciaRef.current = null
      tasks.push(analyzePresencia(negocio, city, vende))
    } else if (!negocio || !city) {
      presenciaRef.current = null
    }

    await Promise.all(tasks)

    onComplete({
      nombre: nombre.trim(),
      industria: industria === "otra" ? "otra" : industria,
      industria_otra: industria === "otra" ? industriaOtra : undefined,
      tamano_empresa: tamano as CompanySize,
      dolores_principales: dolores,
      dolor_otro: dolores.includes("otro") ? dolorOtro : undefined,
      herramientas_actuales: herramientas,
      herramienta_otra: herramientas.includes("otro") ? herramientaOtra : undefined,
      url_sitio: normalizedUrl || undefined,
      website_analysis: websiteAnalysisRef.current ?? undefined,
      nombre_negocio: negocio || undefined,
      ciudad: city || undefined,
      que_vende: vende || undefined,
      presencia: presenciaRef.current ?? undefined,
    })
  }

  return (
    <motion.div 
      className="flex flex-col gap-10"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <motion.div variants={itemVariants}>
        <StepNavTop onNext={handleSubmit} busy={submitting} />
      </motion.div>

      {/* Header */}
      <motion.div variants={itemVariants} className="text-center lg:text-left">
        <h1 className="font-sans text-3xl font-bold text-foreground tracking-tight">
          Cuéntanos sobre tu negocio
        </h1>
        <p className="mt-2 text-lg text-muted-foreground">
          Esta información nos ayuda a personalizar tu diagnóstico.
        </p>
      </motion.div>

      {/* Nombre — DEC-004: primer dato de contacto, al inicio del recorrido */}
      <motion.div variants={itemVariants} className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
            <User className="h-5 w-5" />
          </div>
          <h3 className="text-base font-semibold text-foreground">
            <label htmlFor="nombre">¿Cómo te llamas?</label>
          </h3>
        </div>
        <input
          id="nombre"
          type="text"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          onBlur={handleNombreBlur}
          placeholder="Ej: Juan Pérez"
          className="w-full rounded-xl border-2 border-border bg-white px-4 py-3.5 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
        />
        {errors.nombre && <p className="mt-2 text-sm text-destructive font-medium">{errors.nombre}</p>}
        {/* FORM-010: a la vista antes de escribir el nombre, que es cuando se crea la sesión */}
        <p className="mt-3 text-sm text-muted-foreground">
          {TEXTOS_PRIVACIDAD.antesDelEnlace} <AvisoPrivacidadLink>aviso de privacidad</AvisoPrivacidadLink>
        </p>
      </motion.div>

      {/* Tu negocio: nombre y ciudad son obligatorios. Alimentan la presencia
          exterior (Places, cuando NEXT_PUBLIC_PRESENCIA_GOOGLE) y la visita por
          fuera del agente (lib/visitas/agente.ts); al usuario no se le explica
          qué se hace con ellos, es trabajo de fondo. */}
      <motion.fieldset variants={itemVariants} className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Storefront className="h-5 w-5" />
          </div>
          <legend className="text-base font-semibold text-foreground">¿Cuál es tu negocio?</legend>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="nombre_negocio" className="mb-1.5 block text-sm font-medium text-foreground">Nombre del negocio</label>
            <input
              id="nombre_negocio"
              type="text"
              value={nombreNegocio}
              onChange={(e) => setNombreNegocio(e.target.value)}
              placeholder="Ej: Taller Hernández"
              maxLength={120}
              className="w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
            />
            {errors.nombreNegocio && <p className="mt-2 text-sm text-destructive font-medium">{errors.nombreNegocio}</p>}
          </div>
          <div>
            <label htmlFor="ciudad" className="mb-1.5 block text-sm font-medium text-foreground">Ciudad</label>
            <input
              id="ciudad"
              type="text"
              value={ciudad}
              onChange={(e) => setCiudad(e.target.value)}
              placeholder="Ej: Monterrey"
              maxLength={80}
              className="w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
            />
            {errors.ciudad && <p className="mt-2 text-sm text-destructive font-medium">{errors.ciudad}</p>}
          </div>
        </div>
      </motion.fieldset>

      {/* Industry */}
      <motion.fieldset variants={itemVariants} className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Buildings className="h-5 w-5" />
          </div>
          <legend id="industria-legend" className="text-base font-semibold text-foreground">
            ¿En qué industria opera tu negocio?
          </legend>
        </div>
        <div className="relative">
          <select
            value={industria}
            onChange={(e) => setIndustria(e.target.value)}
            aria-labelledby="industria-legend"
            className="w-full appearance-none rounded-xl border-2 border-border bg-white px-4 py-3.5 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
          >
            <option value="">Selecciona una opción</option>
            {INDUSTRIES.map((i) => (
              <option key={i.value} value={i.value}>{i.label}</option>
            ))}
          </select>
          <CaretDown className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        </div>
        {industria === "otra" && (
          <motion.input
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            type="text"
            value={industriaOtra}
            onChange={(e) => setIndustriaOtra(e.target.value)}
            placeholder="Especifica tu industria"
            aria-label="Especifica tu industria"
            className="mt-3 w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
          />
        )}
        {errors.industria && <p className="mt-2 text-sm text-destructive font-medium">{errors.industria}</p>}
        {errors.industriaOtra && <p className="mt-2 text-sm text-destructive font-medium">{errors.industriaOtra}</p>}
        {/* Precisión dentro de la categoría: lo que un cliente escribiría para
            buscar sin saber el nombre. Alimenta la presencia exterior y la
            visita del agente; aquí sólo se pide como detalle de la industria. */}
        {industria && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-4">
            <label htmlFor="que_vende" className="mb-1.5 block text-sm font-medium text-foreground">
              ¿Y en concreto qué ofreces? <span className="font-normal text-muted-foreground">(opcional)</span>
            </label>
            <input
              id="que_vende"
              type="text"
              value={queVende}
              onChange={(e) => setQueVende(e.target.value)}
              placeholder={placeholderQueVende(industria)}
              maxLength={120}
              className="w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
            />
          </motion.div>
        )}
      </motion.fieldset>

      {/* Company Size */}
      <motion.fieldset variants={itemVariants} className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <UsersThree className="h-5 w-5" />
          </div>
          <legend className="text-base font-semibold text-foreground">
            ¿Cuántas personas trabajan en tu empresa?
          </legend>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {COMPANY_SIZES.map((s) => (
            <motion.button
              key={s.value}
              type="button"
              aria-pressed={tamano === s.value}
              onClick={() => setTamano(s.value)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className={cn(
                "rounded-xl border-2 px-4 py-3 text-sm font-semibold transition-all duration-200",
                tamano === s.value
                  ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/25"
                  : "border-border bg-white text-foreground hover:border-primary/50 hover:shadow-md"
              )}
            >
              {s.label}
            </motion.button>
          ))}
        </div>
        {errors.tamano && <p className="mt-2 text-sm text-destructive font-medium">{errors.tamano}</p>}
      </motion.fieldset>

      {/* Pain Points */}
      <motion.fieldset variants={itemVariants} className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Warning className="h-5 w-5" />
          </div>
          <div>
            <legend className="text-base font-semibold text-foreground">
              ¿Cuáles son tus principales desafíos?
            </legend>
            <p className="text-sm text-muted-foreground">
              {industria
                ? aiLoading
                  ? "Analizando los desafíos más comunes de tu industria..."
                  : `Selecciona todos los que apliquen. Hemos adaptado los desafíos para ${industriaLabel}.`
                : "Selecciona todos los que apliquen."
              }
            </p>
            {aiLoading && (
              <div className="mt-3 flex items-center gap-2 text-sm text-primary">
                <SpinnerGap className="h-4 w-4 animate-spin" />
                <span>Personalizando con IA...</span>
              </div>
            )}
            {!aiLoading && aiLoaded && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-primary/70">
                <Sparkle className="h-3.5 w-3.5" />
                <span>Personalizado con IA para tu industria</span>
              </div>
            )}
            {!aiLoading && industria && painHints.length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap gap-2">
                  {suggestedPainPoints.map((pain) => {
                    const override = painOverrides[pain]
                    const label = override?.label ?? PAIN_POINTS.find((p) => p.value === pain)?.label
                    return (
                      <span key={pain} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                        {label ?? pain}
                      </span>
                    )
                  })}
                </div>
                <ul className="ml-4 list-disc text-sm text-muted-foreground">
                  {painHints.map((hint, index) => (
                    <li key={index}>{hint}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {PAIN_POINTS.map((p) => (
            <motion.button
              key={p.value}
              type="button"
              role="checkbox"
              aria-checked={dolores.includes(p.value)}
              onClick={() => togglePain(p.value)}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              data-selected={dolores.includes(p.value)}
              className={cn(
                "flex items-start gap-4 rounded-xl border-2 p-4 text-left transition-all duration-200",
                dolores.includes(p.value)
                  ? "border-primary bg-primary/5 shadow-md"
                  : "border-border bg-white hover:border-primary/40 hover:shadow-sm"
              )}
            >
              <div className={cn(
                "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-all duration-200",
                dolores.includes(p.value)
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-white"
              )}>
                {dolores.includes(p.value) && <Check className="h-4 w-4" />}
              </div>
              <div className="flex-1">
                {(() => {
                  const override = painOverrides[p.value]
                  const label = override?.label ?? p.label
                  const description = override?.description ?? p.description
                  return (
                    <>
                      <div className="text-sm font-semibold text-foreground">{label}</div>
                      <div className="mt-1 text-sm text-muted-foreground leading-relaxed">{description}</div>
                    </>
                  )
                })()}
              </div>
            </motion.button>
          ))}
        </div>
        {dolores.includes("otro") && (
          <motion.textarea
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            rows={2}
            value={dolorOtro}
            onChange={(e) => setDolorOtro(e.target.value)}
            placeholder="Cuéntanoslo con tus palabras"
            aria-label="Detalla tu desafío"
            className="mt-3 w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10 resize-none"
          />
        )}
        {errors.dolorOtro && <p className="mt-2 text-sm text-destructive font-medium">{errors.dolorOtro}</p>}
        {errors.dolores && <p className="mt-2 text-sm text-destructive font-medium">{errors.dolores}</p>}
      </motion.fieldset>

      {/* Website */}
      <motion.div variants={itemVariants} className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">
              <label htmlFor="urlSitio">¿Tienes sitio web? (opcional)</label>
            </h3>
            <p className="text-sm text-muted-foreground">
              Lo analizamos al continuar para personalizar tu diagnóstico
            </p>
          </div>
        </div>

        <input
          id="urlSitio"
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          value={urlSitio}
          onChange={(e) => {
            setUrlSitio(e.target.value)
            setWebsiteAnalyzed(false)
            setWebsiteError("")
          }}
          onBlur={() => {
            const normalizedUrl = normalizeWebsiteUrl(urlSitio)
            if (normalizedUrl) setUrlSitio(normalizedUrl)
          }}
          placeholder="tunegocio.com"
          className="w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
        />

        {websiteAnalyzed && !websiteError && (
          <div className="mt-3 flex items-center gap-2 text-sm text-emerald-700">
            <CheckCircle className="h-4 w-4" />
            <span>Sitio analizado</span>
          </div>
        )}

        {websiteError && (
          <p className="mt-2 text-sm text-muted-foreground">{websiteError}</p>
        )}
        {errors.urlSitio && <p className="mt-2 text-sm text-destructive font-medium">{errors.urlSitio}</p>}
      </motion.div>

      {/* Current Tools */}
      <motion.fieldset variants={itemVariants} className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Wrench className="h-5 w-5" />
          </div>
          <legend className="text-base font-semibold text-foreground">
            ¿Qué herramientas usas actualmente?
          </legend>
        </div>
        <div className="flex flex-wrap gap-2">
          {CURRENT_TOOLS.map((t) => (
            <motion.button
              key={t.value}
              type="button"
              aria-pressed={herramientas.includes(t.value)}
              onClick={() => toggleTool(t.value)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className={cn(
                "rounded-full border-2 px-5 py-2.5 text-sm font-semibold transition-all duration-200",
                herramientas.includes(t.value)
                  ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/25"
                  : "border-border bg-white text-foreground hover:border-primary/50 hover:shadow-md"
              )}
            >
              {t.label}
            </motion.button>
          ))}
        </div>
        {herramientas.includes("otro") && (
          <motion.input
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            type="text"
            value={herramientaOtra}
            onChange={(e) => setHerramientaOtra(e.target.value)}
            placeholder="Cuéntanoslo con tus palabras"
            aria-label="Detalla tu herramienta"
            className="mt-3 w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
          />
        )}
        {errors.herramientaOtra && <p className="mt-2 text-sm text-destructive font-medium">{errors.herramientaOtra}</p>}
        {errors.herramientas && <p className="mt-2 text-sm text-destructive font-medium">{errors.herramientas}</p>}
      </motion.fieldset>

      {/* Código de campaña (para quien no llegó por el QR) */}
      <motion.div variants={itemVariants}>
        <CuponField />
      </motion.div>

      {/* Submit */}
      <motion.div variants={itemVariants} className="flex justify-center lg:justify-start">
        <motion.button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          whileHover={{ scale: submitting ? 1 : 1.02 }}
          whileTap={{ scale: submitting ? 1 : 0.98 }}
          className="group flex items-center gap-2 rounded-xl bg-primary px-8 py-4 text-base font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:shadow-xl hover:shadow-primary/30 disabled:opacity-70"
        >
          {submitting ? (
            <>
              <SpinnerGap className="h-5 w-5 animate-spin" />
              Analizando...
            </>
          ) : (
            <>
              Continuar
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </>
          )}
        </motion.button>
      </motion.div>
    </motion.div>
  )
}