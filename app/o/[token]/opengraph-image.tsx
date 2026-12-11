import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from '@/lib/share/og-image'
import { orderLinkPreview } from './preview'

export const alt = 'Suki order'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

/**
 * An order link's preview image. Personal, like the link: kept by the one who opened it
 * only, and for an hour at most, since the link moves to each new week.
 */
export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return ogImage(await orderLinkPreview(token), { cacheControl: 'private, max-age=3600' })
}
