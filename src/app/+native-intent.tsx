// A share from another app arrives as a deep link carrying the share intent.
// Send it to the Scan screen, which reads it through the share intent context.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (path.includes('dataUrl=')) return '/'
    return path
  } catch {
    return '/'
  }
}
