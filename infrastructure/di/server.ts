// ============================================================
// Composition Root of the API routes. Never imported by the apps.
// ============================================================
import { createGeminiClient } from '@/infrastructure/ai/geminiClient'
import { createPlannerModel } from '@/infrastructure/ai/plannerModel'
import { verifySupabaseToken } from '@/infrastructure/api/authGuard'
import { databaseCourseQuota } from '@/infrastructure/api/courseQuota'
import { CourseDeps } from '@/infrastructure/api/handlers/datePlanner'
import { createRateLimiter } from '@/infrastructure/api/rateLimiter'

export const serverDeps: CourseDeps = {
  verifyToken: verifySupabaseToken,
  rateLimiter: createRateLimiter(),
  quota: databaseCourseQuota,
  model: createPlannerModel(createGeminiClient()),
}
