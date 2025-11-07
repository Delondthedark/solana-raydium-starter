import { PublicKey } from '@solana/web3.js'
import { TOKEN_PROGRAM_ID, NATIVE_MINT } from '@solana/spl-token'
import { USDC_MINT, WSOL_MINT } from './presets.js'

const SOL_MINT = NATIVE_MINT.toBase58()

function sumByMint(parsedAccounts) {
  const out = new Map()
  for (const a of parsedAccounts || []) {
    try {
      const info = a?.account?.data?.parsed?.info
      const mint = info?.mint
      const tok = info?.tokenAmount
      if (!mint || !tok) continue
      const ui = Number(tok.uiAmountString ?? tok.uiAmount ?? 0) || 0
      out.set(mint, (out.get(mint) || 0) + ui)
    } catch {}
  }
  return out
}

function buildWatchMints(state, cfg) {
  const set = new Set([
    USDC_MINT,
    state?.cfg?.INPUT_MINT,
    state?.cfg?.OUTPUT_MINT,
    ...(Array.isArray(cfg?.WATCH_MINTS) ? cfg.WATCH_MINTS : []),
  ])
  set.delete(undefined)
  set.delete(null)
  // never include SOL/WSOL in token table (we show native SOL alone)
  set.delete(SOL_MINT)
  set.delete(WSOL_MINT)
  return Array.from(set)
}

export async function getBalancesNow(state, cfg) {
  const connection = state.connection
  const owner = state.keypair?.publicKey || new PublicKey(state.pubkey)

  // 1) Native SOL
  let sol = 0
  try {
    const lamports = await connection.getBalance(owner, 'confirmed')
    sol = lamports / 1e9
  } catch {}

  // 2) SPL tokens
  let parsed
  try {
    const resp = await connection.getParsedTokenAccountsByOwner(
      owner,
      { programId: TOKEN_PROGRAM_ID },
      'confirmed'
    )
    parsed = resp?.value || []
  } catch {
    parsed = []
  }

  const sums = sumByMint(parsed)

  // Track WSOL separately for trade logic
  const wsol = Number(sums.get(WSOL_MINT) || 0)

  // Top-level USDC
  const usdc = Number(sums.get(USDC_MINT) || 0)

  // Other tokens (exclude SOL/WSOL/USDC)
  const tokens = {}
  for (const [mint, amount] of sums.entries()) {
    if (mint === USDC_MINT || mint === WSOL_MINT || mint === SOL_MINT) continue
    tokens[mint] = { amount }
  }

  // Ensure watch mints exist with 0 default (e.g., MSG)
  for (const mint of buildWatchMints(state, cfg)) {
    if (!tokens[mint]) tokens[mint] = { amount: 0 }
  }

  return {
    updatedAt: new Date().toISOString(),
    sol,
    wsol,            // <— NEW: for logic only
    usdc,
    tokens
  }
}

export function startBalancePoller(state, cfg, log, intervalMs = 30_000) {
  let ticking = false
  async function tick() {
    if (ticking) return
    ticking = true
    try {
      state.balances = await getBalancesNow(state, cfg)
    } catch (e) {
      log?.warn?.('balance poll failed', { err: e?.message || String(e) })
    } finally {
      ticking = false
      setTimeout(tick, intervalMs)
    }
  }
  tick()
  return { stop: () => (ticking = false) }
}
