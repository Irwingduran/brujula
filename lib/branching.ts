import type { PainPoint, BranchConfig } from "./types"
import { BRANCH_CONFIGS } from "./constants"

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
        return opt?.label ?? value
      }
    }
  }
  return value
}

/**
 * Given the user's selected pain points and industry from Step 1,
 * return the relevant branching question configurations for Step 2.
 * Includes industry-specific branches first, then pain-based branches.
 * Limits by visible fields, not branches, so the form honors the global
 * question budget even when a branch gains new fields.
 */
export function getBranchesForPains(
  pains: PainPoint[],
  industry?: string,
  maxFields: number = 8,
): BranchConfig[] {
  const branches: BranchConfig[] = []
  let remainingFields = maxFields

  function addConfig(config: BranchConfig): boolean {
    if (remainingFields <= 0) return false
    const fields = config.fields.slice(0, remainingFields)
    if (!fields.length) return false
    branches.push({ ...config, fields })
    remainingFields -= fields.length
    return remainingFields > 0
  }

  // 1. Industry-specific branches (no pain filter, matches industry)
  if (industry) {
    for (const config of BRANCH_CONFIGS) {
      if (!config.pain && config.industries?.includes(industry) && !addConfig(config)) {
        return branches
      }
    }
  }

  // 2. Pain-based branches (skip industry-specific ones)
  for (const pain of pains) {
    const config = BRANCH_CONFIGS.find(
      (branch) => branch.pain === pain && !branch.industries,
    )
    if (config && !addConfig(config)) break
  }

  return branches
}
