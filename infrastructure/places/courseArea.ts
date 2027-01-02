import type { PlaceResult } from '@/infrastructure/places/placeValidator'

const PROVINCE = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)/
/** "성수1동" → 성수. */
const DISTRICT_NAME = /^(.{2,}?)\d*(동|구|시|군|읍|면)$/
/** Endings that look like a district but are in no address: 홍대입구, 동탄신도시. */
const NICKNAME_ENDING = /(입구|\d*번?출구|신도시)$/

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

/** The narrowest word of what the couple typed, as it would appear in an address. */
function parseArea(requestedArea: string) {
  const words = requestedArea.split(/\s+/).filter(Boolean)
  const last = words[words.length - 1] ?? ''
  const isNickname = NICKNAME_ENDING.test(last)
  const plain = last.replace(NICKNAME_ENDING, '') || last
  const district = isNickname ? undefined : DISTRICT_NAME.exec(plain)?.[1]
  return {
    /** Given only when it is clear: 광주 alone may be the city or the one in 경기. */
    province:
      words.length > 1 || /(시|도)$/.test(last) ? PROVINCE.exec(words[0])?.[0] : undefined,
    name: PROVINCE.test(last) ? '' : (district ?? plain),
    isDistrict: district !== undefined && !PROVINCE.test(last),
  }
}

/** Whether the address names the requested area. Nicknames such as 홍대 never do. */
export function isInArea(place: PlaceResult, requestedArea: string): boolean {
  const { province, name } = parseArea(requestedArea)
  return (
    (!province || getProvince(place) === province) && (!name || getAddresses(place).includes(name))
  )
}

/**
 * The places that belong to one outing: in the districts of the area the couple asked for when its
 * name appears in addresses, otherwise in the province most of them share.
 * ponytail: for names like 홍대 only the province is checked. Distances between coordinates would
 * cover them.
 */
export function keepOneArea(places: PlaceResult[], requestedArea: string): PlaceResult[] {
  const { province, name, isDistrict } = parseArea(requestedArea)
  const named = name ? places.filter((place) => isInArea(place, requestedArea)) : []
  if (named.length === 0 && isDistrict) return []

  const expected =
    province ?? getMostCommon((named.length > 0 ? named : places).map(getProvince))
  const districts = new Set(named.map(getDistrict))
  return places.filter(
    (place) =>
      getProvince(place) === expected && (districts.size === 0 || districts.has(getDistrict(place)))
  )
}
