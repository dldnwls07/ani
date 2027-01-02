import { serverDeps } from '@/infrastructure/di/server'
import { createLocatePlacesHandler } from '@/infrastructure/api/handlers/locatePlaces'

export const POST = createLocatePlacesHandler(serverDeps)
