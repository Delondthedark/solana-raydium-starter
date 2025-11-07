// bot/src/lib/tradeApi.js
import {
  VersionedTransaction,
  Transaction,
  PublicKey,
  sendAndConfirmTransaction,
} from '@solana/web3.js'
import {
  getAssociatedTokenAddressSync,
  NATIVE_MINT,
} from '@solana/spl-token'
import sdk from '@raydium-io/raydium-sdk-v2'
import { USDC_MINT, WSOL_MINT } from './presets.js'

const { API_URLS } = sdk
const SOL_MINT = NATIVE_MINT.toBase58()

// ---------------- helpers ----------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function getJson(url, retries = 2) {
  for (let a = 0; ; a++) {
    const res = await fetch(url, { headers: { accept: 'application/json' } })
    if (res.ok) return res.json()
    if ((res.status === 429 || res.status >= 500) && a < retries) {
      await sleep(500 * 2 ** a); continue
    }
    throw new Error(`HTTP ${res.status}: ${await res.text()}`)
  }
}
async function postJson(url, body, retries = 1) {
  for (let a = 0; ; a++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) return res.json()
    if ((res.status === 429 || res.status >= 500) && a < retries) {
      await sleep(500 * 2 ** a); continue
    }
    throw new Error(`HTTP ${res.status}: ${await res.text()}`)
  }
}

// very small decimals helper (accurate for SOL/USDC; others default to 9)
const dec = (m) => (m === USDC_MINT ? 6 : 9)
const toRaw = (x, d) => {
  const [i, f = ''] = String(x).split('.')
  return BigInt((i || '0') + (f + '0'.repeat(d)).slice(0, d))
}
const fromRaw = (n, d) => Number(n) / 10 ** d

function usdcPerSol({ inMint, outMint, inRaw, outRaw }) {
  const inIsSol  = inMint === WSOL_MINT || inMint === SOL_MINT
  const outIsSol = outMint === WSOL_MINT || outMint === SOL_MINT
  if (inIsSol && outMint === USDC_MINT) return fromRaw(outRaw, 6) / fromRaw(inRaw, 9)
  if (outIsSol && inMint === USDC_MINT) return fromRaw(inRaw, 6) / fromRaw(outRaw, 9)
  // generic ratio (not used for SOL/USDC guarding)
  return fromRaw(outRaw, dec(outMint)) / fromRaw(inRaw, dec(inMint))
}

// Try to build with a few CU fees; if empty, flip txVersion and try again.
async function tryBuildSwap({ quote, wallet, txVersion, wrapSol, unwrapSol, inputAccount, outputAccount, log }) {
  const fees = [
    Number.isFinite(+process.env.PRIORITY_FEE_MICROLAMPORTS) ? +process.env.PRIORITY_FEE_MICROLAMPORTS : 3000,
    5000, 10000, 30000, 50000
  ]
  const versions = txVersion === 'V0' ? ['V0', 'V1'] : ['V1', 'V0']

  for (const v of versions) {
    for (const cu of fees) {
      const body = {
        computeUnitPriceMicroLamports: cu,
        swapResponse: quote,
        txVersion: v,
        wallet,
        wrapSol,
        unwrapSol,
        inputAccount:  inputAccount  ? inputAccount.toBase58()  : undefined,
        outputAccount: outputAccount ? outputAccount.toBase58() : undefined,
      }
      const res = await postJson(`${API_URLS.SWAP_HOST}/transaction/swap-base-in`, body).catch((e) => {
        log?.warn?.('builder post failed', { v, cu, err: e?.message || String(e) }); return null
      })
      const items = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : [])
      if (items.length) return { items, vUsed: v, cuUsed: cu }
      const msg = res?.msg || 'builder empty'
      log?.warn?.('builder returned empty bundle', { version: v, fee: cu, msg })
    }
  }
  return { items: [], vUsed: versions[0], cuUsed: fees[0] }
}

// ---------------- executor ----------------
export function makeTradeExecutor(state, cfg, log) {
  let running = false

  async function attemptOnce() {
    const side = state.cfg.SIDE

    // swap-base-in spends inputMint
    const inputMint  = side === 'sell' ? cfg.INPUT_MINT  : cfg.OUTPUT_MINT
    const outputMint = side === 'sell' ? cfg.OUTPUT_MINT : cfg.INPUT_MINT

    const inDec  = dec(inputMint)
    const outDec = dec(outputMint)
    const amountRaw = toRaw(state.cfg.AMOUNT_INPUT, inDec)

    const owner = state.keypair.publicKey

    // ✅ Correct & simple SOL handling
    const wrapSol   = (inputMint  === SOL_MINT)         // wrap only if input is native SOL
    const unwrapSol = (outputMint === SOL_MINT)         // unwrap only if output is native SOL

    // Use ATAs only when we’re not wrapping/unwrapping that side
    const inputAccount = wrapSol
      ? undefined
      : (inputMint === WSOL_MINT || inputMint === SOL_MINT)
          ? getAssociatedTokenAddressSync(new PublicKey(WSOL_MINT), owner)
          : getAssociatedTokenAddressSync(new PublicKey(inputMint), owner)

    const outputAccount = unwrapSol
      ? undefined
      : (outputMint === WSOL_MINT || outputMint === SOL_MINT)
          ? getAssociatedTokenAddressSync(new PublicKey(WSOL_MINT), owner)
          : getAssociatedTokenAddressSync(new PublicKey(outputMint), owner)

    // 1) Quote (normalize SOL->WSOL for routing only)
    const qUrl =
      `${API_URLS.SWAP_HOST}/compute/swap-base-in` +
      `?inputMint=${inputMint  === SOL_MINT ? WSOL_MINT : inputMint}` +
      `&outputMint=${outputMint === SOL_MINT ? WSOL_MINT : outputMint}` +
      `&amount=${amountRaw.toString()}` +
      `&slippageBps=${state.cfg.SLIPPAGE_BPS}` +
      `&txVersion=${state.cfg.TX_VERSION}`

    const quote = await getJson(qUrl)
    const qData = quote?.data ?? quote
    const outRaw = BigInt(qData?.outputAmount ?? qData?.otherAmountThreshold ?? 0n)
    if (outRaw <= 0n) {
      state.last = { ts: new Date().toISOString(), price: null, sig: null, error: 'no route', quoteOut: null }
      log.info('skip: no route/liquidity')
      return
    }

    // 2) Price guard (only for SOL/USDC)
    const price = usdcPerSol({ inMint: inputMint, outMint: outputMint, inRaw: amountRaw, outRaw })
    const guardable =
      ((inputMint === USDC_MINT && (outputMint === WSOL_MINT || outputMint === SOL_MINT)) ||
       (outputMint === USDC_MINT && (inputMint === WSOL_MINT || inputMint === SOL_MINT)))
    if (guardable) {
      const { PRICE_MIN, PRICE_MAX } = state.cfg
      if ((PRICE_MIN !== undefined && price < PRICE_MIN) ||
          (PRICE_MAX !== undefined && price > PRICE_MAX)) {
        state.last = {
          ts: new Date().toISOString(),
          price,
          sig: null,
          error: 'price outside guard',
          quoteOut: Number(fromRaw(outRaw, outDec).toFixed?.(6) ?? 0),
        }
        log.info('skip: price outside guard', { price, min: PRICE_MIN, max: PRICE_MAX })
        return
      }
    }

    // 3) Build with fee/version fallback
    const { items, vUsed, cuUsed } = await tryBuildSwap({
      quote,
      wallet: state.pubkey,
      txVersion: state.cfg.TX_VERSION,
      wrapSol,
      unwrapSol,
      inputAccount,
      outputAccount,
      log,
    })
    if (!items.length) {
      state.last = {
        ts: new Date().toISOString(),
        price,
        sig: null,
        error: 'builder empty',
        quoteOut: Number(fromRaw(outRaw, outDec).toFixed(6)),
      }
      log.warn('builder exhausted, sim {} {}', {})
      // still record a simulated sample so the UI moves
      state.trades.unshift({
        ts: new Date().toISOString(),
        side,
        amountIn: state.cfg.AMOUNT_INPUT,
        amountOut: Number(fromRaw(outRaw, outDec).toFixed(6)),
        price: Number(price.toFixed(6)),
        simulated: true,
      })
      if (state.trades.length > 2000) state.trades.pop()
      return
    }

    const txBufs = items.map(({ transaction }) => Buffer.from(transaction, 'base64'))
    const txs = txBufs.map((b) => (vUsed === 'V0' ? VersionedTransaction.deserialize(b) : Transaction.from(b)))

    // 4) Send (or simulate)
    if (state.dryRun) {
      log.info('simulated trade', { price: Number(price.toFixed(6)) })
      state.trades.unshift({
        ts: new Date().toISOString(),
        side,
        amountIn: state.cfg.AMOUNT_INPUT,
        amountOut: Number(fromRaw(outRaw, outDec).toFixed(6)),
        price: Number(price.toFixed(6)),
        simulated: true,
      })
      if (state.trades.length > 2000) state.trades.pop()
      return
    }

    const { blockhash, lastValidBlockHeight } =
      await state.connection.getLatestBlockhash('confirmed')

    let firstSig = null
    if (vUsed === 'V0') {
      for (const tx of txs) {
        tx.message.recentBlockhash = blockhash
        tx.sign([state.keypair])
        const sig = await state.connection.sendTransaction(tx, {
          skipPreflight: true,
          maxRetries: 10,
        })
        if (!firstSig) firstSig = sig
      }
      await state.connection.confirmTransaction(
        { blockhash, lastValidBlockHeight, signature: firstSig },
        'confirmed'
      )
    } else {
      for (const tx of txs) {
        tx.recentBlockhash = blockhash
        tx.sign(state.keypair)
        const sig = await sendAndConfirmTransaction(
          state.connection,
          tx,
          [state.keypair],
          { skipPreflight: true }
        )
        if (!firstSig) firstSig = sig
      }
    }

    const outUi = Number(fromRaw(outRaw, outDec).toFixed(6))
    const rec = {
      ts: new Date().toISOString(),
      side,
      amountIn: state.cfg.AMOUNT_INPUT,
      amountOut: outUi,
      price: Number(price.toFixed(6)),
      sig: firstSig,
    }

    state.last = { ts: rec.ts, price: rec.price, sig: firstSig, error: null, quoteOut: outUi }
    state.trades.unshift(rec)
    if (state.trades.length > 2000) state.trades.pop()
    state.totals.trades += 1
    state.totals.volumeIn += rec.amountIn
    state.totals.volumeOut += rec.amountOut
    log.info('trade ok', { sig: firstSig, price: rec.price, cuUsed, vUsed })
  }

  function loop() {
    if (state.paused) return setTimeout(loop, state.cfg.POLL_SEC * 1000)
    if (running)     return setTimeout(loop, state.cfg.POLL_SEC * 1000)
    running = true
    attemptOnce()
      .catch((e) => {
        state.last = {
          ts: new Date().toISOString(),
          price: null,
          sig: null,
          error: e?.message || String(e),
          quoteOut: null,
        }
        log.error('send failed', { err: e?.message || String(e) })
      })
      .finally(() => {
        running = false
        setTimeout(loop, state.cfg.POLL_SEC * 1000)
      })
  }

  return { start: () => loop() }
}
