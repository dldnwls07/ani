import type { PlaceResult } from '@/infrastructure/places/placeValidator'

const PROVINCE = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)/
/** "성수1동" → 성수. 홍대입구 ends like a district but is not one. */
const DISTRICT_NAME = /^(.{2,}?)\d*(동|구|시|군|읍|면)$/

const getAddresses = ({ address, roadAddress }: PlaceResult) => `${address} ${roadAddress ?? ''}`

/** The two map services differ: 서울특별시 and 서울, 충청남도 and 충남. */
function getProvince(place: PlaceResult): string {
  const first = (place.roadAddress || place.address).trim().split(/\s+/)[0] ?? ''
  const long = /^(충청|전라|경상)([남북])도$/.exec(first)
  return long ? `${long[1][0]}${long[2]}` : first.slice(0, 2)
}

const getDistrict = (place: PlaceResult) =>
  (place.roadAddress || place.address).trim().split(/\s+/)[1] ?? ''

function getMostCommon(values: string[]): string | undefined {
  const count = (value: string) => values.filter((other) => other === value).length
  return [...values].sort((a, b) => count(b) - count(a))[0]
}

/**
 * The places that belong to one outing: in the area the couple asked for when its name appears in
 * addresses, otherwise in the province most of them share.
 * ponytail: names like 홍대 are in no address, so only the province is checked for those.
 * Distances between coordinates would cover them.
 */
export function keepOneArea(places: PlaceResult[], requestedArea: string): PlaceResult[] {
  const words = requestedArea.split(/\s+/).filter(Boolean)
  const province =
    words.length > 1 || /(시|도)$/.test(words[0] ?? '') ? PROVINCE.exec(words[0])?.[0] : undefined
  const expected = province ?? getMostCommon(places.map(getProvince))
  const inProvince = places.filter((place) => getProvince(place) === expected)

  const last = words[words.length - 1] ?? ''
  if (!last || PROVINCE.test(last)) return inProvince
  const isDistrictName = DISTRICT_NAME.test(last) && !last.endsWith('입구')
  const name = (isDistrictName && DISTRICT_NAME.exec(last)?.[1]) || last
  const districts = new Set(
    inProvince.filter((place) => getAddresses(place).includes(name)).map(getDistrict)
  )
  if (districts.size === 0) return isDistrictName ? [] : inProvince
  return inProvince.filter((place) => districts.has(getDistrict(place)))
}
