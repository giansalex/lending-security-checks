import type { CategoryId, CheckStatus } from '../checks/types'

export const CATEGORY_WEIGHTS: Record<CategoryId, number> = {
  oracle: 25,
  provenance: 20,
  config: 20,
  token: 15,
  governance: 10,
  liquidity: 10,
}

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  oracle: 'Oracle',
  provenance: 'Supply / bridge provenance',
  config: 'Reserve configuration',
  token: 'Token contract',
  governance: 'Governance / opsec',
  liquidity: 'Liquidity',
}

export const STATUS_POINTS: Record<Exclude<CheckStatus, 'skipped'>, number> = {
  pass: 1,
  warn: 0.5,
  unknown: 0.25,
  fail: 0,
}

/** Score caps applied by number of critical flags. */
export const CRITICAL_CAPS = { one: 25, multiple: 10 }
