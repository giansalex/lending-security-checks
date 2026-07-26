/**
 * Headless end-to-end smoke test: scans a real Aave v3 market over public RPC
 * and prints the scored table. Exits non-zero on failure.
 *
 *   npm run smoke                          # Aave v3 Ethereum Core
 *   npm run smoke -- <chainId> <provider>  # any market
 */
import { scanMarket } from '../src/lib/scan'

const chainId = Number(process.argv[2] ?? '1')
const provider = (process.argv[3] ?? '0x2f39d218133AFaB8F2B819B1066c7E434Ad94E9e') as `0x${string}`

async function main() {
  console.log(`Scanning chain ${chainId} market ${provider}...`)
  const report = await scanMarket(chainId, provider, process.env.RPC_URL, (p) => {
    if (p.phase === 'assets') process.stdout.write(`\r  reserves fetched: ${p.done}/${p.total} `)
  })
  console.log('\n')
  console.log(`Market: ${report.marketId ?? '(no marketId)'}  pool=${report.pool}`)
  console.log(`Scanned at ${report.scannedAt}, ${report.assets.length} reserves\n`)

  const rows = report.assets.map((a) => ({
    symbol: a.symbol,
    score: a.overall,
    raw: a.rawScore,
    grade: a.grade,
    flags: a.criticalFlags.map((f) => f.checkId).join(',') || '-',
    price: a.priceUsd === null ? '-' : `$${a.priceUsd.toFixed(2)}`,
    errors: a.fetchErrors.length,
  }))
  console.table(rows)

  const marketGov = report.marketChecks.map((c) => `  ${c.id} [${c.status}] ${c.summary}`).join('\n')
  console.log(`Market-level governance:\n${marketGov}`)

  if (report.assets.length === 0) {
    console.error('SMOKE FAIL: no reserves found')
    process.exit(1)
  }
  console.log('\nSMOKE OK')
}

main().catch((e) => {
  console.error('SMOKE FAIL:', e)
  process.exit(1)
})
