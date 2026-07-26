import type { AssetSnapshot, MarketSnapshot } from '../aave/types'
import { bytecodeHasSelector, SELECTORS } from '../evm/selectors'
import type { TokenRegistryEntry } from '../registry/schema'
import { check, type CheckResult, type Evidence } from './types'

export function provenanceChecks(
  snap: AssetSnapshot,
  _market: MarketSnapshot,
  registry?: TokenRegistryEntry,
): CheckResult[] {
  const results: CheckResult[] = []
  const symbol = snap.symbol ?? '?'

  // SUP-01 — asset recognized
  results.push(check('SUP-01', 'Asset in curated registry', 'provenance', 1,
    registry ? 'pass' : 'warn',
    registry
      ? `${symbol} is a known asset (${registry.riskTier}, ${registry.provenance})`
      : `${symbol} is not in the curated registry — provenance metadata unavailable, scored conservatively`,
    registry ? [{ label: 'Risk tier', value: registry.riskTier }, { label: 'Provenance', value: registry.provenance }] : []))

  // SUP-02 — bridge verifier model
  if (!registry) {
    results.push(check('SUP-02', 'Bridge verifier model', 'provenance', 3, 'unknown',
      'Unknown token — bridge provenance cannot be assessed', [], true))
  } else if (registry.provenance === 'native') {
    results.push(check('SUP-02', 'Bridge verifier model', 'provenance', 3, 'pass',
      'Natively issued on this chain — no bridge in the mint path', [], true))
  } else if (registry.provenance === 'custodial-wrapped') {
    results.push(check('SUP-02', 'Bridge verifier model', 'provenance', 3, 'warn',
      'Custodially wrapped asset — backing depends on an off-chain custodian', [], true))
  } else {
    const model = registry.bridge?.verifierModel ?? 'unknown'
    const ev: Evidence[] = [
      { label: 'Bridge', value: registry.bridge?.name ?? 'unknown' },
      { label: 'Verifier model', value: model },
    ]
    if (model === 'canonical-rollup' || model === 'light-client') {
      results.push(check('SUP-02', 'Bridge verifier model', 'provenance', 3, 'pass',
        `Bridged via ${registry.bridge?.name} (${model}) — verification inherits strong security`, ev, true))
    } else if (model === 'optimistic' || model === 'mpc-committee') {
      results.push(check('SUP-02', 'Bridge verifier model', 'provenance', 3, 'warn',
        `Bridged via ${registry.bridge?.name} (${model}) — trust in an external committee/challenge process`, ev, true))
    } else if (model === 'single-verifier' || model === 'multisig') {
      results.push(check('SUP-02', 'Bridge verifier model', 'provenance', 3, 'fail',
        `Bridged via ${registry.bridge?.name} with a ${model} verification setup — a single compromised verifier can mint unbacked tokens (KelpDAO rsETH incident pattern)`, ev, true))
    } else {
      results.push(check('SUP-02', 'Bridge verifier model', 'provenance', 3, 'unknown',
        'Bridged asset with unknown verification model', ev, true))
    }
  }

  // SUP-03 — mint authority
  {
    const scanTarget = snap.contract.isProxy ? snap.contract.implBytecode : snap.contract.bytecode
    const mintable =
      bytecodeHasSelector(scanTarget, SELECTORS.mintAddressUint) ||
      bytecodeHasSelector(scanTarget, SELECTORS.mintUint)
    const auth = registry?.mintAuthority
    const ownerInfo = snap.contract.ownerInfo
    const ev: Evidence[] = []
    if (snap.contract.owner) ev.push({ label: 'Token owner()', value: `${snap.contract.owner} (${ownerInfo?.kind ?? 'unclassified'})`, address: snap.contract.owner })
    ev.push({ label: 'mint() selector in bytecode', value: mintable ? 'present' : 'not found (heuristic)' })
    if (auth) ev.push({ label: 'Registry mint authority', value: auth })

    if (auth === 'none') {
      results.push(check('SUP-03', 'Mint authority', 'provenance', 3, 'pass',
        'Fixed supply — no mint authority', ev, true))
    } else if (auth === 'permissionless-backed' || auth === 'bridge') {
      results.push(check('SUP-03', 'Mint authority', 'provenance', 3, 'pass',
        auth === 'bridge' ? 'Minting restricted to the bridge contract' : 'Minting is permissionless but requires backing deposits', ev, true))
    } else if (auth === 'issuer-multisig' || auth === 'issuer-custodian') {
      results.push(check('SUP-03', 'Mint authority', 'provenance', 3, 'warn',
        'Issuer (custodian/multisig) can mint — trust in the issuer required', ev, true))
    } else if (mintable) {
      if (ownerInfo?.kind === 'eoa') {
        results.push(check('SUP-03', 'Mint authority', 'provenance', 3, 'fail',
          'Token is mintable and owner() is an EOA — a single key can mint unbacked collateral', ev, true))
      } else if (ownerInfo?.kind === 'timelock' || (ownerInfo?.kind === 'safe' && (ownerInfo.safeThreshold ?? 0) >= 2)) {
        results.push(check('SUP-03', 'Mint authority', 'provenance', 3, 'pass',
          `Mintable, but mint authority is a ${ownerInfo.kind}${ownerInfo.kind === 'safe' ? ` (${ownerInfo.safeThreshold}/${ownerInfo.safeOwnerCount})` : ''}`, ev, true))
      } else {
        results.push(check('SUP-03', 'Mint authority', 'provenance', 3, 'warn',
          'Token is mintable; controlling authority could not be classified as timelock/multisig', ev, true))
      }
    } else {
      results.push(check('SUP-03', 'Mint authority', 'provenance', 3, registry ? 'pass' : 'unknown',
        registry ? 'No mint() selector found in bytecode' : 'No mint() found (heuristic) but token is unregistered — inconclusive', ev, true))
    }
  }

  // SUP-04 — proof of reserve
  if (registry?.provenance === 'native') {
    results.push(check('SUP-04', 'Proof of reserve', 'provenance', 2, 'skipped',
      'Native asset — no cross-chain/custodial backing to attest'))
  } else if (snap.porRound && snap.totalSupply !== undefined && snap.decimals !== undefined) {
    const reserves = snap.porRound.answer
    // normalize PoR answer to token decimals
    const scale = (v: bigint, from: number, to: number) =>
      from === to ? v : from > to ? v / 10n ** BigInt(from - to) : v * 10n ** BigInt(to - from)
    const reservesInTokenDec = scale(reserves, snap.porRound.decimals, snap.decimals)
    const ratio = snap.totalSupply === 0n ? 1 : Number((reservesInTokenDec * 10_000n) / snap.totalSupply) / 10_000
    const ev: Evidence[] = [
      { label: 'PoR reserves', value: reservesInTokenDec.toString(), raw: reserves.toString() },
      { label: 'Token total supply', value: snap.totalSupply.toString() },
      { label: 'Backing ratio', value: `${(ratio * 100).toFixed(2)}%` },
    ]
    if (ratio >= 0.99) {
      results.push(check('SUP-04', 'Proof of reserve', 'provenance', 2, 'pass',
        `Proof-of-Reserve attests ${(ratio * 100).toFixed(1)}% backing`, ev, true))
    } else {
      results.push(check('SUP-04', 'Proof of reserve', 'provenance', 2, 'fail',
        `Proof-of-Reserve shows reserves below supply (${(ratio * 100).toFixed(1)}%) — potentially unbacked`, ev, true))
    }
  } else if (registry) {
    results.push(check('SUP-04', 'Proof of reserve', 'provenance', 2, 'warn',
      'Bridged/custodial asset without an on-chain Proof-of-Reserve feed — backing not verifiable on-chain', [], true))
  } else {
    results.push(check('SUP-04', 'Proof of reserve', 'provenance', 2, 'unknown',
      'Unknown token — Proof-of-Reserve availability unknown', [], true))
  }

  // SUP-05 — Aave's share of token supply
  if (snap.data && snap.totalSupply !== undefined && snap.totalSupply > 0n) {
    const share = Number((snap.data.totalAToken * 10_000n) / snap.totalSupply) / 100
    const exotic = !registry || registry.riskTier === 'exotic'
    const ev: Evidence[] = [
      { label: 'Deposited in this market', value: snap.data.totalAToken.toString() },
      { label: 'Token supply on chain', value: snap.totalSupply.toString() },
      { label: 'Share', value: `${share.toFixed(1)}%` },
    ]
    let status: CheckResult['status'] = 'pass'
    if (share > 60) status = exotic ? 'fail' : 'warn'
    else if (share > 30) status = 'warn'
    results.push(check('SUP-05', 'Market concentration of token supply', 'provenance', 2, status,
      status === 'pass'
        ? `${share.toFixed(1)}% of the chain's supply sits in this market`
        : `${share.toFixed(1)}% of the chain's supply is deposited here — this market is a primary target for a mint exploit`, ev))
  } else {
    results.push(check('SUP-05', 'Market concentration of token supply', 'provenance', 2, 'unknown',
      'Supply data unavailable'))
  }

  // SUP-06 — audit posture
  const audit = registry?.audits?.level
  results.push(check('SUP-06', 'Audit posture', 'provenance', 1,
    audit === 'multiple-tier1' ? 'pass' : audit === 'audited' ? 'warn' : 'unknown',
    audit === 'multiple-tier1' ? 'Multiple tier-1 audits on record'
      : audit === 'audited' ? 'Audited, but not by multiple tier-1 firms'
      : 'No audit information in registry'))

  return results
}
