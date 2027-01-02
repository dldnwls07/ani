// ============================================================
// Composition Root of the API routes. Never imported by the apps.
// ============================================================
import { createGeminiClient } from '@/infrastructure/ai/geminiClient'
import { createPlannerModel } from '@/infrastructure/ai/plannerModel'
import { verifySupabaseToken } from '@/infrastructure/api/authGuard'
import { databaseCourseQuota } from '@/infrastructure/api/courseQuota'
import { CourseDeps } from '@/infrastructure/api/handlers/datePlanner'
import { HolidayDeps } from '@/infrastructure/api/handlers/holidays'
import { createRateLimiter } from '@/infrastructure/api/rateLimiter'
import { createHolidaySource } from '@/infrastructure/holidays/kasiHolidays'

export const serverDeps: CourseDeps & HolidayDeps = {
  verifyToken: verifySupabaseToken,
  rateLimiter: createRateLimiter(),
  quota: databaseCourseQuota,
  model: createPlannerModel(createGeminiClient()),
  loadHolidays: createHolidaySource(),
}
