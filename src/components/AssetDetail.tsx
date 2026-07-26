import type { Chain } from 'viem'
import type { AssetReport } from '../lib/scoring/aggregate'
import { formatUsd, shortAddress } from '../utils/format'
import { CheckRow } from './CheckRow'
import { ScoreBadge } from './ScoreBadge'
import { explorerAddressUrl } from '../lib/chains'

export function AssetDetail({
  asset,
  chain,
  onClose,
}: {
  asset: AssetReport
  chain?: Chain
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/50" onClick={onClose}>
      <aside
        className="h-full w-full max-w-2xl overflow-y-auto border-l border-slate-800 bg-slate-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-100">
              {asset.symbol} <span className="text-sm font-normal text-slate-400">{asset.name}</span>
            </h2>
            <div className="mt-1 space-x-3 font-mono text-xs text-slate-500">
              <a
                className="text-sky-400 hover:underline"
                href={explorerAddressUrl(chain, asset.asset)}
                target="_blank"
                rel="noreferrer"
              >
                {shortAddress(asset.asset)}
              </a>
              {asset.aToken && <span>aToken {shortAddress(asset.aToken)}</span>}
              <span>{formatUsd(asset.priceUsd)}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ScoreBadge score={asset.overall} grade={asset.grade} large />
            <button className="text-2xl text-slate-500 hover:text-slate-200" onClick={onClose}>
              ×
            </button>
          </div>
        </div>

        {asset.overall !== asset.rawScore && (
          <p className="mb-3 rounded-md border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-300">
            Weighted score {asset.rawScore} capped to {asset.overall} by{' '}
            {asset.criticalFlags.map((f) => f.checkId).join(', ')}.
          </p>
        )}

        {asset.criticalFlags.length > 0 && (
          <ul className="mb-4 space-y-1">
            {asset.criticalFlags.map((f) => (
              <li key={f.checkId} className="text-xs text-red-400">
                <span className="font-mono font-semibold">{f.checkId}</span> — {f.message}
              </li>
            ))}
          </ul>
        )}

        {asset.fetchErrors.length > 0 && (
          <p className="mb-3 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-300">
            Partial data: {asset.fetchErrors.join('; ')}
          </p>
        )}

        {asset.categories.map((cat) => (
          <section key={cat.category} className="mb-4">
            <div className="mb-1 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-300">
                {cat.label} <span className="text-xs font-normal text-slate-500">({cat.weight}% of score)</span>
              </h3>
              <span className="text-sm font-semibold tabular-nums text-slate-300">
                {cat.score === null ? 'n/a' : `${cat.score}/100`}
              </span>
            </div>
            <div className="mb-2 h-1 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full ${cat.score === null ? '' : cat.score >= 80 ? 'bg-emerald-500' : cat.score >= 60 ? 'bg-lime-500' : cat.score >= 40 ? 'bg-amber-500' : 'bg-red-500'}`}
                style={{ width: `${cat.score ?? 0}%` }}
              />
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3">
              {cat.checks.map((c) => (
                <CheckRow key={c.id} result={c} chain={chain} />
              ))}
            </div>
          </section>
        ))}
      </aside>
    </div>
  )
}
