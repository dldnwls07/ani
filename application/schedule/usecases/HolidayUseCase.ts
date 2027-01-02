// ============================================================
// HolidayUseCase - Public holidays from the server, kept on the phone (Pure Application layer)
// ============================================================
import { HolidayYears, parseHolidayYears, PublishedHolidays } from '@/domain/shared/holidays'
import type { IApiClient } from '@/domain/shared/ports/IApiClient'
import type { IDeviceStorage } from '@/domain/shared/ports/IDeviceStorage'
import type { Result } from '@/domain/shared/types'

const STORAGE_KEY = 'holidays:v1'
const CHECK_EVERY_MS = 24 * 60 * 60 * 1000

interface Saved {
  readonly years: HolidayYears
  readonly checkedAt: number
}

export class HolidayUseCase {
  constructor(
    private readonly apiClient: IApiClient,
    private readonly getStorage: () => IDeviceStorage
  ) {}

  async getSaved(): Promise<HolidayYears> {
    return (await this.read()).years
  }

  /** Asks the server once a day. Years it does not answer with stay as they were. */
  async refresh(now: number = Date.now()): Promise<Result<HolidayYears>> {
    const saved = await this.read()
    const age = now - saved.checkedAt
    if (age >= 0 && age < CHECK_EVERY_MS) return { data: saved.years, error: null }

    const { data, error } = await this.apiClient.post<{ data?: Partial<PublishedHolidays> }>('/api/holidays', {})
    if (error !== null) return { data: null, error }
    const years = { ...saved.years, ...parseHolidayYears(data.data?.years) }
    await this.save({ years, checkedAt: data.data?.isComplete === true ? now : saved.checkedAt })
    return { data: years, error: null }
  }

  /** A phone that cannot keep them still shows them until the app closes. */
  private async save(saved: Saved): Promise<void> {
    try {
      await this.getStorage().setItem(STORAGE_KEY, JSON.stringify(saved))
    } catch (error) {
      console.error(error)
    }
  }

  private async read(): Promise<Saved> {
    try {
      const raw = JSON.parse((await this.getStorage().getItem(STORAGE_KEY)) ?? '{}') as Partial<Saved>
      return { years: parseHolidayYears(raw.years), checkedAt: Number(raw.checkedAt) || 0 }
    } catch {
      return { years: {}, checkedAt: 0 }
    }
  }
}
