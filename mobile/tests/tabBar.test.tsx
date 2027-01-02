import { ComponentProps } from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { TabBar } from '../src/features/TabBar'

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const routes = ['index', 'us', 'wishlist', 'course'].map((name) => ({ key: `${name}-key`, name }))
const stateAt = (index: number) =>
  ({ index, routes }) as unknown as ComponentProps<typeof TabBar>['state']

it('shows four tabs in route order and marks only the open one', async () => {
  await render(<TabBar state={stateAt(3)} navigateToTab={() => {}} />)
  const tabs = screen.getAllByRole('tab')
  expect(tabs.map((tab) => tab.props.accessibilityLabel)).toEqual(['캘린더', '우리', '저장', '코스'])
  expect(tabs.map((tab) => tab.props.accessibilityState.selected)).toEqual([false, false, false, true])
})

it('opens courses as a screen like the other tabs', async () => {
  const navigateToTab = jest.fn()
  await render(<TabBar state={stateAt(0)} navigateToTab={navigateToTab} />)
  await fireEvent.press(screen.getByRole('tab', { name: '코스' }))
  expect(navigateToTab).toHaveBeenCalledWith('course-key')
})
