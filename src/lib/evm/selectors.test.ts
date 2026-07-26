import { describe, expect, it } from 'vitest'
import { bytecodeHasSelector, SELECTORS } from './selectors'

// Simulated dispatcher fragments: PUSH4 <selector> EQ ... as solc emits
const mintableBytecode =
  '0x6080604052348015600e575f5ffd5b50600436106030575f3560e01c806340c10f19146034578063fe575a8714604c575b5f5ffd5b'
const cleanBytecode =
  '0x6080604052348015600e575f5ffd5b50600436106030575f3560e01c8063a9059cbb146034578063095ea7b314604c575b5f5ffd5b'

describe('bytecodeHasSelector', () => {
  it('finds mint(address,uint256) in a dispatcher', () => {
    expect(bytecodeHasSelector(mintableBytecode, SELECTORS.mintAddressUint)).toBe(true)
  })

  it('finds isBlacklisted(address)', () => {
    expect(bytecodeHasSelector(mintableBytecode, SELECTORS.isBlacklisted)).toBe(true)
  })

  it('does not find mint in a transfer/approve-only dispatcher', () => {
    expect(bytecodeHasSelector(cleanBytecode, SELECTORS.mintAddressUint)).toBe(false)
    expect(bytecodeHasSelector(cleanBytecode, SELECTORS.paused)).toBe(false)
  })

  it('handles undefined bytecode', () => {
    expect(bytecodeHasSelector(undefined, SELECTORS.mintAddressUint)).toBe(false)
  })
})
