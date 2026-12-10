import { useQuery } from '@tanstack/react-query'

// The backend holds the CoinGecko key: the APK never does.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://preflight-scan-xi.vercel.app').replace(/\/$/, '')

export type CheckLevel = 'critical' | 'warn' | 'good' | 'info'
export type VerdictLevel = 'danger' | 'caution' | 'clear'

export interface Check {
  id: string
  level: CheckLevel
  title: string
  detail: string
}

export interface ScanReport {
  mint: string
  name: string
  symbol: string
  decimals: number | null
  image: string | null
  program: 'spl-token' | 'spl-token-2022' | null
  coingeckoId: string | null
  priceUsd: number | null
  change24h: number | null
  marketCapUsd: number | null
  fdvUsd: number | null
  volume24hUsd: number | null
  liquidityUsd: number | null
  ageHours: number | null
  holders: { count: number | null; top10: number | null; rest: number | null } | null
  gtScore: number | null
  links: { website: string | null; twitter: string | null; telegram: string | null; coingecko: string | null; geckoterminal: string }
  pools: {
    address: string
    name: string
    dex: string | null
    liquidityUsd: number | null
    volume24hUsd: number | null
    createdAt: string
    buys24h: number | null
    sells24h: number | null
  }[]
  chart: [number, number][]
  verdict: { level: VerdictLevel; score: number; headline: string; checks: Check[]; issuer: boolean }
  source: { provider: string; plan: string; at: string }
  resolvedVia: string
}

export interface FeedRow {
  mint: string
  name: string
  symbol: string
  image: string | null
  priceUsd: number | null
  change24h: number | null
  liquidityUsd: number | null
  volume24hUsd: number | null
  ageHours: number | null
  flags: string[]
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(API_URL + path)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error ?? `Request failed (${res.status})`)
  return body as T
}

export function scan(q: string) {
  return getJson<ScanReport>(`/api/scan?q=${encodeURIComponent(q)}`)
}

export function useScan(q: string | undefined) {
  return useQuery({ enabled: !!q, queryFn: () => scan(q!), queryKey: ['scan', q], staleTime: 60_000 })
}

export function useFeed() {
  return useQuery({
    queryFn: () => getJson<{ trending: FeedRow[]; fresh: FeedRow[] }>('/api/feed'),
    queryKey: ['feed'],
    refetchInterval: 120_000,
    staleTime: 60_000,
  })
}

export function fmtUsd(v: number | null | undefined, digits = 1) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–'
  if (v >= 1e9) return `$${(v / 1e9).toFixed(digits)}B`
  if (v >= 1e6) return `$${(v / 1e6).toFixed(digits)}M`
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`
  if (v >= 1) return `$${v.toFixed(2)}`
  if (v === 0) return '$0'
  // Three significant digits without scientific notation: $0.0000000714, not $7.14e-8.
  return `$${v.toFixed(Math.min(20, 2 - Math.floor(Math.log10(v))))}`
}

export function fmtPct(v: number | null | undefined) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–'
  return `${v > 0 ? '+' : ''}${v.toFixed(1)} %`
}

export function fmtAge(h: number | null | undefined) {
  if (h === null || h === undefined) return '–'
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`
  if (h < 48) return `${Math.round(h)} h`
  if (h < 24 * 365) return `${Math.round(h / 24)} days`
  return `${(h / 24 / 365).toFixed(1)} years`
}

export interface BagRow {
  mint: string
  amount: number
  valueUsd: number | null
  name: string
  symbol: string
  image: string | null
  level: VerdictLevel | null
  score: number | null
  topFlag: string | null
}

export function useWalletBags(owner: string | undefined, enabled: boolean) {
  return useQuery({
    enabled: !!owner && enabled,
    queryFn: () => getJson<{ tokens: BagRow[]; total: number }>(`/api/wallet?owner=${owner}`),
    queryKey: ['bags', owner],
    staleTime: 60_000,
  })
}
