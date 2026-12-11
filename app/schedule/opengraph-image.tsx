import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from '@/lib/share/og-image'
import { SCHEDULE_PREVIEW } from '@/lib/share/share'

export const alt = 'Suki Weekly Operations Guide'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

/** The schedule's preview image. The same every week, so it is made once, at build time. */
export default function Image() {
  return ogImage(SCHEDULE_PREVIEW)
}
