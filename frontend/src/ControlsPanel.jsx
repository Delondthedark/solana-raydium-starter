import { useEffect, useState, useMemo } from 'react'

const WSOL = 'So11111111111111111111111111111111111111112'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const MSG  = '9JBTYCisBMn78W9SJLk4ZUx2xCj2y97ZifL24WStHUqt'

const MARKETS = [
  { label: 'SOL / USDC', base: WSOL, quote: USDC, key: 'SOL/USDC' },
  { label: 'MSG / USDC', base: MSG,  quote: USDC, key: 'MSG/USDC' },
]

export default function ControlsPanel({ api, status, onAfter }){
  const [busy, setBusy] = useState(false)
  const initialMarketKey = useMemo(()=>{
    const inMint  = status?.inputMint
    const outMint = status?.outputMint
    if (!inMint || !outMint) return 'SOL/USDC'
    const isSol = (inMint===WSOL || outMint===WSOL)
    const isMsg = (inMint===MSG  || outMint===MSG)
    if (isMsg) return 'MSG/USDC'
    if (isSol) return 'SOL/USDC'
    return 'SOL/USDC'
  },[status])

  const [form, setForm] = useState({
    SIDE: status?.side ?? 'sell',
    MARKET: initialMarketKey,
    AMOUNT_INPUT: status?.amountInput ?? 0.01,
    PRICE_MIN: status?.priceGuards?.min ?? '',
    PRICE_MAX: status?.priceGuards?.max ?? '',
    SLIPPAGE_BPS: status?.slippageBps ?? 40,
    POLL_SEC: status?.pollSec ?? 20,
  })

  useEffect(()=>{
    setForm({
      SIDE: status?.side ?? 'sell',
      MARKET: initialMarketKey,
      AMOUNT_INPUT: status?.amountInput ?? 0.01,
      PRICE_MIN: status?.priceGuards?.min ?? '',
      PRICE_MAX: status?.priceGuards?.max ?? '',
      SLIPPAGE_BPS: status?.slippageBps ?? 40,
      POLL_SEC: status?.pollSec ?? 20,
    })
  },[status, initialMarketKey])

  const set = (k,v)=> setForm(p=>({ ...p, [k]: v }))

  async function post(payload){ setBusy(true); try{
    await fetch(`${api}/control`, { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(payload) })
    onAfter?.()
  } finally { setBusy(false) } }

  function marketToMints(mk){
    const m = MARKETS.find(x=>x.key===mk) || MARKETS[0]
    // Invariant: BUY spends USDC -> INPUT=USDC, OUTPUT=BASE
    //            SELL spends BASE -> INPUT=BASE, OUTPUT=USDC
    if (form.SIDE === 'buy')  return { INPUT_MINT: m.quote, OUTPUT_MINT: m.base }
    else                      return { INPUT_MINT: m.base,  OUTPUT_MINT: m.quote }
  }

  async function onMarketChange(mk){
    set('MARKET', mk)
    await post({ action:'config', value: { ...marketToMints(mk) } })
  }
  async function onSideChange(next){
    set('SIDE', next)
    await post({ action:'config', value: { SIDE: next, ...marketToMints(form.MARKET) } })
  }
  async function onApply(){
    await post({ action:'config', value: {
      SIDE: form.SIDE,
      ...marketToMints(form.MARKET),
      AMOUNT_INPUT: Number(form.AMOUNT_INPUT),
      PRICE_MIN: form.PRICE_MIN === '' ? '' : Number(form.PRICE_MIN),
      PRICE_MAX: form.PRICE_MAX === '' ? '' : Number(form.PRICE_MAX),
      SLIPPAGE_BPS: parseInt(form.SLIPPAGE_BPS,10),
      POLL_SEC: parseInt(form.POLL_SEC,10),
    }})
  }
  async function togglePause(){ await post({ action: status?.paused ? 'resume' : 'pause' }) }
  async function toggleDry(){ await post({ action:'dryrun', value: !status?.dryRun }) }
  async function reapply(){ await post({ action:'config', value:{ APPLY_PRESET: true } }) }

  const unit = status?.priceGuards?.unit || (form.SIDE==='buy' ? `${form.MARKET}` : `${form.MARKET}`)

  return (
    <article className="card">
      <header className="card-head"><h3 style={{margin:0}}>Controls</h3></header>
      <div className="divider" />

      <div className="row wrap" style={{marginBottom:12}}>
        <button className="btn mini" disabled={busy} onClick={togglePause}>{status?.paused?'Resume':'Pause'}</button>
        <button className="btn mini" disabled={busy} onClick={toggleDry}>{status?.dryRun?'Switch to Live':'Switch to Dry-run'}</button>
        <span className="pill">{status?.preset?.name || `${form.MARKET} • ${form.SIDE}`}</span>
        <span className="muted small">Unit: {unit}</span>
        <button className="btn mini" disabled={busy} onClick={reapply}>Reapply preset</button>
      </div>

      <div className="form-grid">
        <div className="field">
          <label>Market</label>
          <select className="input" value={form.MARKET} onChange={(e)=>onMarketChange(e.target.value)}>
            {MARKETS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </div>

        <div className="field">
          <label>Side</label>
          <select className="input" value={form.SIDE} onChange={(e)=>onSideChange(e.target.value)}>
            <option value="buy">Buy (spend USDC)</option>
            <option value="sell">Sell (receive USDC)</option>
          </select>
        </div>

        <div className="field">
          <label>Ticket Size ({form.SIDE==='buy' ? 'USDC' : (form.MARKET.startsWith('SOL')?'SOL':'MSG')})</label>
          <input className="input" value={form.AMOUNT_INPUT} onChange={e=>set('AMOUNT_INPUT', e.target.value)} />
        </div>

        <div className="field">
          <label>Slippage (bps)</label>
          <input className="input" value={form.SLIPPAGE_BPS} onChange={e=>set('SLIPPAGE_BPS', e.target.value)} />
        </div>

        <div className="field">
          <label>Min Price</label>
          <input className="input" placeholder="(optional)" value={form.PRICE_MIN} onChange={e=>set('PRICE_MIN', e.target.value)} />
        </div>
        <div className="field">
          <label>Max Price</label>
          <input className="input" placeholder="(optional)" value={form.PRICE_MAX} onChange={e=>set('PRICE_MAX', e.target.value)} />
        </div>

        <div className="field">
          <label>Poll (sec)</label>
          <input className="input" value={form.POLL_SEC} onChange={e=>set('POLL_SEC', e.target.value)} />
        </div>

        <div className="field">
          <label>Apply</label>
          <button className="btn" disabled={busy} onClick={onApply}>Update Config</button>
        </div>
      </div>
    </article>
  )
}
