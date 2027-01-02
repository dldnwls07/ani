// ============================================================
// Composition Root - Wires concrete Supabase repositories into UseCases
// ============================================================
import { AuthUseCase } from '@/application/user/usecases/AuthUseCase'
import { SessionBootstrapUseCase } from '@/application/user/usecases/SessionBootstrapUseCase'
import { CoupleUseCase } from '@/application/couple/usecases/CoupleUseCase'
import { AnniversaryUseCase } from '@/application/couple/usecases/AnniversaryUseCase'
import { DeviceCalendarUseCase } from '@/application/schedule/usecases/DeviceCalendarUseCase'
import { HolidayUseCase } from '@/application/schedule/usecases/HolidayUseCase'
import { ReminderUseCase } from '@/application/schedule/usecases/ReminderUseCase'
import { ScheduleCacheUseCase } from '@/application/schedule/usecases/ScheduleCacheUseCase'
import { ScheduleUseCase } from '@/application/schedule/usecases/ScheduleUseCase'
import { CourseSurveyUseCase } from '@/application/course/usecases/CourseSurveyUseCase'
import { DatePlannerUseCase } from '@/application/course/usecases/DatePlannerUseCase'
import { PlaceSearchUseCase } from '@/application/course/usecases/PlaceSearchUseCase'
import { WishlistUseCase } from '@/application/wishlist/usecases/WishlistUseCase'
import { IRealtimeClient } from '@/domain/shared/ports/IRealtimeClient'
import { getRuntimeConfig } from '@/infrastructure/config/runtime'
import { ApiClient } from '@/infrastructure/http/ApiClient'
import { SupabaseRealtimeClient } from '@/infrastructure/supabase/SupabaseRealtimeClient'
import { SupabaseAuthRepository } from '@/infrastructure/supabase/repositories/SupabaseAuthRepository'
import { SupabaseUserRepository } from '@/infrastructure/supabase/repositories/SupabaseUserRepository'
import { SupabaseCoupleRepository } from '@/infrastructure/supabase/repositories/SupabaseCoupleRepository'
import { SupabaseAnniversaryRepository } from '@/infrastructure/supabase/repositories/SupabaseAnniversaryRepository'
import { SupabaseExternalEventRepository } from '@/infrastructure/supabase/repositories/SupabaseExternalEventRepository'
import { SupabaseReminderRepository } from '@/infrastructure/supabase/repositories/SupabaseReminderRepository'
import { SupabaseScheduleRepository } from '@/infrastructure/supabase/repositories/SupabaseScheduleRepository'
import { SupabaseCourseUsageRepository } from '@/infrastructure/supabase/repositories/SupabaseCourseUsageRepository'
import { SupabaseDatePreferenceRepository } from '@/infrastructure/supabase/repositories/SupabaseDatePreferenceRepository'
import { SupabaseWishlistRepository } from '@/infrastructure/supabase/repositories/SupabaseWishlistRepository'

const authRepository = new SupabaseAuthRepository()
const userRepository = new SupabaseUserRepository()
const coupleRepository = new SupabaseCoupleRepository()
const scheduleRepository = new SupabaseScheduleRepository()
const externalEventRepository = new SupabaseExternalEventRepository()
const wishlistRepository = new SupabaseWishlistRepository()
const apiClient = new ApiClient(authRepository)

export const authUseCase = new AuthUseCase(authRepository)
export const sessionBootstrapUseCase = new SessionBootstrapUseCase(
  authRepository,
  userRepository,
  coupleRepository
)
export const coupleUseCase = new CoupleUseCase(coupleRepository)
export const anniversaryUseCase = new AnniversaryUseCase(new SupabaseAnniversaryRepository())
export const scheduleUseCase = new ScheduleUseCase(scheduleRepository)
export const scheduleCacheUseCase = new ScheduleCacheUseCase(() => getRuntimeConfig().deviceStorage)
export const holidayUseCase = new HolidayUseCase(apiClient, () => getRuntimeConfig().deviceStorage)
export const reminderUseCase = new ReminderUseCase(
  new SupabaseReminderRepository(),
  scheduleRepository,
  () => getRuntimeConfig().reminderScheduler
)
export const deviceCalendarUseCase = new DeviceCalendarUseCase(
  () => getRuntimeConfig().deviceCalendar,
  () => getRuntimeConfig().deviceStorage,
  scheduleRepository,
  externalEventRepository
)
export const wishlistUseCase = new WishlistUseCase(wishlistRepository)
export const placeSearchUseCase = new PlaceSearchUseCase(apiClient)

export const datePlannerUseCase = new DatePlannerUseCase(
  scheduleRepository,
  externalEventRepository,
  wishlistRepository,
  apiClient
)
export const courseSurveyUseCase = new CourseSurveyUseCase(
  new SupabaseDatePreferenceRepository(),
  new SupabaseCourseUsageRepository()
)
export const realtimeClient: IRealtimeClient = new SupabaseRealtimeClient()
