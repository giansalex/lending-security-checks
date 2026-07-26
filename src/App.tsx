import { useState } from 'react'
import { AssetDetail } from './components/AssetDetail'
import { ExportButton } from './components/ExportButton'
import { MarketSelector } from './components/MarketSelector'
import { ReserveTable } from './components/ReserveTable'
import { ScanProgress } from './components/ScanProgress'
import { StatusPill } from './components/ScoreBadge'
import { useScan } from './hooks/useScan'
import { CHAIN_PRESETS } from './lib/chains'
import type { AssetReport } from './lib/scoring/aggregate'
import { shortAddress } from './utils/format'

export default function App() {
  const { status, progress, report, error, scan } = useScan()
  const [selected, setSelected] = useState<AssetReport | null>(null)
  const chain = report ? CHAIN_PRESETS[report.chainId]?.chain : undefined

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-100">Aave v3 Collateral Security Score</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-400">
          Scans any Aave v3 market (official or fork) over public RPC and scores each reserve&apos;s safety as
          collateral: oracle wiring, bridge/mint provenance, supply caps, token upgradeability, governance, and
          liquidity. Motivated by the 2026 bridge-token collateral exploits.
        </p>
      </header>

      <MarketSelector onScan={(p) => { setSelected(null); scan(p) }} scanning={status === 'scanning'} />

      <main className="mt-5">
        {status === 'scanning' && <ScanProgress progress={progress} />}

        {status === 'error' && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            Scan failed: {error}
          </div>
        )}

        {status === 'done' && report && (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-400">
                <span className="font-semibold text-slate-300">{report.marketId ?? 'Unnamed market'}</span>{' '}
                · {report.assets.length} reserves · pool{' '}
                <span className="font-mono">{shortAddress(report.pool)}</span> · oracle{' '}
                <span className="font-mono">{shortAddress(report.oracle)}</span> · scanned {report.scannedAt}
              </div>
              <ExportButton report={report} />
            </div>

            <div className="mb-4 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Market governance
              </h2>
              <div className="flex flex-col gap-1.5">
                {report.marketChecks.map((c) => (
                  <div key={c.id} className="flex items-center gap-2 text-xs text-slate-300">
                    <StatusPill status={c.status} />
                    <span className="font-mono text-slate-500">{c.id}</span>
                    <span>{c.summary}</span>
                  </div>
                ))}
              </div>
            </div>

            <ReserveTable report={report} onSelect={setSelected} />
            <p className="mt-3 text-xs text-slate-600">
              Scores are heuristic, on-chain-verifiable-first assessments — not financial advice or a substitute for an
              audit. Critical flags cap the overall score regardless of the weighted average. Unknown assets are scored
              conservatively.
            </p>
          </>
        )}

        {status === 'idle' && (
          <div className="rounded-xl border border-dashed border-slate-800 p-10 text-center text-sm text-slate-500">
            Select a market and hit <span className="font-semibold text-slate-300">Scan market</span>. Nothing leaves
            your browser except read-only RPC calls.
          </div>
        )}
      </main>

      {selected && <AssetDetail asset={selected} chain={chain} onClose={() => setSelected(null)} />}
    </div>
  )
}
