export interface MarketPreset {
  chainId: number
  name: string
  addressesProvider: `0x${string}`
}

// Addresses from BGD Labs aave-address-book (AaveV3<Network>.POOL_ADDRESSES_PROVIDER)
export const OFFICIAL_MARKETS: MarketPreset[] = [
  { chainId: 1, name: 'Aave v3 Ethereum Core', addressesProvider: '0x2f39d218133AFaB8F2B819B1066c7E434Ad94E9e' },
  { chainId: 1, name: 'Aave v3 Ethereum Lido', addressesProvider: '0xcfBf336fe147D643B9Cb705648500e101504B16d' },
  { chainId: 1, name: 'Aave v3 Ethereum EtherFi', addressesProvider: '0xeBa440B438Ad808101d1c451C1C5322c90BEFCdA' },
  { chainId: 42161, name: 'Aave v3 Arbitrum', addressesProvider: '0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb' },
  { chainId: 10, name: 'Aave v3 Optimism', addressesProvider: '0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb' },
  { chainId: 137, name: 'Aave v3 Polygon', addressesProvider: '0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb' },
  { chainId: 8453, name: 'Aave v3 Base', addressesProvider: '0xe20fCBdBfFC4Dd138cE8b2E6FBb6CB49777ad64D' },
]

// Aave Governance executors / payload controllers that legitimately own official markets.
export const OFFICIAL_GOVERNANCE_ADDRESSES: Record<number, `0x${string}`[]> = {
  1: [
    '0x5300A1a15135EA4dc7aD5a167152C01EFc9b192A', // Aave Governance v3 Executor Lvl 1 (Ethereum)
    '0xEE56e2B3D491590B5b31738cC34d5232F378a8D5', // Ethereum short executor (v2 era)
  ],
  42161: ['0xFF1137243698CaA18EE364Cc966CF0e02A4e6327'],
  10: ['0x746c675dAB49Bcd5BB9Dc85161f2d7Eb435009bf'],
  137: ['0xDf7d0e6454DB638881302729F5ba99936EaAB233'],
  8453: ['0x9390B1735def18560c509E2d0bc090E9d6BA257a'],
}

export function findOfficialMarket(chainId: number, provider: string): MarketPreset | undefined {
  const p = provider.toLowerCase()
  return OFFICIAL_MARKETS.find((m) => m.chainId === chainId && m.addressesProvider.toLowerCase() === p)
}

export function marketsForChain(chainId: number): MarketPreset[] {
  return OFFICIAL_MARKETS.filter((m) => m.chainId === chainId)
}
