import type { Metadata } from 'next'
import { formatWeekRange } from '../core/time'

// Link previews: what Messenger, Viber, WhatsApp and other chat apps show when a link to a
// public page is shared. Each preview has a title and description, in the page's Open Graph
// and Twitter tags, and an image with the same words (lib/share/og-image.tsx). Bill previews
// never show an amount or whether it is paid: whoever sees the chat sees the preview.

/** Where the app is served, when NEXT_PUBLIC_APP_URL does not say. */
export const DEFAULT_APP_URL = 'https://suki.icarusautomation.com'

/**
 * The app's own address, which makes preview image links absolute, as chat apps require:
 * NEXT_PUBLIC_APP_URL (https:// is assumed when it gives only the domain), or the
 * production address when it is unset or cannot be read.
 */
export function appUrl(value: string | undefined = process.env.NEXT_PUBLIC_APP_URL): URL {
  const trimmed = value?.trim() ?? ''
  if (trimmed !== '') {
    try {
      const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
      if (url.protocol === 'https:' || url.protocol === 'http:') return url
    } catch {
      // Not an address: the default below.
    }
  }
  return new URL(DEFAULT_APP_URL)
}

/** One page's link preview. */
export type SharePreview = {
  /** The tags' title, e.g. "Suki · Maria’s Order". */
  title: string
  /** The tags' description. */
  description: string
  /** The image's large line, e.g. "Maria’s Order". */
  headline: string
  /** The image's line below it, e.g. "Week of Dec 10 – Dec 15". Null: none. */
  detail: string | null
}

const BRAND = 'Suki'

/** "Maria’s", "Chris’s". */
function possessive(name: string): string {
  return `${name.trim()}’s`
}

/** "Week of Dec 10 – Dec 15", or null before there is a week. */
function weekOf(cutoffAt: Date | null): string | null {
  return cutoffAt ? `Week of ${formatWeekRange(cutoffAt)}` : null
}

/** /prices, for the current week (null before there is one). */
export function pricesPreview(cutoffAt: Date | null): SharePreview {
  const week = weekOf(cutoffAt)
  const about = 'This week’s produce prices and when orders close.'
  return {
    title: `${BRAND} Weekly Prices`,
    description: week ? `${week}. ${about}` : about,
    headline: 'Weekly Prices',
    detail: week,
  }
}

/** /schedule, the staff's guide to the weekly cycle. The same every week. */
export const SCHEDULE_PREVIEW: SharePreview = {
  title: `${BRAND} Weekly Operations Guide`,
  description: 'Today’s stage of the weekly cycle, what to do each day, and when orders close.',
  headline: 'Weekly Operations Guide',
  detail: 'What to do each day, Thursday to Wednesday',
}

/**
 * A suki's order link, /o/<token>, which always opens the current week. `sukiName` is null
 * for a link that does not work or no longer does: its preview says nothing about anyone.
 */
export function orderPreview(sukiName: string | null, cutoffAt: Date | null): SharePreview {
  if (sukiName === null) {
    return {
      title: `${BRAND} · Order link`,
      description: 'Weekly produce orders from Suki.',
      headline: 'Order link',
      detail: null,
    }
  }
  return {
    title: `${BRAND} · ${possessive(sukiName)} Order`,
    description: cutoffAt ? `Your order for the week of ${formatWeekRange(cutoffAt)}.` : 'Your order for this week.',
    headline: `${possessive(sukiName)} Order`,
    detail: weekOf(cutoffAt),
  }
}

/**
 * A bill link, /b/<token>: whose bill and for which week, never its amount or whether it
 * is paid. `sukiName` is null for a link that does not work.
 */
export function billPreview(sukiName: string | null, cutoffAt: Date | null): SharePreview {
  if (sukiName === null || cutoffAt === null) {
    return {
      title: `${BRAND} · Bill`,
      description: 'Weekly produce bills from Suki.',
      headline: 'Bill',
      detail: null,
    }
  }
  return {
    title: `${BRAND} · ${possessive(sukiName)} Bill`,
    description: `Your bill for the week of ${formatWeekRange(cutoffAt)}.`,
    headline: `${possessive(sukiName)} Bill`,
    detail: weekOf(cutoffAt),
  }
}

/**
 * A page's description, Open Graph and Twitter tags for its preview. The image comes from
 * the page's opengraph-image file. Its link, like `path`, is made absolute with the root
 * layout's metadataBase.
 */
export function shareMetadata(preview: SharePreview, path: string): Metadata {
  return {
    description: preview.description,
    openGraph: {
      type: 'website',
      siteName: BRAND,
      url: path,
      title: preview.title,
      description: preview.description,
    },
    twitter: { card: 'summary_large_image', title: preview.title, description: preview.description },
  }
}
