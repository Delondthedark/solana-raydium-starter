export const WSOL_MINT = 'So11111111111111111111111111111111111111112'
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const MSG_MINT  = '9JBTYCisBMn78W9SJLk4ZUx2xCj2y97ZifL24WStHUqt'

export const PRESETS = {
  // Market: SOL/USDC
  'SOL/USDC': {
    buy:  { AMOUNT_INPUT: 50,   SLIPPAGE_BPS: 40, POLL_SEC: 20, PRICE_MIN: 0.0039, PRICE_MAX: 0.0048, UNIT: 'SOL/USDC' }, // spend USDC
    sell: { AMOUNT_INPUT: 0.02, SLIPPAGE_BPS: 40, POLL_SEC: 20, PRICE_MIN: 220,    PRICE_MAX: 280,    UNIT: 'USDC/SOL' }, // spend SOL
    pair: { base: WSOL_MINT, quote: USDC_MINT }
  },
  // Market: MSG/USDC
  'MSG/USDC': {
    buy:  { AMOUNT_INPUT: 50, SLIPPAGE_BPS: 60, POLL_SEC: 20, PRICE_MIN: undefined, PRICE_MAX: undefined, UNIT: 'MSG/USDC' },
    sell: { AMOUNT_INPUT: 50_000, SLIPPAGE_BPS: 80, POLL_SEC: 20, PRICE_MIN: undefined, PRICE_MAX: undefined, UNIT: 'USDC/MSG' },
    pair: { base: MSG_MINT, quote: USDC_MINT }
  }
}

export function inferMarket(inputMint, outputMint) {
  const k = (a,b)=>`${a}/${b}`
  const set = new Set([k(WSOL_MINT,USDC_MINT), k(MSG_MINT,USDC_MINT), k(USDC_MINT,WSOL_MINT), k(USDC_MINT,MSG_MINT)])
  const key = `${inputMint}/${outputMint}`
  if (!set.has(key)) {
    // normalize to BASE/USDC market key
    if (outputMint === USDC_MINT) return `${inputMint}/USDC`
    if (inputMint  === USDC_MINT) return `${outputMint}/USDC`
  }
  // already aligned
  if (outputMint === USDC_MINT) return `${inputMint}/USDC`
  return `${outputMint}/USDC`
}

export function applyPresetToState(state, side) {
  const market = inferMarket(state.cfg.INPUT_MINT, state.cfg.OUTPUT_MINT)
  const m = PRESETS[market]
  if (!m) return
  const p = m[side]
  state.cfg.SIDE = side
  state.cfg.AMOUNT_INPUT = p.AMOUNT_INPUT
  state.cfg.SLIPPAGE_BPS = p.SLIPPAGE_BPS
  state.cfg.POLL_SEC     = p.POLL_SEC
  state.cfg.PRICE_MIN    = p.PRICE_MIN
  state.cfg.PRICE_MAX    = p.PRICE_MAX
  state.priceGuards = { unit: p.UNIT, min: p.PRICE_MIN, max: p.PRICE_MAX }
  state.preset = { name: `${market} • ${side}`, values: p }
}
