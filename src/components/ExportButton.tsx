import type { MarketReport } from '../lib/scoring/aggregate'
import { downloadReport } from '../lib/export/report'

export function ExportButton({ report }: { report: MarketReport }) {
  return (
    <button
      className="h-8 rounded-md border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700"
      onClick={() => downloadReport(report)}
    >
      Export JSON report
    </button>
  )
}
