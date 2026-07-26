import type { AddressClassification } from '../evm/contractKind'

export interface MarketSnapshot {
  chainId: number
  rpcUrl: string
  addressesProvider: `0x${string}`
  marketId?: string
  pool: `0x${string}`
  oracle: `0x${string}`
  dataProvider: `0x${string}`
  aclManager?: `0x${string}`
  aclAdmin?: `0x${string}`
  providerOwner?: `0x${string}`
  baseCurrencyUnit?: bigint
  providerOwnerInfo?: AddressClassification
  aclAdminInfo?: AddressClassification
  reserves: `0x${string}`[]
  /** unix seconds at snapshot time (from latest block) */
  timestamp: number
}

export interface OracleSnapshot {
  source?: `0x${string}`
  sourceHasCode?: boolean
  price?: bigint
  decimals?: number
  description?: string
  latestRound?: {
    roundId: bigint
    answer: bigint
    updatedAt: bigint
    answeredInRound: bigint
  }
  /** aggregator() call succeeded => genuine Chainlink EACAggregatorProxy */
  isChainlinkProxy?: boolean
}

export interface ReserveConfigSnapshot {
  decimals: number
  ltv: bigint
  liquidationThreshold: bigint
  liquidationBonus: bigint
  reserveFactor: bigint
  usageAsCollateralEnabled: boolean
  borrowingEnabled: boolean
  isActive: boolean
  isFrozen: boolean
  isPaused?: boolean
  borrowCap?: bigint
  supplyCap?: bigint
  debtCeiling?: bigint
  siloedBorrowing?: boolean
  eModeCategory?: number
}

export interface ReserveDataSnapshot {
  totalAToken: bigint
  totalStableDebt: bigint
  totalVariableDebt: bigint
  unbacked: bigint
}

export interface TokenContractSnapshot {
  bytecode?: string
  isProxy?: boolean
  isMinimalProxy?: boolean
  implementation?: `0x${string}`
  implBytecode?: string
  proxyAdmin?: `0x${string}`
  adminController?: AddressClassification
  owner?: `0x${string}`
  ownerInfo?: AddressClassification
}

export interface AssetSnapshot {
  asset: `0x${string}`
  symbol?: string
  name?: string
  decimals?: number
  totalSupply?: bigint
  aToken?: `0x${string}`
  oracle: OracleSnapshot
  config?: ReserveConfigSnapshot
  data?: ReserveDataSnapshot
  contract: TokenContractSnapshot
  porRound?: { answer: bigint; decimals: number; updatedAt: bigint }
  /** WETH-equivalent reference price in USD 8-dec from the same AaveOracle, when resolvable */
  ethRefPrice?: bigint
  btcRefPrice?: bigint
  referencePrice?: bigint
  fetchErrors: string[]
}
