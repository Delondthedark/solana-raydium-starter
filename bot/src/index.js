import { readConfig } from './lib/config.js'
import { createLogger } from './lib/logger.js'
import { createState } from './lib/state.js'
import { makeMonitorServer } from './lib/monitor.js'
import { makeTradeExecutor } from './lib/tradeApi.js'
import { startBalancePoller } from './lib/balances.js'
import { applyPresetToState } from './lib/presets.js'

async function main() {
  const log = createLogger()
  const cfg = readConfig()
  const state = createState(cfg)

  // Apply initial preset for the current market+side
  applyPresetToState(state, state.cfg.SIDE)

  log.info('Bot starting…', {
    pubkey: state.pubkey, rpc: cfg.RPC_URL, side: state.cfg.SIDE,
    amountInput: state.cfg.AMOUNT_INPUT, pair: { in: state.cfg.INPUT_MINT, out: state.cfg.OUTPUT_MINT },
    pollSec: state.cfg.POLL_SEC, dryRun: state.dryRun
  })

  const stopBal = startBalancePoller(state, 30_000, log)
  const { start: startMonitor } = makeMonitorServer(state, cfg, log)
  const { start: startLoop }    = makeTradeExecutor(state, cfg, log)

  startMonitor()
  startLoop()

  process.on('SIGINT', ()=>{ stopBal?.(); process.exit(0) })
}

main().catch(e => { console.error(e); process.exit(1) })
