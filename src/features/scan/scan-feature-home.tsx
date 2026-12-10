import Ionicons from '@expo/vector-icons/Ionicons'
import * as Clipboard from 'expo-clipboard'
import { useRouter } from 'expo-router'
import { useShareIntentContext } from 'expo-share-intent'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, AppState, Pressable, Text, TextInput, View } from 'react-native'

import { type FeedRow, fmtAge, fmtPct, fmtUsd, useFeed } from '@/features/scan/data-access/api'
import { ScanUiAttribution } from '@/features/scan/ui/scan-ui-attribution'
import { ScanUiTokenAvatar } from '@/features/scan/ui/scan-ui-token-avatar'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'

const LOOKS_SCANNABLE = /[1-9A-HJ-NP-Za-km-z]{32,44}|pump\.fun|dexscreener\.com\/solana|geckoterminal\.com\/solana|coingecko\.com\/.*coins\/|jup\.ag/

export function ScanFeatureHome() {
  const router = useRouter()
  const { tintColor, mutedColor, foregroundColor } = useTheme()
  const [q, setQ] = useState('')
  const [clip, setClip] = useState<string | null>(null)
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext()
  const feed = useFeed()

  const open = useCallback(
    (text: string) => {
      const t = text.trim()
      if (!t) return
      router.push({ params: { q: t }, pathname: '/report' })
    },
    [router],
  )

  // Shared from X, Telegram, a browser or a DEX: scan it straight away.
  useEffect(() => {
    if (!hasShareIntent) return
    const text = [shareIntent.text, shareIntent.webUrl].filter(Boolean).join(' ')
    resetShareIntent()
    if (text) open(text)
  }, [hasShareIntent, shareIntent, resetShareIntent, open])

  // Copied a contract address in another app? Offer to scan it when Preflight comes back.
  useEffect(() => {
    const check = async () => {
      try {
        if (!(await Clipboard.hasStringAsync())) return
        const s = (await Clipboard.getStringAsync()).trim()
        setClip(s && s.length < 400 && LOOKS_SCANNABLE.test(s) ? s : null)
      } catch {
        setClip(null)
      }
    }
    void check()
    const sub = AppState.addEventListener('change', (st) => st === 'active' && void check())
    return () => sub.remove()
  }, [])

  return (
    <ShellUiPage>
      <View className="gap-1 pt-2">
        <Text className="text-3xl font-extrabold text-black dark:text-white">Scan before you buy</Text>
        <Text className="text-base text-neutral-500">
          Paste a contract, a link or a $ticker. Or share any post or link to Preflight from X, Telegram or your browser.
        </Text>
      </View>

      <View className="flex-row items-center gap-2 rounded-2xl border border-neutral-300 px-3 dark:border-neutral-700">
        <Ionicons color={mutedColor} name="search" size={20} />
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          className="flex-1 py-3 text-base"
          onChangeText={setQ}
          onSubmitEditing={() => open(q)}
          placeholder="Mint address, pump.fun link, $WIF…"
          placeholderTextColor={mutedColor}
          returnKeyType="search"
          style={{ color: foregroundColor }}
          value={q}
        />
        <Pressable accessibilityLabel="Scan" accessibilityRole="button" onPress={() => open(q)}>
          <Ionicons color={tintColor} name="arrow-forward-circle" size={32} />
        </Pressable>
      </View>

      {clip ? (
        <Pressable
          accessibilityRole="button"
          className="flex-row items-center gap-3 rounded-2xl bg-[#208AEF]/15 p-4"
          onPress={() => open(clip)}
        >
          <Ionicons color={tintColor} name="clipboard" size={22} />
          <View className="flex-1">
            <Text className="font-semibold text-black dark:text-white">Scan what you copied</Text>
            <Text className="text-xs text-neutral-500" numberOfLines={1}>
              {clip}
            </Text>
          </View>
          <Ionicons color={tintColor} name="chevron-forward" size={20} />
        </Pressable>
      ) : null}

      <FeedSection
        loading={feed.isLoading}
        onOpen={open}
        rows={feed.data?.trending ?? []}
        subtitle="What everyone is buying on Solana right now. Tap to check before you join."
        title="Trending on Solana"
      />
      <FeedSection
        loading={feed.isLoading}
        onOpen={open}
        rows={(feed.data?.fresh ?? []).slice(0, 8)}
        subtitle="Pools opened in the last minutes. Most of them are traps."
        title="Just launched"
      />
      {feed.error ? <Text className="text-center text-red-500">{(feed.error as Error).message}</Text> : null}
      <ScanUiAttribution />
    </ShellUiPage>
  )
}

function FeedSection({ title, subtitle, rows, loading, onOpen }: { title: string; subtitle: string; rows: FeedRow[]; loading: boolean; onOpen: (q: string) => void }) {
  return (
    <View className="gap-2">
      <View>
        <Text className="text-xl font-bold text-black dark:text-white">{title}</Text>
        <Text className="text-sm text-neutral-500">{subtitle}</Text>
      </View>
      {loading ? <ActivityIndicator /> : null}
      {rows.map((r) => (
        <Pressable
          accessibilityRole="button"
          className="flex-row items-center gap-3 rounded-xl py-2 active:opacity-60"
          key={r.mint}
          onPress={() => onOpen(r.mint)}
        >
          <ScanUiTokenAvatar symbol={r.symbol} uri={r.image} />
          <View className="flex-1">
            <Text className="font-semibold text-black dark:text-white" numberOfLines={1}>
              {r.symbol || r.name}
            </Text>
            <Text className="text-xs text-neutral-500" numberOfLines={1}>
              liq {fmtUsd(r.liquidityUsd)} · {fmtAge(r.ageHours)} old
              {r.flags.length ? ` · ⚠ ${r.flags.join(', ')}` : ''}
            </Text>
          </View>
          <View className="items-end">
            <Text className="font-semibold text-black dark:text-white">{fmtUsd(r.priceUsd)}</Text>
            <Text className="text-xs" style={{ color: (r.change24h ?? 0) >= 0 ? '#10B981' : '#EF4444' }}>
              {fmtPct(r.change24h)}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  )
}
