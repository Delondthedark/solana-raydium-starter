import { PublicKey } from '@solana/web3.js'

export function createState(cfg) {
  return {
    connection: cfg.connection,
    keypair: cfg.keypair,
    pubkey: cfg.keypair.publicKey.toBase58(),
    cfg: {
      RPC_URL: cfg.RPC_URL,
      MONITOR_PORT: cfg.MONITOR_PORT,
      DRY_RUN: cfg.DRY_RUN,
      SIDE: cfg.SIDE,
      INPUT_MINT: cfg.INPUT_MINT,
      OUTPUT_MINT: cfg.OUTPUT_MINT,
      AMOUNT_INPUT: cfg.AMOUNT_INPUT,
      PRICE_MIN: cfg.PRICE_MIN,
      PRICE_MAX: cfg.PRICE_MAX,
      SLIPPAGE_BPS: cfg.SLIPPAGE_BPS,
      POLL_SEC: cfg.POLL_SEC,
      TX_VERSION: cfg.TX_VERSION
    },
    last: {},
    trades: [],
    totals: { trades:0, volumeIn:0, volumeOut:0 },
    paused: false,
    dryRun: cfg.DRY_RUN,
    priceGuards: { unit: 'USDC/SOL', min: cfg.PRICE_MIN, max: cfg.PRICE_MAX },
    preset: null,
    balances: null,
    storage: null,
  }
}
