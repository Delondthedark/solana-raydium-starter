import 'dotenv/config'
import { Keypair, Connection } from '@solana/web3.js'

export function readConfig() {
  const {
    RPC_URL = 'https://api.mainnet-beta.solana.com',
    WALLET_SECRET_KEY,
    WALLET_SECRET_FILE,
    MONITOR_PORT = '3002',
    // runtime defaults
    DRY_RUN = 'true',
    SIDE = 'sell',                 // sell | buy
    INPUT_MINT = 'So11111111111111111111111111111111111111112',  // WSOL
    OUTPUT_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
    AMOUNT_INPUT = '0.001',
    PRICE_MIN = '',
    PRICE_MAX = '',
    SLIPPAGE_BPS = '40',
    POLL_SEC = '20',
    TX_VERSION = 'V1'              // V1 | V0
  } = process.env

  let secret
  if (WALLET_SECRET_KEY) {
    secret = Uint8Array.from(JSON.parse(`[${WALLET_SECRET_KEY}]`))
  } else if (WALLET_SECRET_FILE) {
    const fs = require('fs')
    secret = Uint8Array.from(JSON.parse(fs.readFileSync(WALLET_SECRET_FILE, 'utf8')))
  } else {
    // allow dry-run without keys
    if (String(DRY_RUN) !== 'true') {
      throw new Error('Set DRY_RUN=true or provide WALLET_SECRET_KEY / WALLET_SECRET_FILE')
    }
    secret = Keypair.generate().secretKey
  }

  const keypair = Keypair.fromSecretKey(secret)
  const connection = new Connection(RPC_URL, 'confirmed')

  return {
    RPC_URL,
    MONITOR_PORT: Number(MONITOR_PORT),
    DRY_RUN: String(DRY_RUN) === 'true',
    SIDE: SIDE.toLowerCase(),
    INPUT_MINT,
    OUTPUT_MINT,
    AMOUNT_INPUT: Number(AMOUNT_INPUT),
    PRICE_MIN: PRICE_MIN === '' ? undefined : Number(PRICE_MIN),
    PRICE_MAX: PRICE_MAX === '' ? undefined : Number(PRICE_MAX),
    SLIPPAGE_BPS: parseInt(SLIPPAGE_BPS, 10),
    POLL_SEC: parseInt(POLL_SEC, 10),
    TX_VERSION,
    keypair,
    connection,
  }
}
