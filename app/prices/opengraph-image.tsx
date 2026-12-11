import { OG_CONTENT_TYPE, OG_SIZE, ogImage } from '@/lib/share/og-image'
import { currentPricesPreview } from './preview'

export const alt = 'Suki Weekly Prices'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

/** The price page's preview image, naming the current week. Kept an hour at most: weeks change. */
export default async function Image() {
  return ogImage(await currentPricesPreview(), { cacheControl: 'public, max-age=3600' })
}
