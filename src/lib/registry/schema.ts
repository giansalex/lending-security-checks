import rawRegistry from './tokens.json'

export type AssetClass =
  | 'stablecoin'
  | 'eth-lst'
  | 'eth-lrt'
  | 'btc-wrapper'
  | 'native-wrapped'
  | 'governance'
  | 'other'

export type RiskTier = 'blue-chip' | 'established' | 'exotic'
export type Provenance = 'native' | 'bridged' | 'custodial-wrapped'
export type VerifierModel =
  | 'canonical-rollup'
  | 'light-client'
  | 'optimistic'
  | 'mpc-committee'
  | 'multisig'
  | 'single-verifier'
  | 'unknown'
export type MintAuthority =
  | 'none'
  | 'bridge'
  | 'issuer-multisig'
  | 'issuer-custodian'
  | 'permissionless-backed'
  | 'unknown'
export type OracleModel = 'market-price' | 'exchange-rate' | 'capo-capped-rate'
export type BehaviorFlag = 'rebasing' | 'fee-on-transfer' | 'pausable' | 'blacklist'

export interface TokenRegistryEntry {
  symbol: string
  assetClass: AssetClass
  riskTier: RiskTier
  provenance: Provenance
  bridge?: { name: string; verifierModel: VerifierModel }
  mintAuthority: MintAuthority
  peg?: { type: 'usd' | 'eth' | 'btc' | 'underlying'; underlyingSymbol?: string }
  oracleModel?: OracleModel
  referenceFeeds?: Record<string, `0x${string}`>
  porFeeds?: Record<string, `0x${string}`>
  heartbeatSeconds?: number
  behaviorFlags?: BehaviorFlag[]
  audits?: { level: 'multiple-tier1' | 'audited' | 'unknown' }
  notes?: string
}

const registry = rawRegistry as Record<string, TokenRegistryEntry>

export function lookupToken(chainId: number, address: string): TokenRegistryEntry | undefined {
  return registry[`${chainId}:${address.toLowerCase()}`]
}

export const DEFAULT_HEARTBEAT_SECONDS = 86_400
