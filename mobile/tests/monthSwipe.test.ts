import { getSwipeDirection, shouldCaptureMonthSwipe, SWIPE_EDGE_GUARD } from '../src/features/MonthGrid'

describe('month grid swipe gestures', () => {
  it('captures horizontal swipes away from the left system-back edge', () => {
    expect(shouldCaptureMonthSwipe(SWIPE_EDGE_GUARD, -40, 0)).toBe(false)
    expect(shouldCaptureMonthSwipe(100, 10, 0)).toBe(false)
    expect(shouldCaptureMonthSwipe(100, 20, 20)).toBe(false)
    expect(shouldCaptureMonthSwipe(100, -40, 10)).toBe(true)
    expect(shouldCaptureMonthSwipe(100, 40, -10)).toBe(true)
  })

  it('chooses direction from distance or velocity', () => {
    expect(getSwipeDirection(-60, 0)).toBe('next')
    expect(getSwipeDirection(-20, -0.6)).toBe('next')
    expect(getSwipeDirection(60, 0)).toBe('previous')
    expect(getSwipeDirection(20, 0.6)).toBe('previous')
    expect(getSwipeDirection(-30, -0.1)).toBeNull()
    expect(getSwipeDirection(10, 0.9)).toBeNull()
  })
})
