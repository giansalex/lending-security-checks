import type { AssetSnapshot, MarketSnapshot } from '../aave/types'
import type { CategoryId, CheckResult } from '../checks/types'
import { extractCriticalFlags, type CriticalFlag } from './flags'
import { gradeFor, type Grade } from './grades'
import { CATEGORY_LABELS, CATEGORY_WEIGHTS, CRITICAL_CAPS, STATUS_POINTS } from './weights'

export interface CategoryScore {
  category: CategoryId
  label: string
  weight: number
  /** 0–100, or null when every check in the category was skipped */
  score: number | null
  checks: CheckResult[]
}

export interface AssetReport {
  asset: `0x${string}`
  symbol: string
  name: string
  decimals: number
  aToken?: `0x${string}`
  priceUsd: number | null
  rawScore: number
  overall: number
  grade: Grade
  criticalFlags: CriticalFlag[]
  categories: CategoryScore[]
  fetchErrors: string[]
}

export interface MarketReport {
  chainId: number
  rpcUrl: string
  addressesProvider: `0x${string}`
  marketId?: string
  pool: `0x${string}`
  oracle: `0x${string}`
  dataProvider: `0x${string}`
  scannedAt: string
  appVersion: string
  assets: AssetReport[]
  marketChecks: CheckResult[]
}

export function scoreCategory(category: CategoryId, checks: CheckResult[]): CategoryScore {
  const relevant = checks.filter((c) => c.category === category && c.status !== 'skipped')
  const all = checks.filter((c) => c.category === category)
  let score: number | null = null
  if (relevant.length > 0) {
    const totalWeight = relevant.reduce((s, c) => s + c.weight, 0)
    const earned = relevant.reduce((s, c) => s + c.weight * STATUS_POINTS[c.status as keyof typeof STATUS_POINTS], 0)
    score = totalWeight === 0 ? null : Math.round((earned / totalWeight) * 100)
  }
  return { category, label: CATEGORY_LABELS[category], weight: CATEGORY_WEIGHTS[category], score, checks: all }
}

export function scoreAsset(checks: CheckResult[]): {
  rawScore: number
  overall: number
  grade: Grade
  criticalFlags: CriticalFlag[]
  categories: CategoryScore[]
} {
  const categories = (Object.keys(CATEGORY_WEIGHTS) as CategoryId[]).map((cat) => scoreCategory(cat, checks))
  const applicable = categories.filter((c) => c.score !== null)
  const totalWeight = applicable.reduce((s, c) => s + c.weight, 0)
  const rawScore =
    totalWeight === 0
      ? 0
      : Math.round(applicable.reduce((s, c) => s + c.weight * (c.score as number), 0) / totalWeight)

  const criticalFlags = extractCriticalFlags(checks)
  const cap =
    criticalFlags.length === 0 ? 100 : criticalFlags.length === 1 ? CRITICAL_CAPS.one : CRITICAL_CAPS.multiple
  const overall = Math.min(rawScore, cap)
  return { rawScore, overall, grade: gradeFor(overall), criticalFlags, categories }
}

export function buildAssetReport(
  snap: AssetSnapshot,
  assetChecks: CheckResult[],
  marketChecks: CheckResult[],
): AssetReport {
  const combined = [...assetChecks, ...marketChecks]
  const scored = scoreAsset(combined)
  return {
    asset: snap.asset,
    symbol: snap.symbol ?? '???',
    name: snap.name ?? 'Unknown token',
    decimals: snap.decimals ?? 18,
    aToken: snap.aToken,
    priceUsd: snap.oracle.price !== undefined ? Number(snap.oracle.price) / 1e8 : null,
    ...scored,
    fetchErrors: snap.fetchErrors,
  }
}

export function buildMarketReport(
  market: MarketSnapshot,
  snapshots: AssetSnapshot[],
  assetChecks: CheckResult[][],
  marketChecks: CheckResult[],
  appVersion = '0.1.0',
): MarketReport {
  return {
    chainId: market.chainId,
    rpcUrl: market.rpcUrl,
    addressesProvider: market.addressesProvider,
    marketId: market.marketId,
    pool: market.pool,
    oracle: market.oracle,
    dataProvider: market.dataProvider,
    scannedAt: new Date(market.timestamp * 1000).toISOString(),
    appVersion,
    marketChecks,
    assets: snapshots
      .map((snap, i) => buildAssetReport(snap, assetChecks[i], marketChecks))
      .sort((a, b) => a.overall - b.overall),
  }
}
