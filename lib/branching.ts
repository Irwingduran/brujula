import type { PainPoint, BranchConfig } from "./types"
import { BRANCH_CONFIGS, optionDisplayLabel } from "./constants"

const BRANCH_FIELD_LABELS: Record<string, string> = {}
for (const bc of BRANCH_CONFIGS) {
  for (const f of bc.fields) {
    BRANCH_FIELD_LABELS[f.id] = f.label
  }
}

export function getBranchFieldLabel(fieldId: string): string {
  return BRANCH_FIELD_LABELS[fieldId] ?? fieldId
}

export function getBranchOptionLabel(fieldId: string, value: string): string {
  for (const bc of BRANCH_CONFIGS) {
    for (const f of bc.fields) {
      if (f.id === fieldId && f.options) {
        const opt = f.options.find((o) => o.value === value)
        return opt ? optionDisplayLabel(opt) : value
      }
    }
  }
  return value
}

/**
 * Cupo máximo del presupuesto de campos que pueden ocupar las ramas de
 * industria. Servicios profesionales tiene cuatro ramas de dos campos: sin
 * este tope se comían los ocho campos disponibles y los dolores que el
 * usuario acababa de declarar no generaban ni una pregunta. Reservar es más
 * predecible que depender del orden en que se recorren las ramas.
 */
const MAX_INDUSTRY_FIELDS = 4

/**
 * Given the user's selected pain points and industry from Step 1,
 * return the relevant branching question configurations for Step 2.
 * Industry branches go first but capped (ver MAX_INDUSTRY_FIELDS), luego las
 * de los dolores declarados, y al final la industria vuelve a rellenar lo que
 * los dolores no hayan usado, para no desperdiciar el presupuesto.
 * Limits by visible fields, not branches, so the form honors the global
 * question budget even when a branch gains new fields.
 */
export function getBranchesForPains(
  pains: PainPoint[],
  industry?: string,
  maxFields: number = 8,
): BranchConfig[] {
  const branches: BranchConfig[] = []
  const usados = new Set<BranchConfig>()
  let remainingFields = maxFields

  function addConfig(config: BranchConfig, limite: number): boolean {
    const disponible = Math.min(remainingFields, limite)
    if (disponible <= 0) return false
    const fields = config.fields.slice(0, disponible)
    if (!fields.length) return false
    branches.push({ ...config, fields })
    usados.add(config)
    remainingFields -= fields.length
    return remainingFields > 0
  }

  const ramasDeIndustria = industry
    ? BRANCH_CONFIGS.filter((c) => !c.pain && c.industries?.includes(industry))
    : []

  // 1. Industria, pero sólo hasta su cupo: el resto queda para los dolores.
  let cupoIndustria = MAX_INDUSTRY_FIELDS
  for (const config of ramasDeIndustria) {
    if (cupoIndustria <= 0) break
    const antes = remainingFields
    const hayEspacio = addConfig(config, cupoIndustria)
    cupoIndustria -= antes - remainingFields
    if (!hayEspacio) return branches
  }

  // 2. Dolores declarados por el usuario.
  for (const pain of pains) {
    const config = BRANCH_CONFIGS.find(
      (branch) => branch.pain === pain && !branch.industries,
    )
    if (config && !addConfig(config, remainingFields)) return branches
  }

  // 3. Si los dolores no agotaron el presupuesto, la industria lo aprovecha.
  for (const config of ramasDeIndustria) {
    if (remainingFields <= 0) break
    if (usados.has(config)) continue
    addConfig(config, remainingFields)
  }

  return branches
}
