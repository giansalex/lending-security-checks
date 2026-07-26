import type { AssetSnapshot, MarketSnapshot } from '../aave/types'
import { lookupToken } from '../registry/schema'
import { governanceChecks } from './governance'
import { liquidityChecks } from './liquidity'
import { oracleChecks } from './oracle'
import { provenanceChecks } from './provenance'
import { reserveConfigChecks } from './reserveConfig'
import { tokenChecks } from './token'
import type { CheckResult } from './types'

/** All per-asset checks. Market-level governance checks are run once and merged by the caller. */
export function runAssetChecks(snap: AssetSnapshot, market: MarketSnapshot): CheckResult[] {
  const registry = lookupToken(market.chainId, snap.asset)
  return [
    ...oracleChecks(snap, market, registry),
    ...provenanceChecks(snap, market, registry),
    ...tokenChecks(snap, market, registry),
    ...reserveConfigChecks(snap, market, registry),
    ...liquidityChecks(snap, market, registry),
  ]
}

export function runMarketChecks(market: MarketSnapshot): CheckResult[] {
  return governanceChecks(market)
}
