import { Alert, Linking } from 'react-native'

/** Opens a page outside the app and says so when nothing on the device can. */
export async function openLink(url: string): Promise<void> {
  try {
    await Linking.openURL(url)
  } catch {
    Alert.alert('링크를 열지 못했어요', '잠시 후 다시 시도해 주세요.')
  }
}
