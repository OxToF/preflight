import { Image } from 'expo-image'
import { Text, View } from 'react-native'

export function ScanUiTokenAvatar({ uri, symbol, size = 40 }: { uri: string | null; symbol: string; size?: number }) {
  if (uri) return <Image contentFit="cover" source={{ uri }} style={{ borderRadius: size / 2, height: size, width: size }} />
  return (
    <View className="items-center justify-center bg-neutral-200 dark:bg-neutral-800" style={{ borderRadius: size / 2, height: size, width: size }}>
      <Text className="font-bold text-neutral-500">{symbol.replace('$', '').slice(0, 2).toUpperCase() || '?'}</Text>
    </View>
  )
}
