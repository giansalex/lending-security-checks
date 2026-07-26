export type CheckStatus = 'pass' | 'warn' | 'fail' | 'unknown' | 'skipped'
export type CategoryId = 'provenance' | 'oracle' | 'token' | 'config' | 'liquidity' | 'governance'

export interface Evidence {
  label: string
  value: string
  address?: `0x${string}`
  raw?: string
}

export interface CheckResult {
  id: string
  title: string
  category: CategoryId
  status: CheckStatus
  weight: number
  /** true only when this failing check should raise a critical flag */
  critical: boolean
  summary: string
  evidence: Evidence[]
}

/** Convenience builder */
export function check(
  id: string,
  title: string,
  category: CategoryId,
  weight: number,
  status: CheckStatus,
  summary: string,
  evidence: Evidence[] = [],
  criticalCapable = false,
): CheckResult {
  return {
    id,
    title,
    category,
    weight,
    status,
    summary,
    evidence,
    critical: criticalCapable && status === 'fail',
  }
}
