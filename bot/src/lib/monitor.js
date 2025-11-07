import http from 'http'
import { PRESETS, applyPresetToState, inferMarket, USDC_MINT } from './presets.js'
import { getBalancesNow } from './balances.js'

function json(res, obj, code=200){
  res.statusCode = code
  res.setHeader('Content-Type','application/json')
  res.end(JSON.stringify(obj))
}
function readJson(req){
  return new Promise((resolve,reject)=>{
    let d=''; req.on('data',c=>d+=c)
    req.on('end',()=>{ try{ resolve(d?JSON.parse(d):null)}catch(e){reject(e)} })
    req.on('error',reject)
  })
}

function applyPatch(state, patch, log) {
  // Pair changes
  if (patch.INPUT_MINT)  state.cfg.INPUT_MINT  = String(patch.INPUT_MINT)
  if (patch.OUTPUT_MINT) state.cfg.OUTPUT_MINT = String(patch.OUTPUT_MINT)
  // Side change applies preset
  if (patch.SIDE && patch.SIDE !== state.cfg.SIDE) {
    applyPresetToState(state, String(patch.SIDE).toLowerCase())
  }
  // Numeric overrides
  if (patch.AMOUNT_INPUT != null) state.cfg.AMOUNT_INPUT = Number(patch.AMOUNT_INPUT)
  if (patch.SLIPPAGE_BPS != null) state.cfg.SLIPPAGE_BPS = parseInt(patch.SLIPPAGE_BPS,10)
  if (patch.POLL_SEC     != null) state.cfg.POLL_SEC     = parseInt(patch.POLL_SEC,10)
  if (patch.PRICE_MIN !== undefined) state.cfg.PRICE_MIN = patch.PRICE_MIN === '' ? undefined : Number(patch.PRICE_MIN)
  if (patch.PRICE_MAX !== undefined) state.cfg.PRICE_MAX = patch.PRICE_MAX === '' ? undefined : Number(patch.PRICE_MAX)

  // refresh derived bits
  const market = inferMarket(state.cfg.INPUT_MINT, state.cfg.OUTPUT_MINT)
  const unit = PRESETS[market]?.[state.cfg.SIDE]?.UNIT || (state.cfg.INPUT_MINT===USDC_MINT ? 'BASE/USDC':'USDC/BASE')
  state.priceGuards = { unit, min: state.cfg.PRICE_MIN, max: state.cfg.PRICE_MAX }

  log.info('config updated', patch)
}

export function makeMonitorServer(state, cfg, log) {
  const server = http.createServer(async (req, res) => {
    // CORS
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    if (req.method === 'OPTIONS') return res.end()

    try {
      if (req.method === 'GET' && req.url?.startsWith('/status')) {
        // refresh balances if stale
        const stale = !state.balances?.updatedAt || (Date.now() - Date.parse(state.balances.updatedAt)) > 30_000
        if (stale) { try { state.balances = await getBalancesNow(state) } catch {} }

        const effectiveInputMint  = state.cfg.SIDE === 'sell' ? state.cfg.INPUT_MINT  : state.cfg.OUTPUT_MINT
        const effectiveOutputMint = state.cfg.SIDE === 'sell' ? state.cfg.OUTPUT_MINT : state.cfg.INPUT_MINT

        return json(res, {
          pubkey: state.pubkey,
          rpc: cfg.RPC_URL,
          side: state.cfg.SIDE,
          inputMint: state.cfg.INPUT_MINT,
          outputMint: state.cfg.OUTPUT_MINT,
          effectiveInputMint,
          effectiveOutputMint,
          amountInput: state.cfg.AMOUNT_INPUT,
          slippageBps: state.cfg.SLIPPAGE_BPS,
          txVersion: state.cfg.TX_VERSION,
          pollSec: state.cfg.POLL_SEC,
          dryRun: state.dryRun,
          paused: state.paused,
          last: state.last,
          totals: state.totals,
          priceGuards: state.priceGuards,
          preset: state.preset,
          storage: state.storage,
          balances: state.balances,
        })
      }

      if (req.method === 'GET' && req.url?.startsWith('/trades')) {
        // minimal in-memory list is fine; persistent lives in storage.js (we append on real trades)
        return json(res, { data: state.trades.slice(0, 500) })
      }

      if (req.method === 'GET' && req.url?.startsWith('/export.csv')) {
        res.statusCode = 200
        res.setHeader('Content-Type','text/csv; charset=utf-8')
        res.write('ts,side,amountIn,amountOut,price,sig,simulated\n')
        for (const t of state.trades.slice().reverse()) {
          res.write(`${t.ts},${t.side},${t.amountIn},${t.amountOut},${t.price},${t.sig||''},${t.simulated?1:0}\n`)
        }
        return res.end()
      }

      if (req.method === 'POST' && req.url === '/control') {
        const body = await readJson(req)
        const { action, value } = body || {}
        if (action === 'pause') state.paused = true
        else if (action === 'resume') state.paused = false
        else if (action === 'dryrun') state.dryRun = Boolean(value)
        else if (action === 'config' && value && typeof value === 'object') {
          if (value.APPLY_PRESET) {
            applyPresetToState(state, state.cfg.SIDE)
          } else {
            applyPatch(state, value, log)
            // if only SIDE changed without explicit pair sent, ensure preset
            if (value.SIDE) applyPresetToState(state, state.cfg.SIDE)
          }
        } else {
          return json(res, { ok:false, error:'unknown action' }, 400)
        }
        return json(res, { ok:true })
      }

      res.statusCode = 404
      res.end('Not found')
    } catch (e) {
      log.error('monitor error', { err: e?.message || String(e) })
      json(res, { ok:false, error: e?.message || String(e) }, 500)
    }
  })

  return { start: () => server.listen(cfg.MONITOR_PORT, () => log.info('Monitor listening', { port: cfg.MONITOR_PORT })) }
}
