import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from '@/lib/share/og-image'
import { billLinkPreview } from './preview'

export const alt = 'Suki bill'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

/** A bill link's preview image: whose bill and which week, never the amount or whether it is paid. */
export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return ogImage(await billLinkPreview(token), { cacheControl: 'private, max-age=3600' })
}
