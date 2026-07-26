export function shortAddress(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`
}

export function formatUsd(v: number | null): string {
  if (v === null) return '—'
  if (v >= 1000) return `$${v.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
  if (v >= 0.1) return `$${v.toFixed(2)}`
  return `$${v.toPrecision(3)}`
}
