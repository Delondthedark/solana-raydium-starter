// frontend/src/BotPanel.jsx
import React from 'react'
const EXPLORER = 'https://solscan.io/tx'

const short = (m) => (m ? `${m.slice(0,4)}…${m.slice(-4)}` : '—')

export default function BotPanel({ api, status, onSetApi, onResetChartCache }) {
  const last = status?.last || {}

  // Use effective pair if present (BUY flips to USDC→SOL on server)
  const inMint  = status?.effectiveInputMint  ?? status?.inputMint
  const outMint = status?.effectiveOutputMint ?? status?.outputMint
  const pair = status ? `${short(inMint)} / ${short(outMint)}` : '—'

  const storage = status?.storage

  return (
    <article className="card">
      <header className="card-head">
        <h2 style={{margin:0}}>Bot Monitor</h2>
        <span className={`pill ${status?.paused ? 'warn' : ''}`}>
          {status?.paused ? 'Paused' : (status?.dryRun ? 'Dry-run' : 'Live')}
        </span>
      </header>
      <div className="divider" />

      {!status ? (
        <p className="muted small">Loading…</p>
      ) : (
        <>
          <div className="row wrap">
            <div className="kv"><span className="muted">Wallet</span><span className="mono wrap">{status?.pubkey || '—'}</span></div>
            <div className="kv"><span className="muted">Pair</span><span className="mono">{pair}</span></div>
            <div className="kv"><span className="muted">Side</span><span>{status?.side || '—'}</span></div>
            <div className="kv"><span className="muted">Ticket</span><span>{status?.amountInput}</span></div>
            <div className="kv"><span className="muted">Poll</span><span>{status?.pollSec}s</span></div>
            <div className="kv"><span className="muted">TX</span><span>{status?.txVersion}</span></div>
          </div>

          <div className="divider" />

          <div className="row wrap">
            <div className="kv"><span className="muted">Last tick</span><span>{last.ts ? new Date(last.ts).toLocaleString() : '—'}</span></div>
            <div className="kv"><span className="muted">Last price</span><span>{last.price ? Number(last.price).toFixed(6) : '—'}</span></div>
            <div className="kv"><span className="muted">Last tx</span>
              <span>{last.sig ? <a href={`${EXPLORER}/${last.sig}`} target="_blank" rel="noreferrer" style={{color:'#6ee7f9'}}>view</a> : '—'}</span>
            </div>
            {last.error && (
              <div className="kv">
                <span className="muted">Last error</span>
                <span className="mono wrap" style={{color:'#f59e0b'}}>{last.error}</span>
              </div>
            )}
          </div>
        </>
      )}

      <div className="divider" />
      <div className="row wrap">
        <label className="muted small">Bot URL</label>
        <input
          className="input"
          value={api}
          onChange={e => onSetApi?.(e.target.value)}
          style={{minWidth:280}}
        />
        <a className="btn" href={`${api}/export.csv`} target="_blank" rel="noreferrer">Export CSV</a>
        <button className="btn" onClick={onResetChartCache}>Reset Chart Cache</button>
        {storage && <span className="muted small mono">store: {storage.filePath} • {storage.bytes} bytes</span>}
      </div>
    </article>
  )
}
