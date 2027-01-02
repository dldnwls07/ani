import { render, screen } from '@testing-library/react-native'
import { Platform } from 'react-native'
import { SocialSignInButtons } from '../src/features/SocialSignIn'

jest.mock('expo-apple-authentication', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    AppleAuthenticationButton: () => <Text>Apple</Text>,
    AppleAuthenticationButtonType: {},
    AppleAuthenticationButtonStyle: {},
  }
})

describe('SocialSignInButtons', () => {
  it.each([
    ['ios', true],
    ['android', false],
  ] as const)('on %s, offers Apple: %s', async (os, hasApple) => {
    jest.replaceProperty(Platform, 'OS', os)
    await render(<SocialSignInButtons disabled={false} pending={null} onPress={() => {}} />)
    expect(screen.getByText('카카오 로그인')).toBeTruthy()
    expect(screen.getByText('Google로 계속하기')).toBeTruthy()
    expect(screen.queryByText('Apple') !== null).toBe(hasApple)
  })
})
