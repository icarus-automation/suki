import { describe, expect, it } from 'vitest'
import {
  appUrl,
  billPreview,
  DEFAULT_APP_URL,
  orderPreview,
  pricesPreview,
  SCHEDULE_PREVIEW,
  shareMetadata,
  type SharePreview,
} from './share'

// Saturday, Dec 12, 2026, 4:00 PM in Manila: the week of Thursday Dec 10 to Tuesday Dec 15.
const cutoffAt = new Date('2026-12-12T08:00:00Z')

/** Everything a preview says, as one text. */
function words(preview: SharePreview): string {
  return [preview.title, preview.description, preview.headline, preview.detail].join('\n')
}

describe('appUrl', () => {
  it('uses NEXT_PUBLIC_APP_URL', () => {
    expect(appUrl('https://suki.example.com').href).toBe('https://suki.example.com/')
    expect(appUrl('http://localhost:3000').href).toBe('http://localhost:3000/')
  })

  it('assumes https when only the domain is given', () => {
    expect(appUrl('suki.example.com').href).toBe('https://suki.example.com/')
    expect(appUrl('  suki.example.com/  ').href).toBe('https://suki.example.com/')
  })

  it.each([undefined, '', '   ', 'https://', 'ftp://suki.example.com', 'javascript:alert(1)'])(
    'falls back to the production address for %j',
    (value) => {
      expect(appUrl(value).href).toBe(`${DEFAULT_APP_URL}/`)
    },
  )

  it('is https by default, as Messenger and Viber require for images', () => {
    expect(appUrl(undefined).protocol).toBe('https:')
  })
})

describe('pricesPreview', () => {
  it('names the current week', () => {
    expect(pricesPreview(cutoffAt)).toEqual({
      title: 'Suki Weekly Prices',
      description: 'Week of Dec 10 – Dec 15. This week’s produce prices and when orders close.',
      headline: 'Weekly Prices',
      detail: 'Week of Dec 10 – Dec 15',
    })
  })

  it('still reads well before the first week', () => {
    expect(pricesPreview(null)).toMatchObject({
      description: 'This week’s produce prices and when orders close.',
      detail: null,
    })
  })
})

describe('SCHEDULE_PREVIEW', () => {
  it('is the weekly operations guide', () => {
    expect(SCHEDULE_PREVIEW.title).toBe('Suki Weekly Operations Guide')
  })
})

describe('orderPreview', () => {
  it('names the suki and the week', () => {
    expect(orderPreview('Maria', cutoffAt)).toEqual({
      title: 'Suki · Maria’s Order',
      description: 'Your order for the week of Dec 10 – Dec 15.',
      headline: 'Maria’s Order',
      detail: 'Week of Dec 10 – Dec 15',
    })
  })

  it('leaves out the week before there is one', () => {
    expect(orderPreview('Maria', null)).toMatchObject({ description: 'Your order for this week.', detail: null })
  })

  it('says nothing about anyone for a link that does not work', () => {
    const preview = orderPreview(null, cutoffAt)
    expect(preview.title).toBe('Suki · Order link')
    expect(words(preview)).not.toMatch(/Maria|Dec|error|not found|archived/i)
  })
})

describe('billPreview', () => {
  it('names the suki and the week', () => {
    expect(billPreview('Pandesal Sa Ulap', cutoffAt)).toEqual({
      title: 'Suki · Pandesal Sa Ulap’s Bill',
      description: 'Your bill for the week of Dec 10 – Dec 15.',
      headline: 'Pandesal Sa Ulap’s Bill',
      detail: 'Week of Dec 10 – Dec 15',
    })
  })

  it('never shows an amount or whether it is paid', () => {
    expect(words(billPreview('Maria', cutoffAt))).not.toMatch(/₱|PHP|\d+\.\d{2}|paid|unpaid|total|amount/i)
  })

  it('says nothing about anyone for a link that does not work', () => {
    const preview = billPreview(null, null)
    expect(preview.title).toBe('Suki · Bill')
    expect(words(preview)).not.toMatch(/Maria|Dec|error|not found/i)
  })
})

describe('shareMetadata', () => {
  it('puts the same title and description in the Open Graph and Twitter tags, as a large-image card', () => {
    expect(shareMetadata(orderPreview('Maria', cutoffAt), '/o/abc')).toEqual({
      description: 'Your order for the week of Dec 10 – Dec 15.',
      openGraph: {
        type: 'website',
        siteName: 'Suki',
        url: '/o/abc',
        title: 'Suki · Maria’s Order',
        description: 'Your order for the week of Dec 10 – Dec 15.',
      },
      twitter: {
        card: 'summary_large_image',
        title: 'Suki · Maria’s Order',
        description: 'Your order for the week of Dec 10 – Dec 15.',
      },
    })
  })

  it('leaves the images to the page’s opengraph-image file', () => {
    const metadata = shareMetadata(SCHEDULE_PREVIEW, '/schedule')
    expect(metadata.openGraph).not.toHaveProperty('images')
    expect(metadata.twitter).not.toHaveProperty('images')
  })
})
