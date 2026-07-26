import type { CategoryScore } from '../lib/scoring/aggregate'

function barColor(score: number | null): string {
  if (score === null) return 'bg-slate-700'
  if (score >= 80) return 'bg-emerald-500'
  if (score >= 60) return 'bg-lime-500'
  if (score >= 40) return 'bg-amber-500'
  return 'bg-red-500'
}

export function CategoryBars({ categories }: { categories: CategoryScore[] }) {
  return (
    <div className="flex items-end gap-1" title={categories.map((c) => `${c.label}: ${c.score ?? 'n/a'}`).join('\n')}>
      {categories.map((c) => (
        <div key={c.category} className="flex h-5 w-2 items-end rounded-sm bg-slate-800">
          <div
            className={`w-full rounded-sm ${barColor(c.score)}`}
            style={{ height: `${Math.max(c.score ?? 0, 8)}%` }}
          />
        </div>
      ))}
    </div>
  )
}
