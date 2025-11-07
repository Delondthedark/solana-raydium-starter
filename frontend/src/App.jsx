import { useEffect, useRef, useState } from 'react'
import QuickStats from './QuickStats.jsx'
import PriceChartPanel from './PriceChartPanel.jsx'
import ControlsPanel from './ControlsPanel.jsx'
import TradesPanel from './TradesPanel.jsx'

function useBotUrl() {
  const qs = new URLSearchParams(location.search)
  const fromQs  = qs.get('bot')
  const fromEnv = import.meta.env.VITE_BOT_URL
  const fromLs  = (()=>{ try{ return localStorage.getItem('botUrl') }catch{ return null }})()
  const initial = fromQs || fromEnv || fromLs || 'http://127.0.0.1:3002'
  const [api, setApi] = useState(initial)
  useEffect(()=>{ try{ localStorage.setItem('botUrl', api) }catch{} }, [api])
  return [api, setApi]
}
const toPoint = (t)=>{
  const ts = typeof t?.ts==='number' ? t.ts : Date.parse(t?.ts||'')
  const price = Number(t?.price)
  if (!Number.isFinite(ts) || !Number.isFinite(price)) return null
  return { t: ts, price, side: t?.side, simulated: !!t?.simulated }
}
function useLiveSeries(api, windowSize=5000){
  const [series, setSeries] = useState([])
  const lastRef = useRef(0)
  const cacheKey = `chartCache:${api}`

  useEffect(()=>{
    try {
      const raw = localStorage.getItem(cacheKey)
      const arr = raw ? JSON.parse(raw) : []
      const clean = Array.isArray(arr) ? arr.filter(p=>Number.isFinite(p?.t)&&Number.isFinite(p?.price)): []
      setSeries(clean)
      lastRef.current = clean.length ? clean[clean.length-1].t : 0
    } catch { setSeries([]); lastRef.current = 0 }
  },[api])

  useEffect(()=>{
    let stop=false
    async function loadInitial(){
      try {
        const j = await fetch(`${api}/trades?limit=1000`).then(r=>r.json())
        const asc = (j?.data||[]).slice().reverse().map(toPoint).filter(Boolean)
        if (stop) return
        setSeries(asc)
        lastRef.current = asc.length ? asc[asc.length-1].t : 0
        try{ localStorage.setItem(cacheKey, JSON.stringify(asc)) }catch{}
      } catch {}
    }
    async function poll(){
      try {
        const j = await fetch(`${api}/trades?limit=30`).then(r=>r.json())
        const inc = (j?.data||[]).slice().reverse().map(toPoint).filter(Boolean)
        setSeries(prev=>{
          const last = lastRef.current
          const add = inc.filter(p=>p.t>last)
          if (!add.length) return prev
          const next = prev.concat(add).slice(-windowSize)
          lastRef.current = next[next.length-1].t
          try{ localStorage.setItem(cacheKey, JSON.stringify(next)) }catch{}
          return next
        })
      } catch {}
    }
    loadInitial()
    const id = setInterval(poll, 5000)
    return ()=>{ stop=true; clearInterval(id) }
  },[api, windowSize])

  return [series]
}

export default function App(){
  const [api] = useBotUrl()
  const [status, setStatus] = useState(null)
  const [trades, setTrades] = useState([])
  const [series] = useLiveSeries(api)

  async function load(){
    try{
      const [s,t] = await Promise.all([
        fetch(`${api}/status`).then(r=>r.json()),
        fetch(`${api}/trades?limit=300`).then(r=>r.json()),
      ])
      setStatus(s)
      setTrades(t?.data || [])
    }catch(e){ console.error(e) }
  }
  useEffect(()=>{ load(); const id=setInterval(load, 5000); return ()=>clearInterval(id) },[api])

  return (
    <div className="shell">
      <div className="stack">
        <QuickStats />
        <PriceChartPanel series={series} />
        <ControlsPanel api={api} status={status} onAfter={load} />
        <TradesPanel trades={trades} />
      </div>
    </div>
  )
}
