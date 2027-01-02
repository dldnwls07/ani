import { fireEvent, render, screen } from '@testing-library/react-native'
import { useAuthStore } from '@/hooks/useAuthStore'
import { authUseCase, sessionBootstrapUseCase } from '@/infrastructure/di/usecases'
import LoginScreen from '../src/app/login'
import NicknameScreen from '../src/app/nickname'
import { SettingsSheet } from '../src/features/SettingsSheet'

jest.mock('@/infrastructure/di/usecases', () => ({
  authUseCase: {
    signIn: jest.fn(),
    signUp: jest.fn(),
    getSession: jest.fn(),
    signOut: jest.fn(),
  },
  sessionBootstrapUseCase: {
    chooseNickname: jest.fn(),
    updatePreferredMap: jest.fn(),
  },
  deviceCalendarUseCase: {
    isAvailable: () => false,
    clear: jest.fn().mockResolvedValue({ data: undefined, error: null }),
  },
  reminderUseCase: { clear: jest.fn().mockResolvedValue({ data: undefined, error: null }) },
  scheduleCacheUseCase: { clear: jest.fn().mockResolvedValue(undefined) },
}))
jest.mock('expo-linking', () => ({
  parse: jest.fn(),
  createURL: jest.fn(() => 'couplecalendar://auth/callback'),
}))
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }))
jest.mock('../src/features/SocialSignIn', () => ({
  idTokenSources: {},
  SocialSignInButtons: () => null,
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

beforeEach(() => {
  jest.mocked(authUseCase.signUp).mockReset().mockResolvedValue({ data: {} as never, error: null })
  jest.mocked(authUseCase.getSession).mockReset().mockResolvedValue({ data: null, error: null })
  jest
    .mocked(sessionBootstrapUseCase.chooseNickname)
    .mockReset()
    .mockResolvedValue({ data: '민지', error: null })
  jest
    .mocked(sessionBootstrapUseCase.updatePreferredMap)
    .mockReset()
    .mockResolvedValue({ data: undefined, error: null })
  useAuthStore.setState({ user: { id: 'me', nickname: '민지' } as never })
})

it('sends the chosen preferred map when signing up with email', async () => {
  await render(<LoginScreen />)
  await fireEvent.press(screen.getByRole('button', { name: /회원가입/ }))
  await fireEvent.changeText(screen.getByLabelText('닉네임'), '민지')
  await fireEvent.press(screen.getByRole('tab', { name: '카카오맵' }))
  await fireEvent.changeText(screen.getByLabelText('이메일'), 'minji@example.com')
  await fireEvent.changeText(screen.getByLabelText('비밀번호'), 'secret123')
  await fireEvent.press(screen.getByRole('button', { name: '회원가입' }))

  expect(authUseCase.signUp).toHaveBeenCalledWith('minji@example.com', 'secret123', '민지', 'KAKAO')
})

it('saves the preferred map during social nickname onboarding', async () => {
  await render(<NicknameScreen />)
  await fireEvent.changeText(screen.getByLabelText('닉네임'), '민지')
  await fireEvent.press(screen.getByRole('tab', { name: '카카오맵' }))
  await fireEvent.press(screen.getByRole('button', { name: '계속하기' }))

  expect(sessionBootstrapUseCase.chooseNickname).toHaveBeenCalledWith('me', '민지', 'KAKAO')
  expect(useAuthStore.getState().user?.preferredMap).toBe('KAKAO')
})

it('updates the preferred map from settings', async () => {
  await render(<SettingsSheet visible onClose={jest.fn()} />)
  await fireEvent.press(screen.getByRole('tab', { name: '카카오맵' }))

  expect(sessionBootstrapUseCase.updatePreferredMap).toHaveBeenCalledWith('me', 'KAKAO')
  expect(useAuthStore.getState().user?.preferredMap).toBe('KAKAO')
})

it('shows live password requirements on signup, toggles visibility, and allows 6-char login', async () => {
  jest.mocked(authUseCase.signIn).mockReset().mockResolvedValue({ data: {} as never, error: null })
  await render(<LoginScreen />)

  // Login mode hides signup rules and allows existing 6-character accounts.
  expect(screen.queryByText('8자 이상')).toBeNull()
  await fireEvent.changeText(screen.getByLabelText('이메일'), 'minji@example.com')
  await fireEvent.changeText(screen.getByLabelText('비밀번호'), '123456')
  expect(screen.getByRole('button', { name: '로그인' })).toBeEnabled()

  // Visibility toggle switches secureTextEntry.
  expect(screen.getByLabelText('비밀번호').props.secureTextEntry).toBe(true)
  await fireEvent.press(screen.getByRole('button', { name: '비밀번호 보기' }))
  expect(screen.getByLabelText('비밀번호').props.secureTextEntry).toBe(false)
  await fireEvent.press(screen.getByRole('button', { name: '비밀번호 숨기기' }))
  expect(screen.getByLabelText('비밀번호').props.secureTextEntry).toBe(true)

  // Signup mode validates 8+ chars, letter, number, and no spaces.
  await fireEvent.press(screen.getByRole('button', { name: /회원가입/ }))
  await fireEvent.changeText(screen.getByLabelText('닉네임'), '민지')
  expect(screen.getByText('8자 이상')).toBeOnTheScreen()
  expect(screen.getByText('영문 포함')).toBeOnTheScreen()
  expect(screen.getByText('숫자 포함')).toBeOnTheScreen()

  const signupButton = () => screen.getByRole('button', { name: '회원가입' })
  await fireEvent.changeText(screen.getByLabelText('비밀번호'), '123456')
  expect(signupButton()).toBeDisabled()
  await fireEvent.changeText(screen.getByLabelText('비밀번호'), 'short1')
  expect(signupButton()).toBeDisabled()
  await fireEvent.changeText(screen.getByLabelText('비밀번호'), 'secret 123')
  expect(screen.getByText('공백은 넣을 수 없어요')).toBeOnTheScreen()
  expect(signupButton()).toBeDisabled()
  await fireEvent.changeText(screen.getByLabelText('비밀번호'), 'secret123')
  expect(screen.queryByText('공백은 넣을 수 없어요')).toBeNull()
  expect(signupButton()).toBeEnabled()
})
