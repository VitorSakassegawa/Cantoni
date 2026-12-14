'use client'

import dynamic from 'next/dynamic'
import type { Options } from 'react-markdown'

/**
 * react-markdown and its parser are large and only matter once there is AI
 * text on screen. Loading them on demand keeps them out of the first bundle
 * of every lesson list (AulaRow renders on each row).
 */
const Markdown = dynamic<Options>(() => import('react-markdown'))

export default Markdown
