import { cgPlan } from '../lib/cg.js'
import { json } from './scan.js'

export function GET() {
  return json({ ok: true, coingecko: cgPlan() })
}
