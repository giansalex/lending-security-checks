# Aave v3 Collateral Security Score

A client-side web UI that scans any Aave v3 market (official deployment **or fork**) over public RPC and computes a **security score per collateral asset**, with a per-category breakdown, on-chain evidence for every check, and critical-risk flags.

Motivated by the 2026 bridge-token collateral incidents:

- **KelpDAO rsETH (Apr 2026)** — a forged cross-chain message through a single-verifier bridge minted ~116.5k unbacked rsETH, which was deposited as Aave collateral to borrow ~$200M of WETH.
- **Aave v3 fork (Feb 2026)** — an `AaveOracle` deployment misconfiguration mapped USDC to the BTC/USD Chainlink aggregator, enabling near-zero-collateral borrowing.

Everything runs in the browser: read-only JSON-RPC calls, no wallet, no backend, no API keys.

## Usage

```bash
npm install
npm run dev        # local UI at http://localhost:5173
npm run build      # static build in dist/
npm test           # unit tests (scoring, feed matcher, config checks, selector scan)
npm run smoke      # headless scan of Aave v3 Ethereum Core, prints the scored table
npm run smoke -- 42161 0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb   # any market
```

In the UI: pick a chain (Ethereum, Arbitrum, Optimism, Base, Polygon, or a custom chain ID + RPC), pick an official market preset or paste any `PoolAddressesProvider` address, and scan. Rows sort worst-first; click a row for the full evidence trail. `Export JSON report` downloads the complete machine-readable report.

## Scoring model

Each asset gets checks in six weighted categories:

| Category | Weight | What it covers |
|---|---|---|
| Oracle | 25 | Feed resolvable, **feed identity matches the asset**, decimals, staleness, price cross-check vs reference, LST/LRT depeg-reflection model, plausibility bounds |
| Supply / bridge provenance | 20 | Bridged vs native, **bridge verifier model**, mint authority (bytecode scan + owner classification), Proof-of-Reserve, market's share of token supply, audit posture |
| Reserve configuration | 20 | LTV/LT sanity, liquidation bonus, **supply cap presence and effectiveness**, borrow cap, isolation mode for exotic collateral, eMode posture |
| Token contract | 15 | Proxy detection (EIP-1967/1167), **upgrade-controller quality** (EOA vs Safe vs timelock), pausability, blacklist, rebasing/fee-on-transfer |
| Governance / opsec | 10 | `PoolAddressesProvider` owner and ACL admin classification (official executor allowlist, timelock, Safe threshold, EOA), fork recognition |
| Liquidity | 10 | Utilization, supply-cap headroom, deposited notional vs liquidation feasibility |

Per check: `pass` = 1.0, `warn` = 0.5, `unknown` = 0.25, `fail` = 0 (weighted within the category; `skipped` checks are excluded). Category scores combine by the weights above.

**Critical flags cap the overall score** regardless of the weighted average: one critical failure caps at 25 (grade D), two or more at 10 (grade F). Critical-capable checks include oracle mis-wiring (ORC-02), price divergence (ORC-05), single-verifier bridges (SUP-02), EOA mint authority (SUP-03), failing Proof-of-Reserve (SUP-04), missing supply caps on bridged/exotic collateral (CFG-04), EOA proxy admins (TOK-02), and EOA market owners (GOV-01/02).

Grades: A ≥ 90, B ≥ 75, C ≥ 60, D ≥ 25, F < 25.

### Data sources

1. **On-chain reads** (viem + Multicall3 batching): pool/oracle/data-provider wiring, reserve configs and caps, aggregator `description()`/`decimals()`/`latestRoundData()`, EIP-1967 slots, bytecode selector scans, Safe/timelock probes.
2. **Curated registry** (`src/lib/registry/tokens.json`): bridge type and verifier model, mint authority, peg, oracle model, Proof-of-Reserve feeds, audit posture for ~30 well-known tokens. **Unknown tokens are scored conservatively** — missing provenance data degrades to `unknown`/`warn`, and unregistered collateral outside isolation mode fails CFG-07.

Heuristics have limits: the bytecode selector scan can miss non-standard dispatchers, `owner()` is a proxy for mint authority on role-based tokens, and the registry is a snapshot that needs maintenance. Scores are a triage signal, not an audit.

## Architecture

```
src/lib/          pure TypeScript, React-free (unit-testable without RPC mocks)
  chains.ts       chain presets + viem client factory (multicall batching)
  aave/           minimal ABIs, official market presets, snapshot fetching (all RPC I/O)
  evm/            EIP-1967 slots, PUSH4 selector scan, EOA/Safe/timelock classifier
  registry/       curated token metadata (JSON) + schema
  checks/         one module per category → CheckResult[] (pure functions over snapshots)
  scoring/        weights, aggregation, critical-flag caps, grades
  export/         BigInt-safe JSON report
src/hooks/        useScan orchestration
src/components/   dashboard table, slide-over detail, evidence rows
scripts/smoke.ts  headless end-to-end scan (tsx)
```

## Future work

Explorer-based contract age, aToken holder concentration (needs an indexer), DEX-depth liquidation feasibility (DeFiLlama), historical oracle deviation tracking, L1↔L2 supply reconciliation for bridged tokens.
