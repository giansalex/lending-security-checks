import { makeClient } from './chains'
import { fetchAssetSnapshot, fetchMarketSnapshot } from './aave/fetch'
import { runAssetChecks, runMarketChecks } from './checks/runner'
import { buildMarketReport, type MarketReport } from './scoring/aggregate'

export interface ScanProgress {
  phase: 'market' | 'assets' | 'checks' | 'done'
  done: number
  total: number
}

export async function scanMarket(
  chainId: number,
  addressesProvider: `0x${string}`,
  rpcOverride?: string,
  onProgress?: (p: ScanProgress) => void,
): Promise<MarketReport> {
  const client = makeClient(chainId, rpcOverride)
  const rpcUrl = rpcOverride || client.transport.url || ''

  onProgress?.({ phase: 'market', done: 0, total: 1 })
  const market = await fetchMarketSnapshot(client, chainId, addressesProvider, rpcUrl)

  onProgress?.({ phase: 'assets', done: 0, total: market.reserves.length })
  let done = 0
  const snapshots = await Promise.all(
    market.reserves.map(async (asset) => {
      const snap = await fetchAssetSnapshot(client, market, asset)
      done += 1
      onProgress?.({ phase: 'assets', done, total: market.reserves.length })
      return snap
    }),
  )

  onProgress?.({ phase: 'checks', done: 0, total: snapshots.length })
  const marketChecks = runMarketChecks(market)
  const assetChecks = snapshots.map((snap) => runAssetChecks(snap, market))

  const report = buildMarketReport(market, snapshots, assetChecks, marketChecks)
  onProgress?.({ phase: 'done', done: snapshots.length, total: snapshots.length })
  return report
}
