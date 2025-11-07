export default function TradesPanel({ trades=[] }){
  return (
    <article className="card">
      <header className="card-head"><h3 style={{margin:0}}>Recent Trades</h3></header>
      <div className="divider" />
      <div style={{overflowX:'auto'}}>
        <table className="table">
          <thead>
            <tr><th>Time</th><th>Side</th><th>In</th><th>Out</th><th>Price</th><th>Sig</th></tr>
          </thead>
          <tbody>
            {trades.length === 0 ? (
              <tr><td colSpan="6" className="muted small">No trades yet…</td></tr>
            ) : trades.map((t,i)=>(
              <tr key={i}>
                <td className="small">{new Date(t.ts).toLocaleString()}</td>
                <td>{t.side}</td>
                <td>{t.amountIn}</td>
                <td>{t.amountOut}</td>
                <td>{t.price}</td>
                <td className="mono small" style={{maxWidth:140, overflow:'hidden', textOverflow:'ellipsis'}}>{t.sig || (t.simulated?'sim':'')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  )
}
