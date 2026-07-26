import { describe, expect, it } from 'vitest'
import type { AssetSnapshot, MarketSnapshot } from '../aave/types'
import type { TokenRegistryEntry } from '../registry/schema'
import { reserveConfigChecks } from './reserveConfig'

const market = { chainId: 1 } as MarketSnapshot

function snapWith(cfg: Partial<NonNullable<AssetSnapshot['config']>>, extra?: Partial<AssetSnapshot>): AssetSnapshot {
  return {
    asset: '0x0000000000000000000000000000000000000001',
    symbol: 'TEST',
    decimals: 18,
    oracle: {},
    contract: {},
    fetchErrors: [],
    config: {
      decimals: 18,
      ltv: 7000n,
      liquidationThreshold: 7500n,
      liquidationBonus: 10_500n,
      reserveFactor: 1000n,
      usageAsCollateralEnabled: true,
      borrowingEnabled: true,
      isActive: true,
      isFrozen: false,
      isPaused: false,
      borrowCap: 1000n,
      supplyCap: 1000n,
      debtCeiling: 0n,
      siloedBorrowing: false,
      eModeCategory: 0,
      ...cfg,
    },
    ...extra,
  }
}

const blueChip: TokenRegistryEntry = {
  symbol: 'WETH',
  assetClass: 'native-wrapped',
  riskTier: 'blue-chip',
  provenance: 'native',
  mintAuthority: 'permissionless-backed',
}

const bridged: TokenRegistryEntry = {
  symbol: 'XYZ',
  assetClass: 'other',
  riskTier: 'exotic',
  provenance: 'bridged',
  bridge: { name: 'SomeBridge', verifierModel: 'single-verifier' },
  mintAuthority: 'bridge',
}

const get = (results: ReturnType<typeof reserveConfigChecks>, id: string) => {
  const r = results.find((c) => c.id === id)
  if (!r) throw new Error(`missing ${id}`)
  return r
}

describe('CFG-04 supply cap', () => {
  it('critically fails an uncapped bridged/exotic collateral (rsETH amplifier)', () => {
    const r = get(reserveConfigChecks(snapWith({ supplyCap: 0n }), market, bridged), 'CFG-04')
    expect(r.status).toBe('fail')
    expect(r.critical).toBe(true)
  })

  it('critically fails an uncapped UNREGISTERED collateral', () => {
    const r = get(reserveConfigChecks(snapWith({ supplyCap: 0n }), market, undefined), 'CFG-04')
    expect(r.status).toBe('fail')
  })

  it('warns (not fails) for uncapped native blue-chip collateral', () => {
    const r = get(reserveConfigChecks(snapWith({ supplyCap: 0n }), market, blueChip), 'CFG-04')
    expect(r.status).toBe('warn')
    expect(r.critical).toBe(false)
  })

  it('passes when a cap is set', () => {
    const r = get(reserveConfigChecks(snapWith({ supplyCap: 5000n }), market, bridged), 'CFG-04')
    expect(r.status).toBe('pass')
  })

  it('passes uncapped non-collateral assets', () => {
    const r = get(reserveConfigChecks(snapWith({ supplyCap: 0n, ltv: 0n }), market, bridged), 'CFG-04')
    expect(r.status).toBe('pass')
  })
})

describe('CFG-05 cap effectiveness', () => {
  it('fails a cap larger than 75% of on-chain supply', () => {
    // supply 1000 tokens (18 dec), cap 900 tokens => 90%
    const snap = snapWith({ supplyCap: 900n }, { totalSupply: 1000n * 10n ** 18n })
    const r = get(reserveConfigChecks(snap, market, bridged), 'CFG-05')
    expect(r.status).toBe('fail')
  })

  it('passes a cap at 30% or less of supply', () => {
    const snap = snapWith({ supplyCap: 200n }, { totalSupply: 1000n * 10n ** 18n })
    const r = get(reserveConfigChecks(snap, market, bridged), 'CFG-05')
    expect(r.status).toBe('pass')
  })

  it('skips when no cap (handled by CFG-04)', () => {
    const snap = snapWith({ supplyCap: 0n }, { totalSupply: 1000n * 10n ** 18n })
    const r = get(reserveConfigChecks(snap, market, bridged), 'CFG-05')
    expect(r.status).toBe('skipped')
  })
})

describe('CFG-02 LTV sanity', () => {
  it('fails aggressive LTV on exotic collateral', () => {
    const r = get(reserveConfigChecks(snapWith({ ltv: 7500n, liquidationThreshold: 8000n }), market, bridged), 'CFG-02')
    expect(r.status).toBe('fail')
  })

  it('warns on a thin LTV/LT buffer', () => {
    const r = get(
      reserveConfigChecks(snapWith({ ltv: 8000n, liquidationThreshold: 8100n }), market, blueChip),
      'CFG-02',
    )
    expect(r.status).toBe('warn')
  })

  it('passes LTV=0 non-collateral', () => {
    const r = get(reserveConfigChecks(snapWith({ ltv: 0n }), market, undefined), 'CFG-02')
    expect(r.status).toBe('pass')
  })
})

describe('CFG-07 isolation', () => {
  it('fails unregistered collateral outside isolation mode', () => {
    const r = get(reserveConfigChecks(snapWith({ debtCeiling: 0n }), market, undefined), 'CFG-07')
    expect(r.status).toBe('fail')
  })

  it('passes exotic collateral inside isolation mode', () => {
    const r = get(reserveConfigChecks(snapWith({ debtCeiling: 1_000_000n }), market, bridged), 'CFG-07')
    expect(r.status).toBe('pass')
  })

  it('skips for blue-chip collateral', () => {
    const r = get(reserveConfigChecks(snapWith({}), market, blueChip), 'CFG-07')
    expect(r.status).toBe('skipped')
  })
})
