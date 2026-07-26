import { useState } from 'react'
import type { CheckResult } from '../lib/checks/types'
import type { Chain } from 'viem'
import { explorerAddressUrl } from '../lib/chains'
import { StatusPill } from './ScoreBadge'

export function CheckRow({ result, chain }: { result: CheckResult; chain?: Chain }) {
  const [open, setOpen] = useState(false)
  const hasEvidence = result.evidence.length > 0
  return (
    <div className="border-b border-slate-800/50 py-2 last:border-0">
      <button
        className={`flex w-full items-start gap-2 text-left ${hasEvidence ? 'cursor-pointer' : 'cursor-default'}`}
        onClick={() => hasEvidence && setOpen(!open)}
      >
        <StatusPill status={result.status} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-xs text-slate-500">{result.id}</span>
            <span className="text-sm font-medium text-slate-200">{result.title}</span>
            {result.critical && (
              <span className="rounded bg-red-500/15 px-1 text-xs font-semibold text-red-400">CRITICAL</span>
            )}
          </div>
          <p className="text-xs text-slate-400">{result.summary}</p>
        </div>
        {hasEvidence && <span className="mt-1 text-xs text-slate-500">{open ? '▾' : '▸'}</span>}
      </button>
      {open && hasEvidence && (
        <dl className="mt-2 ml-[4.5rem] space-y-1 rounded-md bg-slate-950/60 p-2">
          {result.evidence.map((e, i) => (
            <div key={i} className="flex gap-2 text-xs">
              <dt className="w-44 shrink-0 text-slate-500">{e.label}</dt>
              <dd className="break-all font-mono text-slate-300">
                {e.address ? (
                  <a
                    className="text-sky-400 hover:underline"
                    href={explorerAddressUrl(chain, e.address)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(ev) => ev.stopPropagation()}
                  >
                    {e.value}
                  </a>
                ) : (
                  e.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
