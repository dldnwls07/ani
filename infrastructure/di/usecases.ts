// ============================================================
// Composition Root - Wires concrete Supabase repositories into UseCases
// ============================================================
import { AuthUseCase } from '@/application/user/usecases/AuthUseCase'
import { CoupleUseCase } from '@/application/couple/usecases/CoupleUseCase'
import { ScheduleUseCase } from '@/application/schedule/usecases/ScheduleUseCase'
import { WishlistUseCase } from '@/application/wishlist/usecases/WishlistUseCase'
import { SupabaseAuthRepository } from '@/infrastructure/supabase/repositories/SupabaseAuthRepository'
import { SupabaseCoupleRepository } from '@/infrastructure/supabase/repositories/SupabaseCoupleRepository'
import { SupabaseScheduleRepository } from '@/infrastructure/supabase/repositories/SupabaseScheduleRepository'
import { SupabaseWishlistRepository } from '@/infrastructure/supabase/repositories/SupabaseWishlistRepository'

export const authUseCase = new AuthUseCase(new SupabaseAuthRepository())
export const coupleUseCase = new CoupleUseCase(new SupabaseCoupleRepository())
export const scheduleUseCase = new ScheduleUseCase(new SupabaseScheduleRepository())
export const wishlistUseCase = new WishlistUseCase(new SupabaseWishlistRepository())
