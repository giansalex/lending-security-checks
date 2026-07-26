import type { PublicClient } from 'viem'
import {
  addressesProviderAbi,
  aaveOracleAbi,
  aggregatorAbi,
  dataProviderAbi,
  erc20Abi,
  poolAbi,
  proxyAdminAbi,
} from './abis'
import type { AssetSnapshot, MarketSnapshot, OracleSnapshot, TokenContractSnapshot } from './types'
import { classifyAddress } from '../evm/contractKind'
import { ADMIN_SLOT, IMPLEMENTATION_SLOT, isMinimalProxy, slotToAddress } from '../evm/slots'
import { lookupToken, type TokenRegistryEntry } from '../registry/schema'

const ZERO = '0x0000000000000000000000000000000000000000'

/** Native ETH / BTC anchor assets per chain, used to derive reference prices from the same AaveOracle. */
const ETH_ANCHORS: Record<number, `0x${string}`> = {
  1: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
  42161: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
  10: '0x4200000000000000000000000000000000000006',
  8453: '0x4200000000000000000000000000000000000006',
  137: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
}
const BTC_ANCHORS: Record<number, `0x${string}`> = {
  1: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599',
  42161: '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f',
  137: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6',
}

async function safe<T>(p: Promise<T>, errors?: string[], label?: string): Promise<T | undefined> {
  try {
    return await p
  } catch (e) {
    if (errors && label) errors.push(`${label}: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`)
    return undefined
  }
}

export async function fetchMarketSnapshot(
  client: PublicClient,
  chainId: number,
  addressesProvider: `0x${string}`,
  rpcUrl: string,
): Promise<MarketSnapshot> {
  const read = <T>(functionName: string) =>
    client.readContract({
      address: addressesProvider,
      abi: addressesProviderAbi,
      functionName: functionName as never,
    }) as Promise<T>

  const [pool, oracle, dataProvider, aclManager, aclAdmin, owner, marketId, block] = await Promise.all([
    read<`0x${string}`>('getPool'),
    read<`0x${string}`>('getPriceOracle'),
    read<`0x${string}`>('getPoolDataProvider'),
    safe(read<`0x${string}`>('getACLManager')),
    safe(read<`0x${string}`>('getACLAdmin')),
    safe(read<`0x${string}`>('owner')),
    safe(read<string>('getMarketId')),
    client.getBlock(),
  ])

  if (!pool || pool === ZERO) throw new Error('Not an Aave v3 PoolAddressesProvider: getPool() returned zero')

  const [reserves, baseCurrencyUnit] = await Promise.all([
    client.readContract({ address: pool, abi: poolAbi, functionName: 'getReservesList' }),
    safe(client.readContract({ address: oracle, abi: aaveOracleAbi, functionName: 'BASE_CURRENCY_UNIT' })),
  ])

  const [providerOwnerInfo, aclAdminInfo] = await Promise.all([
    owner && owner !== ZERO ? classifyAddress(client, owner) : undefined,
    aclAdmin && aclAdmin !== ZERO ? classifyAddress(client, aclAdmin) : undefined,
  ])

  return {
    chainId,
    rpcUrl,
    addressesProvider,
    marketId,
    pool,
    oracle,
    dataProvider,
    aclManager,
    aclAdmin,
    providerOwner: owner,
    baseCurrencyUnit,
    providerOwnerInfo,
    aclAdminInfo,
    reserves: [...reserves],
    timestamp: Number(block.timestamp),
  }
}

async function fetchOracleSnapshot(
  client: PublicClient,
  market: MarketSnapshot,
  asset: `0x${string}`,
  errors: string[],
): Promise<OracleSnapshot> {
  const source = await safe(
    client.readContract({ address: market.oracle, abi: aaveOracleAbi, functionName: 'getSourceOfAsset', args: [asset] }),
    errors,
    'getSourceOfAsset',
  )
  const price = await safe(
    client.readContract({ address: market.oracle, abi: aaveOracleAbi, functionName: 'getAssetPrice', args: [asset] }),
    errors,
    'getAssetPrice',
  )

  const snap: OracleSnapshot = { source: source && source !== ZERO ? source : undefined, price }
  if (!snap.source) return snap

  const feed = { address: snap.source, abi: aggregatorAbi } as const
  const [code, decimals, description, round, aggregator] = await Promise.all([
    safe(client.getCode({ address: snap.source })),
    safe(client.readContract({ ...feed, functionName: 'decimals' })),
    safe(client.readContract({ ...feed, functionName: 'description' })),
    safe(client.readContract({ ...feed, functionName: 'latestRoundData' })),
    safe(client.readContract({ ...feed, functionName: 'aggregator' })),
  ])

  snap.sourceHasCode = !!code && code !== '0x'
  snap.decimals = decimals !== undefined ? Number(decimals) : undefined
  snap.description = description
  snap.isChainlinkProxy = aggregator !== undefined
  if (round) {
    const [roundId, answer, , updatedAt, answeredInRound] = round
    snap.latestRound = { roundId, answer, updatedAt, answeredInRound }
  }
  return snap
}

async function fetchContractSnapshot(
  client: PublicClient,
  asset: `0x${string}`,
  errors: string[],
): Promise<TokenContractSnapshot> {
  const [bytecode, implSlot, adminSlot, owner] = await Promise.all([
    safe(client.getCode({ address: asset }), errors, 'getCode'),
    safe(client.getStorageAt({ address: asset, slot: IMPLEMENTATION_SLOT })),
    safe(client.getStorageAt({ address: asset, slot: ADMIN_SLOT })),
    safe(client.readContract({ address: asset, abi: erc20Abi, functionName: 'owner' })),
  ])

  const implementation = slotToAddress(implSlot as `0x${string}` | undefined)
  const proxyAdmin = slotToAddress(adminSlot as `0x${string}` | undefined)
  const minimal = isMinimalProxy(bytecode)

  const snap: TokenContractSnapshot = {
    bytecode,
    isProxy: !!implementation || minimal,
    isMinimalProxy: minimal,
    implementation,
    proxyAdmin,
    owner: owner && owner !== ZERO ? owner : undefined,
  }

  const followups: Promise<void>[] = []
  if (implementation) {
    followups.push(
      safe(client.getCode({ address: implementation })).then((c) => {
        snap.implBytecode = c
      }),
    )
  }
  if (proxyAdmin) {
    followups.push(
      (async () => {
        // ProxyAdmin contracts usually expose owner(); classify the end controller
        const paOwner = await safe(
          client.readContract({ address: proxyAdmin, abi: proxyAdminAbi, functionName: 'owner' }),
        )
        const controller = paOwner && paOwner !== ZERO ? paOwner : proxyAdmin
        snap.adminController = await classifyAddress(client, controller)
      })(),
    )
  }
  if (snap.owner) {
    followups.push(
      classifyAddress(client, snap.owner).then((info) => {
        snap.ownerInfo = info
      }),
    )
  }
  await Promise.all(followups)
  return snap
}

export async function fetchAssetSnapshot(
  client: PublicClient,
  market: MarketSnapshot,
  asset: `0x${string}`,
  registry?: TokenRegistryEntry,
): Promise<AssetSnapshot> {
  const errors: string[] = []
  const entry = registry ?? lookupToken(market.chainId, asset)
  const dp = { address: market.dataProvider, abi: dataProviderAbi } as const
  const tok = { address: asset, abi: erc20Abi } as const

  const [
    symbol,
    name,
    decimals,
    totalSupply,
    tokens,
    configData,
    caps,
    paused,
    debtCeiling,
    siloed,
    eMode,
    reserveData,
    oracle,
    contract,
  ] = await Promise.all([
    safe(client.readContract({ ...tok, functionName: 'symbol' }), errors, 'symbol'),
    safe(client.readContract({ ...tok, functionName: 'name' })),
    safe(client.readContract({ ...tok, functionName: 'decimals' })),
    safe(client.readContract({ ...tok, functionName: 'totalSupply' }), errors, 'totalSupply'),
    safe(client.readContract({ ...dp, functionName: 'getReserveTokensAddresses', args: [asset] })),
    safe(client.readContract({ ...dp, functionName: 'getReserveConfigurationData', args: [asset] }), errors, 'getReserveConfigurationData'),
    safe(client.readContract({ ...dp, functionName: 'getReserveCaps', args: [asset] }), errors, 'getReserveCaps'),
    safe(client.readContract({ ...dp, functionName: 'getPaused', args: [asset] })),
    safe(client.readContract({ ...dp, functionName: 'getDebtCeiling', args: [asset] })),
    safe(client.readContract({ ...dp, functionName: 'getSiloedBorrowing', args: [asset] })),
    safe(client.readContract({ ...dp, functionName: 'getReserveEModeCategory', args: [asset] })),
    safe(client.readContract({ ...dp, functionName: 'getReserveData', args: [asset] }), errors, 'getReserveData'),
    fetchOracleSnapshot(client, market, asset, errors),
    fetchContractSnapshot(client, asset, errors),
  ])

  const snap: AssetSnapshot = {
    asset,
    symbol,
    name,
    decimals: decimals !== undefined ? Number(decimals) : undefined,
    totalSupply,
    aToken: tokens?.[0],
    oracle,
    contract,
    fetchErrors: errors,
  }

  if (configData) {
    const [cfgDecimals, ltv, lt, lb, rf, collateral, borrowing, , active, frozen] = configData
    snap.config = {
      decimals: Number(cfgDecimals),
      ltv,
      liquidationThreshold: lt,
      liquidationBonus: lb,
      reserveFactor: rf,
      usageAsCollateralEnabled: collateral,
      borrowingEnabled: borrowing,
      isActive: active,
      isFrozen: frozen,
      isPaused: paused,
      borrowCap: caps?.[0],
      supplyCap: caps?.[1],
      debtCeiling,
      siloedBorrowing: siloed,
      eModeCategory: eMode !== undefined ? Number(eMode) : undefined,
    }
  }
  if (reserveData) {
    snap.data = {
      unbacked: reserveData[0],
      totalAToken: reserveData[2],
      totalStableDebt: reserveData[3],
      totalVariableDebt: reserveData[4],
    }
  }

  // Reference prices for sanity cross-checks
  const refTasks: Promise<void>[] = []
  const refFeed = entry?.referenceFeeds?.[String(market.chainId)]
  if (refFeed) {
    refTasks.push(
      safe(
        client.readContract({ address: refFeed, abi: aggregatorAbi, functionName: 'latestRoundData' }),
      ).then((r) => {
        if (r) snap.referencePrice = r[1]
      }),
    )
  }
  const ethAnchor = ETH_ANCHORS[market.chainId]
  if (ethAnchor && ethAnchor.toLowerCase() !== asset.toLowerCase()) {
    refTasks.push(
      safe(
        client.readContract({ address: market.oracle, abi: aaveOracleAbi, functionName: 'getAssetPrice', args: [ethAnchor] }),
      ).then((p) => {
        snap.ethRefPrice = p
      }),
    )
  }
  const btcAnchor = BTC_ANCHORS[market.chainId]
  if (btcAnchor && btcAnchor.toLowerCase() !== asset.toLowerCase()) {
    refTasks.push(
      safe(
        client.readContract({ address: market.oracle, abi: aaveOracleAbi, functionName: 'getAssetPrice', args: [btcAnchor] }),
      ).then((p) => {
        snap.btcRefPrice = p
      }),
    )
  }
  const porFeed = entry?.porFeeds?.[String(market.chainId)]
  if (porFeed) {
    refTasks.push(
      (async () => {
        const [r, d] = await Promise.all([
          safe(client.readContract({ address: porFeed, abi: aggregatorAbi, functionName: 'latestRoundData' })),
          safe(client.readContract({ address: porFeed, abi: aggregatorAbi, functionName: 'decimals' })),
        ])
        if (r && d !== undefined) snap.porRound = { answer: r[1], decimals: Number(d), updatedAt: r[3] }
      })(),
    )
  }
  await Promise.all(refTasks)

  return snap
}

export async function fetchAllAssetSnapshots(
  client: PublicClient,
  market: MarketSnapshot,
  onProgress?: (done: number, total: number) => void,
): Promise<AssetSnapshot[]> {
  let done = 0
  return Promise.all(
    market.reserves.map(async (asset) => {
      const snap = await fetchAssetSnapshot(client, market, asset)
      done += 1
      onProgress?.(done, market.reserves.length)
      return snap
    }),
  )
}
