import { Connection, PublicKey } from '@solana/web3.js'

const RPC = process.env.RPC_URL || 'https://api.mainnet-beta.solana.com'
const PUB = process.argv[2] // pass your pubkey as the first arg

if (!PUB) {
  console.error('Usage: node scripts/check-balance.mjs <PUBKEY>')
  process.exit(1)
}

const run = async () => {
  const conn = new Connection(RPC, { commitment: 'confirmed' })
  const lamports = await conn.getBalance(new PublicKey(PUB))
  console.log('Balance SOL:', lamports / 1e9)
}
run()

//node scripts/check-balance.mjs FZsjmM5PeaH21NmaNaPYpXdq61YEUrAMnJzfaY7a69zT