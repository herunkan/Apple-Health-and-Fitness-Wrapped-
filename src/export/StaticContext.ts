import { createContext } from 'react'

/**
 * True while a card is rendered for an image export: count-ups show their
 * final number and nothing animates.
 */
export const StaticContext = createContext(false)
