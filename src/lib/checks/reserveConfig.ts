import type { AssetSnapshot, MarketSnapshot } from '../aave/types'
import type { TokenRegistryEntry } from '../registry/schema'
import { check, type CheckResult, type Evidence } from './types'

const bps = (v: bigint) => `${(Number(v) / 100).toFixed(2)}%`

export function reserveConfigChecks(
  snap: AssetSnapshot,
  _market: MarketSnapshot,
  registry?: TokenRegistryEntry,
): CheckResult[] {
  const results: CheckResult[] = []
  const cfg = snap.config
  if (!cfg) {
    return [check('CFG-01', 'Reserve configuration readable', 'config', 1, 'unknown',
      'getReserveConfigurationData failed — reserve config not assessable')]
  }

  const isCollateral = cfg.ltv > 0n && cfg.usageAsCollateralEnabled
  const tier = registry?.riskTier
  const exoticOrUnknown = !registry || tier === 'exotic'
  const blueChip = tier === 'blue-chip'
  const bridgedOrWrapped = registry?.provenance === 'bridged' || registry?.provenance === 'custodial-wrapped'

  // CFG-01 — reserve state
  if (!cfg.isActive) {
    results.push(check('CFG-01', 'Reserve state', 'config', 1, 'fail', 'Reserve is listed but inactive'))
  } else if (cfg.isFrozen || cfg.isPaused) {
    results.push(check('CFG-01', 'Reserve state', 'config', 1, 'warn',
      `Reserve is ${cfg.isFrozen ? 'frozen' : 'paused'} — risk is being actively managed; review why`))
  } else {
    results.push(check('CFG-01', 'Reserve state', 'config', 1, 'pass', 'Reserve active, not frozen or paused'))
  }

  // CFG-02 — LTV / LT sanity
  {
    const gap = cfg.liquidationThreshold - cfg.ltv
    const ev: Evidence[] = [
      { label: 'LTV', value: bps(cfg.ltv) },
      { label: 'Liquidation threshold', value: bps(cfg.liquidationThreshold) },
      { label: 'Buffer (LT − LTV)', value: bps(gap) },
    ]
    if (!isCollateral) {
      results.push(check('CFG-02', 'LTV / liquidation threshold sanity', 'config', 3, 'pass',
        'Asset is not usable as collateral (LTV = 0) — collateral risk not applicable', ev))
    } else if (exoticOrUnknown && cfg.ltv > 7000n) {
      results.push(check('CFG-02', 'LTV / liquidation threshold sanity', 'config', 3, 'fail',
        `LTV ${bps(cfg.ltv)} is aggressive for an ${registry ? 'exotic' : 'unregistered'} asset`, ev))
    } else if (gap < 250n || cfg.ltv > (blueChip ? 9300n : 8000n)) {
      results.push(check('CFG-02', 'LTV / liquidation threshold sanity', 'config', 3, 'warn',
        gap < 250n ? `Only ${bps(gap)} buffer between LTV and liquidation threshold` : `LTV ${bps(cfg.ltv)} is at the aggressive end`, ev))
    } else {
      results.push(check('CFG-02', 'LTV / liquidation threshold sanity', 'config', 3, 'pass',
        `LTV ${bps(cfg.ltv)}, liquidation threshold ${bps(cfg.liquidationThreshold)}`, ev))
    }
  }

  // CFG-03 — liquidation bonus (stored as 10000 + premium)
  {
    const premium = cfg.liquidationBonus > 10_000n ? cfg.liquidationBonus - 10_000n : 0n
    const ev: Evidence[] = [{ label: 'Liquidation bonus', value: bps(premium) }]
    if (!isCollateral) {
      results.push(check('CFG-03', 'Liquidation bonus', 'config', 1, 'skipped', 'Not collateral', ev))
    } else if (premium >= 400n && premium <= 1250n) {
      results.push(check('CFG-03', 'Liquidation bonus', 'config', 1, 'pass', `Liquidation bonus ${bps(premium)} in healthy band`, ev))
    } else if (premium < 400n) {
      results.push(check('CFG-03', 'Liquidation bonus', 'config', 1, 'warn',
        `Liquidation bonus ${bps(premium)} may not cover liquidator costs in volatility`, ev))
    } else {
      results.push(check('CFG-03', 'Liquidation bonus', 'config', 1, premium > 2000n ? 'warn' : 'pass',
        `Liquidation bonus ${bps(premium)} is high — heavy penalty amplifies cascade risk`, ev))
    }
  }

  // CFG-04 — supply cap exists
  {
    const cap = cfg.supplyCap
    const ev: Evidence[] = [{ label: 'Supply cap', value: cap === undefined ? 'unreadable' : cap === 0n ? 'none (unlimited)' : cap.toString() }]
    if (cap === undefined) {
      results.push(check('CFG-04', 'Supply cap present', 'config', 3, 'unknown', 'Supply cap unreadable', ev, true))
    } else if (cap > 0n) {
      results.push(check('CFG-04', 'Supply cap present', 'config', 3, 'pass', 'Supply cap is set', ev, true))
    } else if (isCollateral && (bridgedOrWrapped || exoticOrUnknown)) {
      results.push(check('CFG-04', 'Supply cap present', 'config', 3, 'fail',
        'No supply cap on bridged/exotic collateral — an infinite-mint upstream becomes unlimited borrowing power (rsETH-incident amplifier)', ev, true))
    } else if (isCollateral) {
      results.push(check('CFG-04', 'Supply cap present', 'config', 3, 'warn',
        'No supply cap; tolerable only because the asset is native blue-chip', ev, true))
    } else {
      results.push(check('CFG-04', 'Supply cap present', 'config', 3, 'pass',
        'No cap, but asset is not usable as collateral', ev, true))
    }
  }

  // CFG-05 — cap effectiveness vs on-chain supply
  {
    const cap = cfg.supplyCap
    if (!cap || cap === 0n || snap.totalSupply === undefined || snap.decimals === undefined || snap.totalSupply === 0n) {
      results.push(check('CFG-05', 'Supply cap effectiveness', 'config', 2, 'skipped',
        'No cap set or supply unavailable (cap presence handled by CFG-04)'))
    } else {
      const capUnits = cap * 10n ** BigInt(snap.decimals)
      const pct = Number((capUnits * 10_000n) / snap.totalSupply) / 100
      const ev: Evidence[] = [
        { label: 'Cap (token units)', value: capUnits.toString() },
        { label: 'On-chain supply', value: snap.totalSupply.toString() },
        { label: 'Cap / supply', value: `${pct.toFixed(1)}%` },
      ]
      const status = pct <= 30 ? 'pass' : pct <= 75 ? 'warn' : 'fail'
      results.push(check('CFG-05', 'Supply cap effectiveness', 'config', 2, status,
        status === 'pass'
          ? `Cap is ${pct.toFixed(1)}% of on-chain supply — binds early against a mint exploit`
          : `Cap is ${pct.toFixed(1)}% of on-chain supply — ${status === 'fail' ? 'near-meaningless against a mint exploit' : 'loose'}`, ev))
    }
  }

  // CFG-06 — borrow cap
  {
    const cap = cfg.borrowCap
    if (!cfg.borrowingEnabled) {
      results.push(check('CFG-06', 'Borrow cap', 'config', 1, 'pass', 'Borrowing disabled for this asset'))
    } else if (cap === undefined) {
      results.push(check('CFG-06', 'Borrow cap', 'config', 1, 'unknown', 'Borrow cap unreadable'))
    } else if (cap > 0n) {
      results.push(check('CFG-06', 'Borrow cap', 'config', 1, 'pass', 'Borrow cap is set',
        [{ label: 'Borrow cap', value: cap.toString() }]))
    } else {
      results.push(check('CFG-06', 'Borrow cap', 'config', 1, 'warn', 'Borrowing enabled with no borrow cap'))
    }
  }

  // CFG-07 — isolation for exotic collateral
  {
    if (!isCollateral) {
      results.push(check('CFG-07', 'Isolation of risky collateral', 'config', 2, 'skipped', 'Not collateral'))
    } else if (!exoticOrUnknown) {
      results.push(check('CFG-07', 'Isolation of risky collateral', 'config', 2, 'skipped',
        `${tier} asset — isolation not expected`))
    } else {
      const isolated = (cfg.debtCeiling ?? 0n) > 0n
      const ev: Evidence[] = [{ label: 'Isolation debt ceiling', value: (cfg.debtCeiling ?? 0n).toString() }]
      if (isolated) {
        results.push(check('CFG-07', 'Isolation of risky collateral', 'config', 2, 'pass',
          'Exotic collateral is in isolation mode with a debt ceiling', ev))
      } else if (!registry) {
        results.push(check('CFG-07', 'Isolation of risky collateral', 'config', 2, 'fail',
          'Unregistered token usable as unrestricted (non-isolated) collateral', ev))
      } else {
        results.push(check('CFG-07', 'Isolation of risky collateral', 'config', 2, 'warn',
          'Exotic collateral is not isolation-mode restricted', ev))
      }
    }
  }

  // CFG-08 — eMode posture
  {
    const inEMode = (cfg.eModeCategory ?? 0) > 0
    const isLstLrt = registry?.assetClass === 'eth-lst' || registry?.assetClass === 'eth-lrt'
    if (!inEMode) {
      results.push(check('CFG-08', 'eMode posture', 'config', 1, 'pass', 'Not in an eMode category'))
    } else if (isLstLrt && !registry?.oracleModel) {
      results.push(check('CFG-08', 'eMode posture', 'config', 1, 'warn',
        `In eMode category ${cfg.eModeCategory} (very high LT) while the oracle model is unclear`))
    } else {
      results.push(check('CFG-08', 'eMode posture', 'config', 1, 'pass',
        `In eMode category ${cfg.eModeCategory}; oracle model consistent with correlated pricing`))
    }
  }

  return results
}
