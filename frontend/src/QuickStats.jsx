import { useEffect, useState } from 'react'

const WSOL = 'So11111111111111111111111111111111111111112'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const MSG  = '9JBTYCisBMn78W9SJLk4ZUx2xCj2y97ZifL24WStHUqt'
const short = (a)=> a ? `${a.slice(0,4)}…${a.slice(-4)}` : '—'

export default function QuickStats(){
  const api = import.meta.env.VITE_BOT_URL || new URLSearchParams(location.search).get('bot') || 'http://127.0.0.1:3002'
  const [status, setStatus] = useState(null)

  async function load(){ try{ const j = await fetch(`${api}/status`).then(r=>r.json()); setStatus(j) }catch(e){ console.error(e) } }
  useEffect(()=>{ load(); const id=setInterval(load, 5000); return ()=>clearInterval(id) },[])

  if (!status) return (
    <article className="card">
      <header className="card-head"><h2>Quick Stats</h2></header>
      <div className="divider" />
      <p className="muted small">Loading…</p>
    </article>
  )

  const { totals={}, last={}, amountInput, side, dryRun, balances={}, pubkey } = status
  const sol   = balances?.sol ?? null
  const usdc  = balances?.usdc ?? null
  const msg   = balances?.tokens?.[MSG]?.amount ?? null

  return (
    <article className="card" style={{marginBottom:16}}>
      <header className="card-head">
        <h2>Quick Stats</h2>
        <span className={`pill ${dryRun ? 'warn':''}`}>{dryRun ? 'Dry-run' : 'Live'}</span>
      </header>
      <div className="divider" />
      <div className="statgrid">
        <div className="stat">
          <div className="label">Wallet</div>
          <div className="value mono">{short(pubkey)}</div>
        </div>
        <div className="stat"><div className="label">Total trades</div><div className="value">{totals.trades ?? '—'}</div></div>
        <div className="stat"><div className="label">Ticket size</div><div className="value">{amountInput} ({side})</div></div>
        <div className="stat"><div className="label">Last price</div><div className="value">{last?.price ? Number(last.price).toFixed(6) : '—'}</div></div>

        <div className="stat"><div className="label">SOL balance</div><div className="value">{sol == null ? '—' : sol.toFixed(4)}</div></div>
        <div className="stat"><div className="label">USDC balance</div><div className="value">{usdc == null ? '—' : usdc.toLocaleString(undefined,{ maximumFractionDigits:2 })}</div></div>
        <div className="stat"><div className="label">MSG balance</div><div className="value">{msg == null ? '—' : msg.toLocaleString(undefined,{ maximumFractionDigits:6 })}</div></div>
        <div className="stat"><div className="label">WSOL (debug)</div>
        <div className="value">{balances?.wsol == null ? '—' : balances.wsol.toFixed(6)}</div></div>
      </div>
      <p className="muted small" style={{marginTop:8}}>
        Updated {balances.updatedAt ? new Date(balances.updatedAt).toLocaleTimeString() : '—'}
      </p>
    </article>
  )
}
