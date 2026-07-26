import { useMemo, useState } from 'react'
import type { AssetReport, MarketReport } from '../lib/scoring/aggregate'
import { formatUsd, shortAddress } from '../utils/format'
import { CategoryBars } from './CategoryBars'
import { ScoreBadge } from './ScoreBadge'

type SortKey = 'score' | 'symbol' | 'price'

export function ReserveTable({
  report,
  onSelect,
}: {
  report: MarketReport
  onSelect: (asset: AssetReport) => void
}) {
  const [sortKey, setSortKey] = useState<SortKey>('score')
  const [asc, setAsc] = useState(true)

  const rows = useMemo(() => {
    const sorted = [...report.assets]
    sorted.sort((a, b) => {
      const cmp =
        sortKey === 'score'
          ? a.overall - b.overall
          : sortKey === 'symbol'
            ? a.symbol.localeCompare(b.symbol)
            : (a.priceUsd ?? 0) - (b.priceUsd ?? 0)
      return asc ? cmp : -cmp
    })
    return sorted
  }, [report, sortKey, asc])

  const header = (key: SortKey, label: string) => (
    <th
      className="cursor-pointer select-none px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-400 hover:text-slate-200"
      onClick={() => {
        if (sortKey === key) setAsc(!asc)
        else {
          setSortKey(key)
          setAsc(true)
        }
      }}
    >
      {label} {sortKey === key ? (asc ? '↑' : '↓') : ''}
    </th>
  )

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
      <table className="w-full text-sm">
        <thead className="border-b border-slate-800">
          <tr>
            {header('symbol', 'Asset')}
            {header('price', 'Price')}
            {header('score', 'Score')}
            <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
              Critical flags
            </th>
            <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
              Categories
            </th>
            <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">LTV / LT</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => {
            const cfg = a.categories.find((c) => c.category === 'config')
            const cfgCheck = cfg?.checks.find((c) => c.id === 'CFG-02')
            const ltvLabel =
              cfgCheck?.evidence.find((e) => e.label === 'LTV')?.value ?? '—'
            const ltLabel = cfgCheck?.evidence.find((e) => e.label === 'Liquidation threshold')?.value ?? '—'
            return (
              <tr
                key={a.asset}
                className="cursor-pointer border-b border-slate-800/60 last:border-0 hover:bg-slate-800/40"
                onClick={() => onSelect(a)}
              >
                <td className="px-3 py-2">
                  <div className="font-semibold text-slate-100">{a.symbol}</div>
                  <div className="font-mono text-xs text-slate-500">{shortAddress(a.asset)}</div>
                </td>
                <td className="px-3 py-2 tabular-nums text-slate-300">{formatUsd(a.priceUsd)}</td>
                <td className="px-3 py-2">
                  <ScoreBadge score={a.overall} grade={a.grade} />
                  {a.overall !== a.rawScore && (
                    <span className="ml-1.5 text-xs text-slate-500" title="Raw weighted score before critical-flag cap">
                      raw {a.rawScore}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {a.criticalFlags.length === 0 ? (
                    <span className="text-slate-600">—</span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {a.criticalFlags.map((f) => (
                        <span
                          key={f.checkId}
                          title={f.message}
                          className="rounded bg-red-500/15 px-1.5 py-0.5 text-xs font-semibold text-red-400"
                        >
                          {f.checkId}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2">
                  <CategoryBars categories={a.categories} />
                </td>
                <td className="px-3 py-2 tabular-nums text-slate-400">
                  {ltvLabel} / {ltLabel}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
