import type { Grade } from '../lib/scoring/grades'

const GRADE_COLORS: Record<Grade, string> = {
  A: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  B: 'bg-lime-500/15 text-lime-400 border-lime-500/30',
  C: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  D: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  F: 'bg-red-500/15 text-red-400 border-red-500/30',
}

export function ScoreBadge({ score, grade, large }: { score: number; grade: Grade; large?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-semibold tabular-nums ${GRADE_COLORS[grade]} ${
        large ? 'px-3 py-1.5 text-xl' : 'px-2 py-0.5 text-sm'
      }`}
    >
      {score}
      <span className={large ? 'text-sm opacity-80' : 'text-xs opacity-80'}>{grade}</span>
    </span>
  )
}

export const STATUS_STYLES: Record<string, string> = {
  pass: 'bg-emerald-500/15 text-emerald-400',
  warn: 'bg-amber-500/15 text-amber-400',
  fail: 'bg-red-500/15 text-red-400',
  unknown: 'bg-slate-500/20 text-slate-400',
  skipped: 'bg-slate-700/30 text-slate-500',
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-block w-16 shrink-0 rounded px-1.5 py-0.5 text-center text-xs font-medium uppercase ${STATUS_STYLES[status] ?? ''}`}>
      {status}
    </span>
  )
}
