import type { CheckResult } from '../checks/types'

export interface CriticalFlag {
  checkId: string
  message: string
}

export function extractCriticalFlags(checks: CheckResult[]): CriticalFlag[] {
  return checks
    .filter((c) => c.critical && c.status === 'fail')
    .map((c) => ({ checkId: c.id, message: c.summary }))
}
