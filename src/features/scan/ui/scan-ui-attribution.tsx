import * as WebBrowser from 'expo-web-browser'
import { Pressable, Text } from 'react-native'

/** CoinGecko attribution, shown under every screen that displays its data. */
export function ScanUiAttribution({ at }: { at?: string }) {
  return (
    <Pressable accessibilityRole="link" className="items-center py-3" onPress={() => void WebBrowser.openBrowserAsync('https://www.coingecko.com/en/api')}>
      <Text className="text-xs text-neutral-500">
        Data provided by <Text className="font-bold text-[#8DC63F]">CoinGecko</Text>
        {at ? ` · ${new Date(at).toLocaleTimeString()}` : ''}
      </Text>
    </Pressable>
  )
}
