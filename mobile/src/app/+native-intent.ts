/**
 * Android delivers the OAuth return link to the router as well. The login screen already waits
 * for it, so stay there: navigating away would leave a blank screen when sign-in did not finish.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!path.includes('auth/callback')) return path
  return initial ? '/' : null
}
