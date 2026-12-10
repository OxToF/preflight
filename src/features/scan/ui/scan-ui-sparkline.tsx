import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'

/** 72 hourly closes of the main pool, drawn as one line. */
export function ScanUiSparkline({ points, color, height = 64 }: { points: [number, number][]; color: string; height?: number }) {
  if (points.length < 2) return null
  const width = 320
  const ys = points.map((p) => p[1])
  const min = Math.min(...ys)
  const max = Math.max(...ys)
  const span = max - min || 1
  const d = points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * width
      const y = height - 4 - ((p[1] - min) / span) * (height - 8)
      return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  return (
    <View style={{ height }}>
      <Svg height={height} preserveAspectRatio="none" viewBox={`0 0 ${width} ${height}`} width="100%">
        <Path d={d} fill="none" stroke={color} strokeWidth={2} />
      </Svg>
    </View>
  )
}
