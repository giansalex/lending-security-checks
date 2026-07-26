import type { AssetSnapshot, MarketSnapshot } from '../aave/types'
import type { TokenRegistryEntry } from '../registry/schema'
import { check, type CheckResult, type Evidence } from './types'

export function liquidityChecks(
  snap: AssetSnapshot,
  _market: MarketSnapshot,
  registry?: TokenRegistryEntry,
): CheckResult[] {
  const results: CheckResult[] = []
  const data = snap.data

  // LIQ-01 — utilization
  if (!data || data.totalAToken === 0n) {
    results.push(check('LIQ-01', 'Utilization', 'liquidity', 2, data ? 'pass' : 'unknown',
      data ? 'No deposits — utilization not applicable' : 'Reserve data unavailable'))
  } else {
    const debt = data.totalStableDebt + data.totalVariableDebt
    const util = Number((debt * 10_000n) / data.totalAToken) / 100
    const ev: Evidence[] = [
      { label: 'Total debt', value: debt.toString() },
      { label: 'Total supplied', value: data.totalAToken.toString() },
      { label: 'Utilization', value: `${util.toFixed(1)}%` },
    ]
    const status = util <= 90 ? 'pass' : util <= 98 ? 'warn' : 'fail'
    results.push(check('LIQ-01', 'Utilization', 'liquidity', 2, status,
      status === 'pass'
        ? `Utilization ${util.toFixed(1)}%`
        : `Utilization ${util.toFixed(1)}% — withdrawals/liquidations may be constrained`, ev))
  }

  // LIQ-02 — supply cap headroom
  {
    const cap = snap.config?.supplyCap
    if (!cap || cap === 0n || !data || snap.decimals === undefined) {
      results.push(check('LIQ-02', 'Supply cap headroom', 'liquidity', 1, 'skipped', 'No supply cap set'))
    } else {
      const capUnits = cap * 10n ** BigInt(snap.decimals)
      const fill = capUnits === 0n ? 0 : Number((data.totalAToken * 10_000n) / capUnits) / 100
      const status = fill < 90 ? 'pass' : 'warn'
      results.push(check('LIQ-02', 'Supply cap headroom', 'liquidity', 1, status,
        `Supply cap ${fill.toFixed(1)}% utilized${fill >= 90 ? ' — cap is binding (deposits nearly blocked)' : ''}`,
        [{ label: 'Cap fill', value: `${fill.toFixed(1)}%` }]))
    }
  }

  // LIQ-03 — collateral notional plausibility
  {
    const price = snap.oracle.price
    if (!data || price === undefined || snap.decimals === undefined) {
      results.push(check('LIQ-03', 'Collateral notional size', 'liquidity', 2, 'unknown', 'Price or supply data unavailable'))
    } else {
      const notionalUsd = Number((data.totalAToken * price) / 10n ** BigInt(snap.decimals)) / 1e8
      const ev: Evidence[] = [{ label: 'Deposited notional', value: `$${(notionalUsd / 1e6).toFixed(1)}M` }]
      const exotic = !registry || registry.riskTier === 'exotic'
      if (!exotic) {
        results.push(check('LIQ-03', 'Collateral notional size', 'liquidity', 2, 'pass',
          `$${(notionalUsd / 1e6).toFixed(1)}M deposited (${registry?.riskTier} asset)`, ev))
      } else if (notionalUsd > 250e6) {
        results.push(check('LIQ-03', 'Collateral notional size', 'liquidity', 2, 'fail',
          `$${(notionalUsd / 1e6).toFixed(0)}M of an exotic asset deposited — liquidations of this size are infeasible on-chain`, ev))
      } else if (notionalUsd > 50e6) {
        results.push(check('LIQ-03', 'Collateral notional size', 'liquidity', 2, 'warn',
          `$${(notionalUsd / 1e6).toFixed(0)}M of an exotic asset deposited — large relative to likely exit liquidity`, ev))
      } else {
        results.push(check('LIQ-03', 'Collateral notional size', 'liquidity', 2, 'pass',
          `$${(notionalUsd / 1e6).toFixed(1)}M deposited — modest notional`, ev))
      }
    }
  }

  return results
}
