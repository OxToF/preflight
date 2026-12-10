import { isMintLike } from '../lib/resolve.js'
import { scanWallet } from '../lib/scan.js'
import { json } from './scan.js'

// GET /api/wallet?owner=<address>: what this wallet holds, each token with its verdict.
export async function GET(request) {
  const owner = new URL(request.url).searchParams.get('owner') ?? ''
  if (!isMintLike(owner)) return json({ error: 'Not a Solana address.' }, 400)
  try {
    return json(await scanWallet(owner), 200, 60)
  } catch (e) {
    return json({ error: 'Could not read this wallet.', detail: String(e?.message ?? e) }, 502)
  }
}
