import { createContext } from 'react'
import { colors } from './theme'

/** The color behind the current content, for anything that has to blend into it. */
export const SurfaceColor = createContext<string>(colors.surface)
