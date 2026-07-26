import type { PublicClient } from 'viem'
import { safeAbi, timelockAbi } from '../aave/abis'

export type ContractKind = 'eoa' | 'safe' | 'timelock' | 'contract' | 'unknown'

export interface AddressClassification {
  address: `0x${string}`
  kind: ContractKind
  safeThreshold?: number
  safeOwnerCount?: number
  timelockMinDelay?: bigint
}

export async function classifyAddress(
  client: PublicClient,
  address: `0x${string}`,
): Promise<AddressClassification> {
  try {
    const code = await client.getCode({ address })
    if (!code || code === '0x') return { address, kind: 'eoa' }

    const [threshold, owners, minDelay] = await Promise.all([
      client.readContract({ address, abi: safeAbi, functionName: 'getThreshold' }).catch(() => undefined),
      client.readContract({ address, abi: safeAbi, functionName: 'getOwners' }).catch(() => undefined),
      client.readContract({ address, abi: timelockAbi, functionName: 'getMinDelay' }).catch(() => undefined),
    ])

    if (threshold !== undefined && owners !== undefined) {
      return {
        address,
        kind: 'safe',
        safeThreshold: Number(threshold),
        safeOwnerCount: owners.length,
      }
    }
    if (minDelay !== undefined) {
      return { address, kind: 'timelock', timelockMinDelay: minDelay }
    }
    return { address, kind: 'contract' }
  } catch {
    return { address, kind: 'unknown' }
  }
}
