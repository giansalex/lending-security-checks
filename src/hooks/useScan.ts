import { useCallback, useRef, useState } from 'react'
import { scanMarket, type ScanProgress } from '../lib/scan'
import type { MarketReport } from '../lib/scoring/aggregate'

export interface ScanParams {
  chainId: number
  addressesProvider: `0x${string}`
  rpcOverride?: string
}

export interface ScanState {
  status: 'idle' | 'scanning' | 'done' | 'error'
  progress: ScanProgress | null
  report: MarketReport | null
  error: string | null
}

export function useScan() {
  const [state, setState] = useState<ScanState>({ status: 'idle', progress: null, report: null, error: null })
  const runId = useRef(0)

  const scan = useCallback(async (params: ScanParams) => {
    const id = ++runId.current
    setState({ status: 'scanning', progress: null, report: null, error: null })
    try {
      const report = await scanMarket(params.chainId, params.addressesProvider, params.rpcOverride, (progress) => {
        if (runId.current === id) setState((s) => ({ ...s, progress }))
      })
      if (runId.current === id) setState({ status: 'done', progress: null, report, error: null })
    } catch (e) {
      if (runId.current === id)
        setState({
          status: 'error',
          progress: null,
          report: null,
          error: e instanceof Error ? e.message.split('\n').slice(0, 3).join(' ') : String(e),
        })
    }
  }, [])

  return { ...state, scan }
}
