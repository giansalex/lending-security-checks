import { describe, expect, it } from 'vitest'
import type { TokenRegistryEntry } from '../registry/schema'
import { matchFeedDescription } from './oracle'

const usdcRegistry: TokenRegistryEntry = {
  symbol: 'USDC',
  assetClass: 'stablecoin',
  riskTier: 'blue-chip',
  provenance: 'native',
  mintAuthority: 'issuer-custodian',
  peg: { type: 'usd' },
}

describe('matchFeedDescription (ORC-02 core)', () => {
  it('matches a plain feed to its asset', () => {
    expect(matchFeedDescription('USDC', 'USDC / USD').matched).toBe(true)
    expect(matchFeedDescription('USDC', 'Capped USDC / USD').matched).toBe(true)
    expect(matchFeedDescription('DAI', 'Capped DAI/USD').matched).toBe(true)
  })

  it('FAILS the Feb-2026 fork pattern: USDC wired to a BTC/USD feed', () => {
    const m = matchFeedDescription('USDC', 'BTC / USD', usdcRegistry)
    expect(m.matched).toBe(false)
    expect(m.mismatchedSymbol).toBe('BTC')
    expect(m.correlatedSymbol).toBeUndefined()
  })

  it('detects cross-family mis-wiring without registry data too', () => {
    const m = matchFeedDescription('USDC', 'ETH / USD')
    expect(m.matched).toBe(false)
    expect(m.mismatchedSymbol).toBe('ETH')
  })

  it('matches wrapped assets via aliases', () => {
    expect(matchFeedDescription('WBTC', 'wBTC/BTC/USD').matched).toBe(true)
    expect(matchFeedDescription('WBTC', 'BTC / USD').matched).toBe(true)
    expect(matchFeedDescription('WETH', 'ETH / USD').matched).toBe(true)
    expect(matchFeedDescription('cbBTC', 'BTC / USD').matched).toBe(true)
    expect(matchFeedDescription('BTC.b', 'BTC / USD').matched).toBe(true)
    expect(matchFeedDescription('XAUt', 'XAU / USD').matched).toBe(true)
  })

  it('matches LST/LRT CAPO adapters', () => {
    expect(matchFeedDescription('wstETH', 'Capped wstETH / stETH(ETH) / USD').matched).toBe(true)
    expect(matchFeedDescription('rsETH', 'Capped rsETH / ETH / USD').matched).toBe(true)
    expect(matchFeedDescription('weETH', 'Capped weETH / eETH(ETH) / USD').matched).toBe(true)
  })

  it('matches Pendle PT tokens via symbol-derived tokens', () => {
    expect(
      matchFeedDescription('PT-sUSDE-5FEB2026', 'PT Capped sUSDe USDT/USD linear discount 05FEB2026').matched,
    ).toBe(true)
  })

  it('flags same-family cross-asset feeds as correlated (warn), not mis-wired', () => {
    const m = matchFeedDescription('USDe', 'Capped USDT/USD')
    expect(m.matched).toBe(false)
    expect(m.correlatedSymbol).toBe('USDT')
    expect(m.mismatchedSymbol).toBeUndefined()
  })

  it('returns inconclusive when nothing recognizable appears', () => {
    const m = matchFeedDescription('USDtb', 'ONE USD')
    expect(m.matched).toBe(false)
    expect(m.mismatchedSymbol).toBeUndefined()
    expect(m.correlatedSymbol).toBeUndefined()
  })
})
