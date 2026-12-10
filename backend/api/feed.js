import { getFeed } from '../lib/scan.js'
import { json } from './scan.js'

// GET /api/feed: trending and brand-new Solana tokens, with first-glance flags.
export async function GET() {
  try {
    return json(await getFeed(), 200, 120)
  } catch (e) {
    return json({ error: 'Feed unavailable.', detail: String(e?.message ?? e) }, 502)
  }
}
