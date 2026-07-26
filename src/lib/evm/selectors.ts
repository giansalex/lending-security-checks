// Known 4-byte selectors we scan deployed bytecode for.
// Heuristic: solc dispatchers embed selectors as PUSH4 (0x63 xx xx xx xx).
// False negatives are possible (unusual dispatch); the registry takes precedence.
export const SELECTORS = {
  mintAddressUint: '40c10f19', // mint(address,uint256)
  mintUint: 'a0712d68', // mint(uint256)
  paused: '5c975abb', // paused()
  isBlacklisted: 'fe575a87', // isBlacklisted(address)
  isFrozen: 'e5839836', // isFrozen(address)
  getBlacklistStatus: '59bf1abe', // getBlackListStatus(address) (USDT)
} as const

export function bytecodeHasSelector(bytecode: string | undefined, selector: string): boolean {
  if (!bytecode) return false
  const code = bytecode.toLowerCase().replace(/^0x/, '')
  const sel = selector.toLowerCase().replace(/^0x/, '')
  return code.includes(`63${sel}`)
}
