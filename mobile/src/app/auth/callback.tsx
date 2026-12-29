import { Redirect } from 'expo-router'

/** Android also routes the OAuth return link here; useAuthForm already handles its code. */
export default function AuthCallback() {
  return <Redirect href="/" />
}
