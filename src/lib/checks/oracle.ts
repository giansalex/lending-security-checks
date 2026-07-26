import type { AssetSnapshot, MarketSnapshot } from '../aave/types'
import { DEFAULT_HEARTBEAT_SECONDS, type TokenRegistryEntry } from '../registry/schema'
import { check, type CheckResult, type Evidence } from './types'

/** Peg families: a feed naming a different symbol from the SAME family is a correlated-asset
 *  feed (deliberate governance choice, hides the asset's own depeg → warn), while a symbol from
 *  a DIFFERENT family is a mis-wired oracle (Feb-2026 fork exploit pattern → critical fail). */
const USD_FAMILY = ['USDC', 'USDT', 'DAI', 'LUSD', 'FRAX', 'GHO', 'USDE', 'SUSDE', 'SRUSDE', 'EUSDE', 'USDS', 'PYUSD', 'CRVUSD', 'RLUSD', 'USDG', 'USDTB', 'MUSD', 'SDAI', 'SUSDS', 'SYRUPUSDT']
const ETH_FAMILY = ['ETH', 'WETH', 'STETH', 'WSTETH', 'RETH', 'CBETH', 'WEETH', 'EETH', 'RSETH', 'EZETH', 'OSETH', 'ETHX', 'TETH']
const BTC_FAMILY = ['BTC', 'WBTC', 'CBBTC', 'TBTC', 'LBTC', 'EBTC', 'FBTC']

/** Symbols whose presence in a feed description indicates which asset it tracks. */
const KNOWN_FEED_SYMBOLS = [
  ...USD_FAMILY, ...ETH_FAMILY, ...BTC_FAMILY,
  'LINK', 'AAVE', 'ARB', 'OP', 'POL', 'MATIC', 'CRV', 'BAL', 'UNI', 'MKR', 'SNX', 'LDO',
  'ENS', 'RPL', 'KNC', 'FXS', 'STG', 'EUR', 'EURC', 'GBP', 'XAU',
]

/** Aliases: asset symbol -> additional acceptable symbols in its feed description. */
const SYMBOL_ALIASES: Record<string, string[]> = {
  WETH: ['ETH'],
  WBTC: ['BTC'],
  CBBTC: ['BTC'],
  TBTC: ['BTC'],
  LBTC: ['BTC'],
  EBTC: ['BTC'],
  FBTC: ['BTC'],
  WSTETH: ['STETH', 'ETH'],
  WEETH: ['EETH', 'ETH'],
  RSETH: ['ETH'],
  RETH: ['ETH'],
  CBETH: ['ETH'],
  EZETH: ['ETH'],
  OSETH: ['ETH'],
  ETHX: ['ETH'],
  XAUT: ['XAU'],
  WPOL: ['POL', 'MATIC'],
  WMATIC: ['POL', 'MATIC'],
}

/** Tokens that carry no asset identity in feed descriptions. */
const GENERIC_TOKENS = new Set(['PT', 'CAPPED', 'FIXED', 'ONE', 'USD', 'LINEAR', 'DISCOUNT', 'PRICE', 'CALCULATED', 'ORACLE', 'ADAPTER', 'RATE'])

export function alphaTokens(s: string): string[] {
  return s.toUpperCase().match(/[A-Z]{2,}/g) ?? []
}

function familyOf(token: string): 'usd' | 'eth' | 'btc' | undefined {
  if (USD_FAMILY.includes(token)) return 'usd'
  if (ETH_FAMILY.includes(token)) return 'eth'
  if (BTC_FAMILY.includes(token)) return 'btc'
  return undefined
}

export interface FeedMatchResult {
  matched: boolean
  /** feed names a different asset from the same peg family (correlated feed) */
  correlatedSymbol?: string
  /** feed names an asset from a different peg family (mis-wired) */
  mismatchedSymbol?: string
}

/** ORC-02 core: does the feed description belong to this asset? */
export function matchFeedDescription(
  assetSymbol: string,
  description: string,
  registry?: TokenRegistryEntry,
): FeedMatchResult {
  const symbol = assetSymbol.toUpperCase()
  const expected = new Set<string>([
    symbol,
    ...alphaTokens(symbol).filter((t) => !GENERIC_TOKENS.has(t)),
    ...(SYMBOL_ALIASES[symbol] ?? []),
  ])
  if (registry?.peg?.underlyingSymbol) expected.add(registry.peg.underlyingSymbol.toUpperCase())
  if (registry?.peg?.type === 'eth') expected.add('ETH')
  if (registry?.peg?.type === 'btc') expected.add('BTC')

  const tokens = alphaTokens(description).filter((t) => !GENERIC_TOKENS.has(t))
  if (tokens.some((t) => expected.has(t))) return { matched: true }

  // No expected symbol present — is a DIFFERENT known asset the subject?
  const assetFamily =
    registry?.peg?.type && registry.peg.type !== 'underlying'
      ? registry.peg.type
      : [...expected].map(familyOf).find(Boolean)
  const foreign = tokens.find((t) => KNOWN_FEED_SYMBOLS.includes(t) && !expected.has(t))
  if (!foreign) return { matched: false }
  const foreignFamily = familyOf(foreign)
  if (assetFamily && foreignFamily === assetFamily) return { matched: false, correlatedSymbol: foreign }
  return { matched: false, mismatchedSymbol: foreign }
}

const PRICE_DECIMALS = 8
const MAX_PLAUSIBLE_USD = 5_000_000n * 10n ** BigInt(PRICE_DECIMALS)
const MIN_PLAUSIBLE_USD = 100n // $0.000001 at 8 decimals

function pctDiff(a: bigint, b: bigint): number {
  if (b === 0n) return Infinity
  const diff = a > b ? a - b : b - a
  return Number((diff * 10_000n) / b) / 100
}

export function oracleChecks(
  snap: AssetSnapshot,
  market: MarketSnapshot,
  registry?: TokenRegistryEntry,
): CheckResult[] {
  const results: CheckResult[] = []
  const o = snap.oracle
  const symbol = snap.symbol ?? '?'
  const feedEvidence: Evidence[] = o.source
    ? [{ label: 'Oracle source', value: o.source, address: o.source }]
    : []

  // ORC-01 — source resolvable
  if (!o.source) {
    results.push(check('ORC-01', 'Oracle source resolvable', 'oracle', 2, 'fail',
      'AaveOracle has no price source for this asset (zero address or call reverted)', feedEvidence, true))
  } else if (o.sourceHasCode === false) {
    results.push(check('ORC-01', 'Oracle source resolvable', 'oracle', 2, 'fail',
      `Price source ${o.source} has no deployed bytecode`, feedEvidence, true))
  } else {
    results.push(check('ORC-01', 'Oracle source resolvable', 'oracle', 2, 'pass',
      'Price source resolves to a deployed contract', feedEvidence, true))
  }

  // ORC-02 — feed identity matches asset
  if (o.description === undefined) {
    results.push(check('ORC-02', 'Price feed matches asset', 'oracle', 3, 'unknown',
      'Feed does not expose description() — custom adapter; identity not verifiable on-chain', feedEvidence, true))
  } else if (snap.symbol === undefined) {
    results.push(check('ORC-02', 'Price feed matches asset', 'oracle', 3, 'unknown',
      'Asset symbol unreadable (non-standard ERC-20) — feed identity cannot be matched', feedEvidence, true))
  } else {
    const m = matchFeedDescription(symbol, o.description, registry)
    const ev: Evidence[] = [...feedEvidence, { label: 'Feed description', value: o.description }]
    if (m.matched) {
      results.push(check('ORC-02', 'Price feed matches asset', 'oracle', 3, 'pass',
        `Feed "${o.description}" matches ${symbol}`, ev, true))
    } else if (m.mismatchedSymbol) {
      results.push(check('ORC-02', 'Price feed matches asset', 'oracle', 3, 'fail',
        `Feed "${o.description}" tracks ${m.mismatchedSymbol}, not ${symbol} — mis-wired oracle (Feb-2026 fork exploit pattern)`, ev, true))
    } else if (m.correlatedSymbol) {
      results.push(check('ORC-02', 'Price feed matches asset', 'oracle', 3, 'warn',
        `Feed "${o.description}" prices ${symbol} via ${m.correlatedSymbol} (same peg family) — a depeg of ${symbol} itself would not be reflected`, ev, true))
    } else {
      results.push(check('ORC-02', 'Price feed matches asset', 'oracle', 3, 'unknown',
        `Feed description "${o.description}" could not be conclusively matched to ${symbol}`, ev, true))
    }
  }

  // ORC-03 — decimals sanity
  if (o.decimals === undefined) {
    results.push(check('ORC-03', 'Feed decimals sanity', 'oracle', 1, 'unknown',
      'Feed does not expose decimals()', feedEvidence))
  } else {
    results.push(check('ORC-03', 'Feed decimals sanity', 'oracle', 1, o.decimals === 8 ? 'pass' : 'warn',
      o.decimals === 8 ? 'Feed reports 8 decimals (Aave v3 USD base)' : `Feed reports ${o.decimals} decimals — non-standard for a USD-base Aave oracle`,
      [...feedEvidence, { label: 'Feed decimals', value: String(o.decimals) }]))
  }

  // ORC-04 — freshness
  if (!o.latestRound) {
    results.push(check('ORC-04', 'Feed freshness', 'oracle', 2, 'unknown',
      'latestRoundData() not available on source', feedEvidence))
  } else {
    const heartbeat = registry?.heartbeatSeconds ?? DEFAULT_HEARTBEAT_SECONDS
    const age = market.timestamp - Number(o.latestRound.updatedAt)
    const staleRound = o.latestRound.answeredInRound < o.latestRound.roundId
    const ev: Evidence[] = [
      { label: 'Last update', value: `${Math.max(age, 0)}s ago`, raw: o.latestRound.updatedAt.toString() },
      { label: 'Expected heartbeat', value: `${heartbeat}s` },
    ]
    let status: 'pass' | 'warn' | 'fail' = 'pass'
    let summary = `Feed updated ${Math.max(age, 0)}s ago (heartbeat ${heartbeat}s)`
    if (age > 3 * heartbeat) {
      status = 'fail'
      summary = `Feed stale: last update ${age}s ago exceeds 3× heartbeat (${heartbeat}s)`
    } else if (age > 1.5 * heartbeat || staleRound) {
      status = 'warn'
      summary = staleRound ? 'Feed round data is stale (answeredInRound < roundId)' : `Feed update lagging: ${age}s ago vs heartbeat ${heartbeat}s`
    }
    results.push(check('ORC-04', 'Feed freshness', 'oracle', 2, status, summary, ev))
  }

  // ORC-05 — price sanity cross-check
  {
    const price = o.price
    let reference: bigint | undefined
    let referenceLabel = ''
    if (registry?.peg?.type === 'usd') {
      reference = 10n ** BigInt(PRICE_DECIMALS)
      referenceLabel = 'USD peg ($1.00)'
    }
    if (snap.referencePrice !== undefined && snap.referencePrice > 0n) {
      reference = snap.referencePrice
      referenceLabel = 'canonical Chainlink feed'
    }
    if (price === undefined) {
      results.push(check('ORC-05', 'Price sanity cross-check', 'oracle', 3, 'unknown',
        'getAssetPrice() unavailable', feedEvidence, true))
    } else if (reference !== undefined) {
      const div = pctDiff(price, reference)
      const ev: Evidence[] = [
        { label: 'Aave oracle price', value: `$${(Number(price) / 1e8).toFixed(4)}`, raw: price.toString() },
        { label: 'Reference', value: `${referenceLabel}: $${(Number(reference) / 1e8).toFixed(4)}`, raw: reference.toString() },
        { label: 'Divergence', value: `${div.toFixed(2)}%` },
      ]
      const status = div <= 2 ? 'pass' : div <= 10 ? 'warn' : 'fail'
      results.push(check('ORC-05', 'Price sanity cross-check', 'oracle', 3, status,
        status === 'pass'
          ? `Price within ${div.toFixed(2)}% of ${referenceLabel}`
          : `Price diverges ${div.toFixed(2)}% from ${referenceLabel}${status === 'fail' ? ' — possible mis-mapping or depeg' : ''}`,
        ev, true))
    } else if ((registry?.peg?.type === 'eth' || registry?.assetClass === 'eth-lst' || registry?.assetClass === 'eth-lrt') && snap.ethRefPrice) {
      // LST/LRT plausibility band vs ETH: 0.95x–1.35x
      const ratio = Number(price) / Number(snap.ethRefPrice)
      const ev: Evidence[] = [
        { label: 'Aave oracle price', value: `$${(Number(price) / 1e8).toFixed(2)}`, raw: price.toString() },
        { label: 'ETH reference', value: `$${(Number(snap.ethRefPrice) / 1e8).toFixed(2)}` },
        { label: 'Ratio vs ETH', value: ratio.toFixed(4) },
      ]
      const status = ratio >= 0.95 && ratio <= 1.35 ? 'pass' : ratio >= 0.85 && ratio <= 1.6 ? 'warn' : 'fail'
      results.push(check('ORC-05', 'Price sanity cross-check', 'oracle', 3, status,
        `Price is ${ratio.toFixed(3)}× ETH (expected 0.95–1.35× for an ETH-pegged LST/LRT)`, ev, true))
    } else if (registry?.peg?.type === 'btc' && snap.btcRefPrice) {
      const div = pctDiff(price, snap.btcRefPrice)
      const status = div <= 2 ? 'pass' : div <= 10 ? 'warn' : 'fail'
      results.push(check('ORC-05', 'Price sanity cross-check', 'oracle', 3, status,
        `Price within ${div.toFixed(2)}% of BTC reference`, [
          { label: 'Divergence vs BTC anchor', value: `${div.toFixed(2)}%` },
        ], true))
    } else {
      results.push(check('ORC-05', 'Price sanity cross-check', 'oracle', 3, 'unknown',
        'No reference price derivable for this asset (not in registry, no known peg)', feedEvidence, true))
    }
  }

  // ORC-06 — depeg reflection for LST/LRT
  if (registry?.assetClass === 'eth-lst' || registry?.assetClass === 'eth-lrt') {
    const desc = o.description ?? ''
    const isCapo = /capped/i.test(desc) || registry.oracleModel === 'capo-capped-rate'
    const isMarket = o.isChainlinkProxy === true && !isCapo
    const isExchangeRate = registry.oracleModel === 'exchange-rate'
    let status: CheckResult['status']
    let summary: string
    if (isExchangeRate) {
      status = 'warn'
      summary = 'Pure exchange-rate oracle: a market depeg or unbacked mint would NOT be reflected in the price (rsETH-incident condition)'
    } else if (isCapo) {
      status = 'pass'
      summary = 'CAPO capped-rate oracle: upside growth is capped; note that downside market depegs are still not reflected (Aave design choice)'
    } else if (isMarket) {
      status = 'pass'
      summary = 'Market-price Chainlink feed: depegs are reflected in collateral valuation'
    } else {
      status = 'unknown'
      summary = 'Oracle model for this LST/LRT could not be determined'
    }
    results.push(check('ORC-06', 'Depeg reflection (LST/LRT oracle model)', 'oracle', 2, status, summary,
      o.description ? [{ label: 'Feed description', value: o.description }] : []))
  } else {
    results.push(check('ORC-06', 'Depeg reflection (LST/LRT oracle model)', 'oracle', 2, 'skipped',
      'Not an LST/LRT asset'))
  }

  // ORC-07 — positive, plausible answer
  {
    const price = o.price
    if (price === undefined) {
      results.push(check('ORC-07', 'Price positive and plausible', 'oracle', 2, 'unknown', 'No price available', [], true))
    } else if (price <= 0n) {
      results.push(check('ORC-07', 'Price positive and plausible', 'oracle', 2, 'fail',
        'Oracle returns a non-positive price', [{ label: 'Price', value: price.toString() }], true))
    } else if (price > MAX_PLAUSIBLE_USD || price < MIN_PLAUSIBLE_USD) {
      results.push(check('ORC-07', 'Price positive and plausible', 'oracle', 2, 'fail',
        `Oracle price $${(Number(price) / 1e8).toExponential(2)} is outside plausible bounds`,
        [{ label: 'Price', value: price.toString() }], true))
    } else {
      results.push(check('ORC-07', 'Price positive and plausible', 'oracle', 2, 'pass',
        `Price $${(Number(price) / 1e8).toFixed(4)} is within plausible bounds`,
        [{ label: 'Price (USD, 8 dec)', value: price.toString() }], true))
    }
  }

  return results
}
