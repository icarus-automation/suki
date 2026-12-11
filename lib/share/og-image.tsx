import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { appUrl, type SharePreview } from './share'

// The image of a link preview (lib/share/share.ts): the Suki wordmark, the preview's headline
// and detail, and the site's address, on the brand green. 1200 × 630, the size Messenger,
// Viber, WhatsApp and Facebook show as a large card.

export const OG_SIZE = { width: 1200, height: 630 }
export const OG_CONTENT_TYPE = 'image/png'

const GREEN = '#1F5E3B'
const TINT = '#E8F3EC'

// DM Sans, the app's font, as TTF: the image renderer cannot read the woff2 that next/font
// serves. Read once, when the module loads. License: assets/fonts/OFL.txt.
const [regular, bold] = await Promise.all([
  readFile(join(process.cwd(), 'assets/fonts/DMSans-Regular.ttf')),
  readFile(join(process.cwd(), 'assets/fonts/DMSans-Bold.ttf')),
])

/** Long headlines, like a suki's long name, get smaller type, and are cut short past two lines' worth. */
function headlineStyle(headline: string): { text: string; fontSize: number } {
  const chars = Array.from(headline)
  const text = chars.length > 48 ? `${chars.slice(0, 47).join('').trimEnd()}…` : headline
  const length = Math.min(chars.length, 48)
  const fontSize = length <= 16 ? 104 : length <= 24 ? 88 : length <= 34 ? 74 : 62
  return { text, fontSize }
}

/**
 * The preview image as a PNG. `cacheControl` says how long browsers and chat apps may keep
 * it: previews whose words change with the week must not be kept for long.
 */
export function ogImage(preview: SharePreview, { cacheControl }: { cacheControl?: string } = {}): ImageResponse {
  const headline = headlineStyle(preview.headline)
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 80px',
          backgroundColor: GREEN,
          color: '#FFFFFF',
          fontFamily: 'DM Sans',
          position: 'relative',
        }}
      >
        {/* Two soft rings in the corner, the only decoration. */}
        <div
          style={{
            position: 'absolute',
            top: -220,
            right: -160,
            width: 620,
            height: 620,
            borderRadius: 9999,
            border: `72px solid rgba(232, 243, 236, 0.07)`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 30,
            right: 90,
            width: 120,
            height: 120,
            borderRadius: 9999,
            backgroundColor: 'rgba(232, 243, 236, 0.10)',
          }}
        />

        <div style={{ display: 'flex', fontSize: 60, fontWeight: 700, letterSpacing: -1.5, color: TINT }}>Suki</div>

        <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 1000 }}>
          <div
            style={{
              display: 'flex',
              fontSize: headline.fontSize,
              fontWeight: 700,
              lineHeight: 1.05,
              letterSpacing: -2,
            }}
          >
            {headline.text}
          </div>
          {preview.detail && (
            <div style={{ display: 'flex', marginTop: 28, fontSize: 44, color: TINT }}>{preview.detail}</div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', fontSize: 30, color: 'rgba(232, 243, 236, 0.75)' }}>
          <div style={{ width: 40, height: 6, borderRadius: 3, backgroundColor: TINT, marginRight: 20 }} />
          {appUrl().host}
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: 'DM Sans', data: regular, weight: 400, style: 'normal' },
        { name: 'DM Sans', data: bold, weight: 700, style: 'normal' },
      ],
      headers: cacheControl ? { 'cache-control': cacheControl } : undefined,
    },
  )
}
