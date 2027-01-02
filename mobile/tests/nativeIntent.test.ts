import { redirectSystemPath } from '../src/app/+native-intent'

it.each([
  ['stays on the login screen', 'couplecalendar://auth/callback?code=1', false, null],
  ['starts at the front when the link opened the app', 'couplecalendar://auth/callback?code=1', true, '/'],
  ['follows every other link', '/wishlist', false, '/wishlist'],
])('%s', (_name, path, initial, expected) => {
  expect(redirectSystemPath({ path, initial })).toBe(expected)
})
