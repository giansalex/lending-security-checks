import { useMemo, useState } from 'react'
import { isAddress } from 'viem'
import { CHAIN_PRESETS } from '../lib/chains'
import { marketsForChain } from '../lib/aave/markets'
import type { ScanParams } from '../hooks/useScan'

const CUSTOM = 'custom'

export function MarketSelector({ onScan, scanning }: { onScan: (p: ScanParams) => void; scanning: boolean }) {
  const [chainSel, setChainSel] = useState('1')
  const [customChainId, setCustomChainId] = useState('')
  const [marketSel, setMarketSel] = useState('0x2f39d218133AFaB8F2B819B1066c7E434Ad94E9e')
  const [customAddress, setCustomAddress] = useState('')
  const [rpcOverride, setRpcOverride] = useState('')

  const chainId = chainSel === CUSTOM ? Number(customChainId) : Number(chainSel)
  const presets = useMemo(() => marketsForChain(chainId), [chainId])
  const address = marketSel === CUSTOM ? customAddress : marketSel
  const rpcRequired = chainSel === CUSTOM
  const valid =
    Number.isInteger(chainId) && chainId > 0 && isAddress(address) && (!rpcRequired || rpcOverride.startsWith('http'))

  const selectChain = (v: string) => {
    setChainSel(v)
    const markets = v === CUSTOM ? [] : marketsForChain(Number(v))
    setMarketSel(markets[0]?.addressesProvider ?? CUSTOM)
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-slate-400">
          Chain
          <select
            className="h-9 rounded-md border border-slate-700 bg-slate-800 px-2 text-sm text-slate-200"
            value={chainSel}
            onChange={(e) => selectChain(e.target.value)}
          >
            {Object.entries(CHAIN_PRESETS).map(([id, p]) => (
              <option key={id} value={id}>
                {p.chain.name}
              </option>
            ))}
            <option value={CUSTOM}>Custom…</option>
          </select>
        </label>

        {chainSel === CUSTOM && (
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            Chain ID
            <input
              className="h-9 w-28 rounded-md border border-slate-700 bg-slate-800 px-2 text-sm"
              placeholder="e.g. 43114"
              value={customChainId}
              onChange={(e) => setCustomChainId(e.target.value)}
            />
          </label>
        )}

        <label className="flex flex-col gap-1 text-xs text-slate-400">
          Market
          <select
            className="h-9 max-w-64 rounded-md border border-slate-700 bg-slate-800 px-2 text-sm text-slate-200"
            value={marketSel}
            onChange={(e) => setMarketSel(e.target.value)}
          >
            {presets.map((m) => (
              <option key={m.addressesProvider} value={m.addressesProvider}>
                {m.name}
              </option>
            ))}
            <option value={CUSTOM}>Custom address…</option>
          </select>
        </label>

        {marketSel === CUSTOM && (
          <label className="flex flex-col gap-1 text-xs text-slate-400">
            PoolAddressesProvider
            <input
              className={`h-9 w-96 rounded-md border bg-slate-800 px-2 font-mono text-sm ${
                customAddress && !isAddress(customAddress) ? 'border-red-500' : 'border-slate-700'
              }`}
              placeholder="0x… (works for any Aave v3 fork)"
              value={customAddress}
              onChange={(e) => setCustomAddress(e.target.value.trim())}
            />
          </label>
        )}

        <label className="flex flex-col gap-1 text-xs text-slate-400">
          RPC override {rpcRequired ? '(required)' : '(optional)'}
          <input
            className="h-9 w-72 rounded-md border border-slate-700 bg-slate-800 px-2 font-mono text-sm"
            placeholder="https://…"
            value={rpcOverride}
            onChange={(e) => setRpcOverride(e.target.value.trim())}
          />
        </label>

        <button
          className="h-9 rounded-md bg-sky-600 px-4 text-sm font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
          disabled={!valid || scanning}
          onClick={() =>
            onScan({ chainId, addressesProvider: address as `0x${string}`, rpcOverride: rpcOverride || undefined })
          }
        >
          {scanning ? 'Scanning…' : 'Scan market'}
        </button>
      </div>
    </div>
  )
}
