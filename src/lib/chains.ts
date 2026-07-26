import { createPublicClient, defineChain, http, type Chain, type PublicClient } from 'viem'
import { arbitrum, base, mainnet, optimism, polygon } from 'viem/chains'

export interface ChainPreset {
  chain: Chain
  defaultRpc: string
}

export const CHAIN_PRESETS: Record<number, ChainPreset> = {
  1: { chain: mainnet, defaultRpc: 'https://ethereum-rpc.publicnode.com' },
  42161: { chain: arbitrum, defaultRpc: 'https://arbitrum-one-rpc.publicnode.com' },
  10: { chain: optimism, defaultRpc: 'https://optimism-rpc.publicnode.com' },
  8453: { chain: base, defaultRpc: 'https://base-rpc.publicnode.com' },
  137: { chain: polygon, defaultRpc: 'https://polygon-bor-rpc.publicnode.com' },
}

export const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11' as const

export function makeClient(chainId: number, rpcOverride?: string): PublicClient {
  const preset = CHAIN_PRESETS[chainId]
  const chain =
    preset?.chain ??
    defineChain({
      id: chainId,
      name: `Chain ${chainId}`,
      nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: { default: { http: [rpcOverride ?? ''] } },
      contracts: { multicall3: { address: MULTICALL3 } },
    })
  const url = rpcOverride || preset?.defaultRpc
  if (!url) throw new Error(`No RPC URL for chain ${chainId} — provide one`)
  return createPublicClient({
    chain,
    transport: http(url, { batch: true, timeout: 30_000 }),
    batch: { multicall: { wait: 30 } },
  })
}

export function explorerAddressUrl(chain: Chain | undefined, address: string): string | undefined {
  const base = chain?.blockExplorers?.default?.url
  return base ? `${base}/address/${address}` : undefined
}
