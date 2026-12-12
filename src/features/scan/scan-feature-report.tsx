import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import * as WebBrowser from 'expo-web-browser'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Linking, Pressable, Share, Text, View } from 'react-native'

import { API_URL, type ScanReport, fmtAge, fmtPct, fmtUsd, useScan } from '@/features/scan/data-access/api'
import { ScanFeatureBuy } from '@/features/scan/scan-feature-buy'
import { ScanUiAttribution } from '@/features/scan/ui/scan-ui-attribution'
import { ScanUiSparkline } from '@/features/scan/ui/scan-ui-sparkline'
import { ScanUiTokenAvatar } from '@/features/scan/ui/scan-ui-token-avatar'
import { ScanUiCheck, ScanUiStat, ScanUiVerdict, VERDICT_COLOR } from '@/features/scan/ui/scan-ui-verdict'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'

export function ScanFeatureReport({ q }: { q: string }) {
  const { data, error, isLoading, refetch } = useScan(q)

  // Feel the verdict before reading it.
  useEffect(() => {
    if (!data) return
    const type = {
      caution: Haptics.NotificationFeedbackType.Warning,
      clear: Haptics.NotificationFeedbackType.Success,
      danger: Haptics.NotificationFeedbackType.Error,
    }[data.verdict.level]
    void Haptics.notificationAsync(type)
  }, [data])

  if (isLoading)
    return (
      <ShellUiPage centered>
        <ActivityIndicator size="large" />
        <Text className="text-center text-neutral-500">Checking the mint, pools, holders and trading activity…</Text>
      </ShellUiPage>
    )
  if (error || !data)
    return (
      <ShellUiPage centered>
        <Ionicons color="#EF4444" name="help-circle" size={48} style={{ alignSelf: 'center' }} />
        <Text className="text-center text-base text-black dark:text-white">
          {(error as Error)?.message ?? 'Nothing found.'}
        </Text>
        <Pressable className="self-center rounded-xl bg-[#208AEF] px-5 py-3" onPress={() => void refetch()}>
          <Text className="font-semibold text-white">Try again</Text>
        </Pressable>
      </ShellUiPage>
    )
  return <Report r={data} />
}

function Report({ r }: { r: ScanReport }) {
  const color = VERDICT_COLOR[r.verdict.level]
  const [posting, setPosting] = useState(false)

  // Default: the bot posts this verdict to the Preflight Telegram group, then Telegram opens on that message.
  async function postToGroup() {
    setPosting(true)
    try {
      const res = await fetch(`${API_URL}/api/share`, {
        body: JSON.stringify({ mint: r.mint }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || !body?.url) throw new Error(body?.error ?? 'Could not post to the group right now.')
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      await Linking.openURL(body.url)
    } catch (e) {
      Alert.alert('Not posted', e instanceof Error ? e.message : String(e))
    } finally {
      setPosting(false)
    }
  }

  // Android lays the three buttons out as neutral, negative, positive: the group post is the positive, right-hand one.
  const share = () =>
    Alert.alert(
      'Share this verdict',
      'Post it to the Preflight group on Telegram, where the community checks tokens together, or send it anywhere.',
      [
        { style: 'cancel', text: 'Cancel' },
        { onPress: () => shareElsewhere(), text: 'Elsewhere…' },
        { onPress: () => void postToGroup(), text: 'Post to group' },
      ],
      { cancelable: true },
    )

  const shareElsewhere = () =>
    void Share.share({
      message: `${r.symbol || r.name} on Solana: ${r.verdict.level.toUpperCase()} (risk ${r.verdict.score}/100). ${r.verdict.checks
        .filter((c) => c.level === 'critical' || c.level === 'warn')
        .slice(0, 3)
        .map((c) => c.title)
        .join('; ')}\n${r.mint}\nChecked with Preflight (data by CoinGecko): https://preflight-scan-xi.vercel.app`,
    })

  return (
    <ShellUiPage>
      <View className="flex-row items-center gap-3 pt-2">
        <ScanUiTokenAvatar size={52} symbol={r.symbol} uri={r.image} />
        <View className="flex-1">
          <Text className="text-2xl font-extrabold text-black dark:text-white" numberOfLines={1}>
            {r.name}
          </Text>
          <Text className="text-sm text-neutral-500" numberOfLines={1}>
            {r.symbol} · {r.mint.slice(0, 4)}…{r.mint.slice(-4)} ·{' '}
            {r.program === 'spl-token-2022' ? 'Token-2022' : 'SPL token'}
          </Text>
        </View>
        <Pressable accessibilityLabel="Share verdict" accessibilityRole="button" disabled={posting} onPress={share}>
          {posting ? <ActivityIndicator /> : <Ionicons color="#208AEF" name="share-social" size={26} />}
        </Pressable>
      </View>

      <ScanUiVerdict headline={r.verdict.headline} level={r.verdict.level} score={r.verdict.score} />

      <View className="gap-1">
        <View className="flex-row items-end justify-between">
          <Text className="text-2xl font-bold text-black dark:text-white">{fmtUsd(r.priceUsd)}</Text>
          <Text className="text-base font-semibold" style={{ color: (r.change24h ?? 0) >= 0 ? '#10B981' : '#EF4444' }}>
            {fmtPct(r.change24h)} 24h
          </Text>
        </View>
        <ScanUiSparkline color={color} points={r.chart} />
        <Text className="text-xs text-neutral-500">Last 72 hours on the main pool</Text>
      </View>

      <View className="gap-1">
        <Text className="text-xl font-bold text-black dark:text-white">What we checked</Text>
        {r.verdict.checks.map((c) => (
          <ScanUiCheck check={c} key={c.id} />
        ))}
      </View>

      <View className="flex-row flex-wrap gap-2">
        <ScanUiStat label="Liquidity" value={fmtUsd(r.liquidityUsd)} />
        <ScanUiStat label="Volume 24h" value={fmtUsd(r.volume24hUsd)} />
        <ScanUiStat label="Market cap" value={fmtUsd(r.marketCapUsd ?? r.fdvUsd)} />
        <ScanUiStat label="Trading for" value={fmtAge(r.ageHours)} />
        <ScanUiStat label="Holders" value={r.holders?.count ? r.holders.count.toLocaleString('en-US') : '–'} />
        <ScanUiStat label="Top 10 hold" value={r.holders?.top10 != null ? `${r.holders.top10.toFixed(0)} %` : '–'} />
      </View>

      <ScanFeatureBuy report={r} />

      {r.pools.length ? (
        <View className="gap-1">
          <Text className="text-xl font-bold text-black dark:text-white">Pools</Text>
          {r.pools.map((p) => (
            <View className="flex-row justify-between py-1" key={p.address}>
              <Text className="flex-1 text-black dark:text-white" numberOfLines={1}>
                {p.name} <Text className="text-neutral-500">{p.dex ?? ''}</Text>
              </Text>
              <Text className="text-neutral-500">
                {fmtUsd(p.liquidityUsd)} · {p.buys24h ?? 0}↑ {p.sells24h ?? 0}↓
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View className="flex-row flex-wrap gap-2">
        {[
          ['CoinGecko', r.links.coingecko],
          ['GeckoTerminal', r.links.geckoterminal],
          ['Website', r.links.website],
          ['X', r.links.twitter],
          ['Telegram', r.links.telegram],
        ]
          .filter(([, u]) => !!u && /^https:\/\//.test(u!))
          .map(([label, u]) => (
            <Pressable
              className="rounded-full border border-neutral-300 px-3 py-1.5 dark:border-neutral-700"
              key={label}
              onPress={() => void WebBrowser.openBrowserAsync(u!)}
            >
              <Text className="text-sm text-black dark:text-white">{label}</Text>
            </Pressable>
          ))}
      </View>
      <Text className="text-xs leading-snug text-neutral-500">
        A verdict is a reading of public data, not financial advice. A clean scan does not make a token a good buy.
      </Text>
      <ScanUiAttribution at={r.source.at} />
    </ShellUiPage>
  )
}
