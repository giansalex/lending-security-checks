import type { AssetSnapshot, MarketSnapshot } from '../aave/types'
import { bytecodeHasSelector, SELECTORS } from '../evm/selectors'
import type { TokenRegistryEntry } from '../registry/schema'
import { check, type CheckResult, type Evidence } from './types'

export function tokenChecks(
  snap: AssetSnapshot,
  _market: MarketSnapshot,
  registry?: TokenRegistryEntry,
): CheckResult[] {
  const results: CheckResult[] = []
  const c = snap.contract

  // TOK-01 — upgradeability
  if (c.bytecode === undefined) {
    results.push(check('TOK-01', 'Upgradeability', 'token', 2, 'unknown', 'Could not read token bytecode'))
  } else if (c.isProxy) {
    const ev: Evidence[] = []
    if (c.implementation) ev.push({ label: 'Implementation', value: c.implementation, address: c.implementation })
    results.push(check('TOK-01', 'Upgradeability', 'token', 2, 'warn',
      c.isMinimalProxy ? 'Token is an EIP-1167 minimal proxy' : 'Token is an upgradeable proxy — behavior can change post-listing', ev))
  } else {
    results.push(check('TOK-01', 'Upgradeability', 'token', 2, 'pass', 'Token contract is not a proxy (immutable code)'))
  }

  // TOK-02 — proxy admin quality
  if (!c.isProxy) {
    results.push(check('TOK-02', 'Proxy admin quality', 'token', 3, 'skipped', 'Not a proxy'))
  } else if (!c.adminController) {
    results.push(check('TOK-02', 'Proxy admin quality', 'token', 3, 'unknown',
      'Proxy admin could not be resolved (non-EIP-1967 admin slot or UUPS)', [], true))
  } else {
    const a = c.adminController
    const ev: Evidence[] = [{ label: 'Upgrade controller', value: `${a.address} (${a.kind})`, address: a.address }]
    if (a.kind === 'timelock') {
      ev.push({ label: 'Timelock min delay', value: `${a.timelockMinDelay ?? 0n}s` })
      results.push(check('TOK-02', 'Proxy admin quality', 'token', 3, 'pass', 'Upgrades gated by a timelock', ev, true))
    } else if (a.kind === 'safe' && (a.safeThreshold ?? 0) >= 2) {
      results.push(check('TOK-02', 'Proxy admin quality', 'token', 3, 'pass',
        `Upgrades controlled by a ${a.safeThreshold}/${a.safeOwnerCount} Safe`, ev, true))
    } else if (a.kind === 'safe') {
      results.push(check('TOK-02', 'Proxy admin quality', 'token', 3, 'warn',
        `Upgrades controlled by a 1/${a.safeOwnerCount} Safe — single-signer control`, ev, true))
    } else if (a.kind === 'eoa') {
      results.push(check('TOK-02', 'Proxy admin quality', 'token', 3, 'fail',
        'A single EOA can upgrade this collateral token at will', ev, true))
    } else {
      results.push(check('TOK-02', 'Proxy admin quality', 'token', 3, 'warn',
        'Upgrade controller is a contract of unknown kind', ev, true))
    }
  }

  const scanTarget = c.isProxy ? c.implBytecode : c.bytecode

  // TOK-03 — pausability
  {
    const flagged = registry?.behaviorFlags?.includes('pausable')
    const detected = bytecodeHasSelector(scanTarget, SELECTORS.paused)
    const present = flagged || detected
    results.push(check('TOK-03', 'Pausable transfers', 'token', 1, present ? 'warn' : scanTarget ? 'pass' : 'unknown',
      present
        ? 'Token transfers can be paused — liquidations could be blocked mid-crisis'
        : scanTarget ? 'No pause mechanism detected' : 'Bytecode unavailable for scan',
      present ? [{ label: 'Source', value: flagged ? 'registry' : 'bytecode selector scan' }] : []))
  }

  // TOK-04 — blacklist/freeze
  {
    const flagged = registry?.behaviorFlags?.includes('blacklist')
    const detected =
      bytecodeHasSelector(scanTarget, SELECTORS.isBlacklisted) ||
      bytecodeHasSelector(scanTarget, SELECTORS.isFrozen) ||
      bytecodeHasSelector(scanTarget, SELECTORS.getBlacklistStatus)
    const present = flagged || detected
    results.push(check('TOK-04', 'Blacklist / freeze capability', 'token', 1, present ? 'warn' : scanTarget ? 'pass' : 'unknown',
      present
        ? 'Issuer can freeze/blacklist addresses (standard for fiat-backed stables; can trap collateral)'
        : scanTarget ? 'No blacklist mechanism detected' : 'Bytecode unavailable for scan'))
  }

  // TOK-05 — non-standard transfer semantics
  {
    const flags = registry?.behaviorFlags ?? []
    if (flags.includes('rebasing')) {
      results.push(check('TOK-05', 'Transfer semantics', 'token', 2, 'fail',
        'Rebasing token used directly as collateral — balance drift breaks aToken accounting'))
    } else if (flags.includes('fee-on-transfer')) {
      results.push(check('TOK-05', 'Transfer semantics', 'token', 2, 'warn',
        'Fee-on-transfer token — received amounts differ from sent amounts'))
    } else if (registry) {
      results.push(check('TOK-05', 'Transfer semantics', 'token', 2, 'pass', 'Standard ERC-20 transfer semantics'))
    } else {
      results.push(check('TOK-05', 'Transfer semantics', 'token', 2, 'unknown',
        'Unknown token — rebasing/fee-on-transfer behavior not verifiable from bytecode'))
    }
  }

  return results
}
