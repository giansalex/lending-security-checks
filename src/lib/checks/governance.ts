import type { MarketSnapshot } from '../aave/types'
import type { AddressClassification } from '../evm/contractKind'
import { findOfficialMarket, OFFICIAL_GOVERNANCE_ADDRESSES } from '../aave/markets'
import { check, type CheckResult, type Evidence } from './types'

function classifyGovernanceHolder(
  id: string,
  title: string,
  weight: number,
  holder: `0x${string}` | undefined,
  info: AddressClassification | undefined,
  chainId: number,
  role: string,
): CheckResult {
  if (!holder) {
    return check(id, title, 'governance', weight, 'unknown', `${role} could not be read`, [], true)
  }
  const ev: Evidence[] = [{ label: role, value: `${holder} (${info?.kind ?? 'unclassified'})`, address: holder }]
  const official = OFFICIAL_GOVERNANCE_ADDRESSES[chainId]?.some((a) => a.toLowerCase() === holder.toLowerCase())
  if (official) {
    return check(id, title, 'governance', weight, 'pass', `${role} is an official Aave governance executor`, ev, true)
  }
  if (!info) {
    return check(id, title, 'governance', weight, 'unknown', `${role} could not be classified`, ev, true)
  }
  switch (info.kind) {
    case 'timelock':
      return check(id, title, 'governance', weight, 'pass', `${role} is a timelock (min delay ${info.timelockMinDelay ?? 0n}s)`, ev, true)
    case 'safe':
      return (info.safeThreshold ?? 0) >= 2
        ? check(id, title, 'governance', weight, 'pass', `${role} is a ${info.safeThreshold}/${info.safeOwnerCount} Safe`, ev, true)
        : check(id, title, 'governance', weight, 'warn', `${role} is a 1/${info.safeOwnerCount} Safe — single-signer control`, ev, true)
    case 'eoa':
      return check(id, title, 'governance', weight, 'fail',
        `${role} is an EOA — a single key can replace the oracle and pool logic (fork rug vector)`, ev, true)
    default:
      return check(id, title, 'governance', weight, 'warn', `${role} is a contract of unknown kind`, ev, true)
  }
}

export function governanceChecks(market: MarketSnapshot): CheckResult[] {
  const results: CheckResult[] = []

  results.push(classifyGovernanceHolder('GOV-01', 'Market owner', 3,
    market.providerOwner, market.providerOwnerInfo, market.chainId, 'PoolAddressesProvider owner'))

  results.push(classifyGovernanceHolder('GOV-02', 'ACL admin', 2,
    market.aclAdmin, market.aclAdminInfo, market.chainId, 'ACL admin'))

  const official = findOfficialMarket(market.chainId, market.addressesProvider)
  results.push(check('GOV-03', 'Deployment recognition', 'governance', 1,
    official ? 'pass' : 'warn',
    official
      ? `Recognized official deployment: ${official.name}`
      : 'Unrecognized deployment — you are scanning a fork or unlisted market; governance checks above carry the weight',
    [{ label: 'PoolAddressesProvider', value: market.addressesProvider, address: market.addressesProvider }]))

  return results
}
