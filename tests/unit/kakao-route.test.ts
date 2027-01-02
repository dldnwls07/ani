import { describe, expect, it } from 'vitest'
import { getKakaoRouteLinks } from '@/domain/course/utils/kakaoRoute'
import { getPlacesInOrder } from '@/hooks/useDayRoute'
import type { Schedule } from '@/domain/schedule/entities/Schedule'

const stops = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ name: `곳${i + 1}`, lat: 37 + i, lng: 127 }))
const decoded = (...args: Parameters<typeof getKakaoRouteLinks>) =>
  getKakaoRouteLinks(...args).map(({ url }) => decodeURIComponent(url))

describe('getKakaoRouteLinks', () => {
  it('puts a walk or a drive into one link', () => {
    expect(decoded(stops(3), 'CAR')).toEqual([
      'https://map.kakao.com/link/by/car/곳1,37,127/곳2,38,127/곳3,39,127',
    ])
    expect(decoded(stops(2), null)[0]).toContain('/by/walk/')
  })

  it('splits public transport into parts, and a long day after seven places', () => {
    expect(decoded(stops(3), 'TRANSIT')).toEqual([
      'https://map.kakao.com/link/by/traffic/곳1,37,127/곳2,38,127',
      'https://map.kakao.com/link/by/traffic/곳2,38,127/곳3,39,127',
    ])
    expect(getKakaoRouteLinks(stops(8), 'WALK').map(({ from, to }) => `${from}-${to}`)).toEqual([
      '곳1-곳7',
      '곳7-곳8',
    ])
  })

  it('skips places without a position and keeps separators out of names', () => {
    expect(getKakaoRouteLinks([{ name: '모름' }, ...stops(1)], 'WALK')).toEqual([])
    const [a, b] = stops(2)
    expect(decoded([{ ...a, name: 'A/B, C' }, b], 'WALK')[0]).toContain('/A B  C,37,127/곳2')
  })
})

describe('getPlacesInOrder', () => {
  const schedule = (hour: number, name: string | null, rest: object = {}) =>
    ({
      scheduleType: 'SHARED',
      isAllDay: false,
      startDatetime: `2027-01-02T${hour}:00:00Z`,
      locationData: name === null ? null : { name },
      ...rest,
    }) as Schedule

  it('takes the places of shared, timed schedules by time', () => {
    expect(
      getPlacesInOrder([
        schedule(14, '서울숲'),
        schedule(12, '어니언 성수'),
        schedule(13, '병원', { scheduleType: 'PRIVATE' }),
        schedule(15, '서울숲'),
        schedule(16, null),
        schedule(10, '제주', { isAllDay: true }),
      ])
    ).toEqual(['어니언 성수', '서울숲'])
  })
})
