import fs from 'fs'
import path from 'path'

const DATA_DIR = path.join(process.cwd(), 'bot', 'data')
const FILE = path.join(DATA_DIR, 'trades.jsonl')

export function loadTrades(max=2000) {
  try {
    if (!fs.existsSync(FILE)) return []
    const lines = fs.readFileSync(FILE, 'utf8').trim().split('\n').slice(-max)
    return lines.map(l => JSON.parse(l)).reverse()
  } catch { return [] }
}
export function appendTrade(rec) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })
    fs.appendFileSync(FILE, JSON.stringify(rec) + '\n')
  } catch {}
}
export function getStorageInfo() {
  try {
    const bytes = fs.existsSync(FILE) ? fs.statSync(FILE).size : 0
    return { filePath: FILE, bytes }
  } catch { return { filePath: FILE, bytes: 0 } }
}
