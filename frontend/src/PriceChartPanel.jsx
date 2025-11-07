import { useMemo } from 'react'

export default function PriceChartPanel({ series=[] }){
  const points = useMemo(()=> series.map(p=>({ t: p.t, price: p.price })), [series])

  return (
    <article className="card chart-card">
      <header className="card-head"><h3 style={{margin:0}}>Price (from trades)</h3></header>
      <div className="divider" />
      <div className="chart" style={{overflow:'auto', fontFamily:'monospace', fontSize:12, padding:'6px 0'}}>
        {points.length === 0 ? (
          <span className="muted small">No points yet…</span>
        ) : (
          <div style={{display:'grid', gridTemplateColumns:'120px 1fr', gap:8}}>
            {points.slice(-100).map((p,i)=>(
              <FragmentRow key={p.t+'-'+i} t={p.t} price={p.price} />
            ))}
          </div>
        )}
      </div>
    </article>
  )
}

function FragmentRow({ t, price }){
  return (
    <>
      <div className="muted small">{new Date(t).toLocaleTimeString()}</div>
      <div>{Number(price).toFixed(6)}</div>
    </>
  )
}
