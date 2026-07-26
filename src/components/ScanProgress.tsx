import type { ScanProgress as Progress } from '../lib/scan'

const PHASE_LABELS: Record<Progress['phase'], string> = {
  market: 'Resolving market contracts…',
  assets: 'Reading reserves over RPC…',
  checks: 'Running security checks…',
  done: 'Done',
}

export function ScanProgress({ progress }: { progress: Progress | null }) {
  const pct = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-center">
      <p className="mb-3 text-sm text-slate-300">
        {progress ? PHASE_LABELS[progress.phase] : 'Connecting…'}
        {progress?.phase === 'assets' && ` (${progress.done}/${progress.total})`}
      </p>
      <div className="mx-auto h-1.5 w-80 overflow-hidden rounded-full bg-slate-800">
        <div className="h-full bg-sky-500 transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
