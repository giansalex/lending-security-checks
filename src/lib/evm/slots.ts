// EIP-1967 storage slots
export const IMPLEMENTATION_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc' as const
export const ADMIN_SLOT = '0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103' as const
export const BEACON_SLOT = '0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50' as const

export function slotToAddress(slotValue: `0x${string}` | undefined): `0x${string}` | undefined {
  if (!slotValue) return undefined
  const hex = slotValue.replace(/^0x/, '').padStart(64, '0')
  const addr = `0x${hex.slice(24)}` as `0x${string}`
  if (/^0x0{40}$/.test(addr)) return undefined
  return addr
}

// EIP-1167 minimal proxy runtime bytecode prefix
export function isMinimalProxy(bytecode: string | undefined): boolean {
  if (!bytecode) return false
  return bytecode.toLowerCase().startsWith('0x363d3d373d3d3d363d73')
}
