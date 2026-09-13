#!/usr/bin/env node
/**
 * Lint sencillo de copy (PLAN-MEJORAS #11): busca dos problemas concretos
 * dentro de literales de texto en lib/constants.ts (los catálogos que
 * arma el wizard: industrias, dolores, herramientas, presupuesto,
 * preguntas del giro) y en otros archivos que se le pasen como argumento.
 *
 * 1. Palabras que en español SIEMPRE llevan acento, sin importar el
 *    contexto (número, básico, atención...) — evita la ambigüedad de
 *    palabras como "esta"/"que"/"como", que a veces sí y a veces no
 *    llevan tilde según si son interrogativas; ese tipo de caso hay que
 *    revisarlo a mano, este script no lo intenta.
 * 2. Preguntas (terminan en "?") que no abren con "¿".
 *
 * Sólo revisa strings entre comillas que parecen frases (con espacio),
 * para no marcar los `value:` de cada catálogo (snake_case, sin espacios,
 * sin acentos a propósito porque son claves, no texto para el usuario).
 *
 * Uso: node scripts/check-copy.mjs [archivo...]
 * Sin argumentos, revisa lib/constants.ts. Sale con código 1 si encuentra algo.
 */

import { readFileSync } from "node:fs"

const ALWAYS_ACCENTED = [
  "numero", "codigo", "catalogo", "telefono", "basico", "basica", "basicos", "basicas",
  "economico", "economica", "practico", "practica", "tecnico", "tecnica", "dinamico", "dinamica",
  "publico", "publica", "dificil", "facil", "rapido", "rapida", "ultimo", "ultima",
  "proximo", "proxima", "dia", "dias", "debil", "atencion", "informacion", "educacion",
  "capacitacion", "produccion", "tecnologia", "logistica", "diagnostico", "analisis",
  "satisfaccion", "automatico", "automatica", "electronico", "electronica", "traves",
]

// Sugerencias de reemplazo (para el mensaje, no para autocorregir).
const SUGGEST = {
  numero: "número", codigo: "código", catalogo: "catálogo", telefono: "teléfono",
  basico: "básico", basica: "básica", basicos: "básicos", basicas: "básicas",
  economico: "económico", economica: "económica", practico: "práctico", practica: "práctica",
  tecnico: "técnico", tecnica: "técnica", dinamico: "dinámico", dinamica: "dinámica",
  publico: "público", publica: "pública", dificil: "difícil", facil: "fácil",
  rapido: "rápido", rapida: "rápida", ultimo: "último", ultima: "última",
  proximo: "próximo", proxima: "próxima", dia: "día", dias: "días", debil: "débil",
  atencion: "atención", informacion: "información", educacion: "educación",
  capacitacion: "capacitación", produccion: "producción", tecnologia: "tecnología",
  logistica: "logística", diagnostico: "diagnóstico", analisis: "análisis",
  satisfaccion: "satisfacción", automatico: "automático", automatica: "automática",
  electronico: "electrónico", electronica: "electrónica", traves: "través",
}

const WORD_RE = new RegExp(`\\b(${ALWAYS_ACCENTED.join("|")})\\b`, "gi")
const STRING_RE = /"([^"\\]|\\.)*"/g

const files = process.argv.slice(2)
const targets = files.length > 0 ? files : ["lib/constants.ts"]

let problems = 0

for (const file of targets) {
  let content
  try {
    content = readFileSync(file, "utf-8")
  } catch {
    console.error(`No se pudo leer ${file}`)
    process.exitCode = 1
    continue
  }

  const lines = content.split("\n")
  lines.forEach((line, i) => {
    const lineNo = i + 1
    const strings = line.match(STRING_RE) ?? []
    for (const raw of strings) {
      const text = raw.slice(1, -1)
      // Los `value:` de cada catálogo son snake_case en minúsculas, sin
      // espacios (p. ej. "crm_basico"); el copy real es una frase (tiene
      // espacio) o empieza con mayúscula aunque sea una sola palabra
      // (p. ej. "Tecnologia"). Cualquier otra cosa se salta.
      if (!text.includes(" ") && !/^[A-ZÁÉÍÓÚÑ]/.test(text)) continue

      // 1. Palabras que siempre llevan acento.
      let match
      WORD_RE.lastIndex = 0
      while ((match = WORD_RE.exec(text))) {
        const word = match[0].toLowerCase()
        const suggestion = SUGGEST[word]
        console.log(`${file}:${lineNo}  "${word}" → "${suggestion}"  en: ${text}`)
        problems++
      }

      // 2. Preguntas sin "¿" de apertura.
      if (text.trim().endsWith("?") && !text.trim().startsWith("¿")) {
        console.log(`${file}:${lineNo}  falta "¿" al inicio: ${text}`)
        problems++
      }
    }
  })
}

if (problems > 0) {
  console.log(`\n${problems} problema(s) de copy encontrados.`)
  process.exit(1)
} else {
  console.log("Sin problemas de copy detectados.")
}
