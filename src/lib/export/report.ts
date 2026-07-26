import type { MarketReport } from '../scoring/aggregate'

export function reportToJson(report: MarketReport): string {
  return JSON.stringify(report, (_key, value) => (typeof value === 'bigint' ? value.toString() : value), 2)
}

export function downloadReport(report: MarketReport): void {
  const blob = new Blob([reportToJson(report)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `aave-security-report-${report.chainId}-${report.scannedAt.slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}
