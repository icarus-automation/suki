import Image from 'next/image'
import { cn } from '@/lib/core/utils'

const SIZES = {
  sm: { box: 'size-10 text-base', px: 40 },
  md: { box: 'size-12 text-lg', px: 48 },
  lg: { box: 'size-16 text-2xl', px: 64 },
}

/**
 * An item's photo as a small square, or the item's first letter on the brand tint
 * when it has none. Decorative: the item's name is always shown beside it.
 */
export function ItemThumb({
  name,
  photoUrl,
  size = 'sm',
  className,
}: {
  name: string
  photoUrl: string | null
  size?: keyof typeof SIZES
  className?: string
}) {
  const { box, px } = SIZES[size]
  const classes = cn('shrink-0 overflow-hidden rounded-md', box, className)

  if (photoUrl) {
    return (
      <Image src={photoUrl} alt="" width={px} height={px} className={cn(classes, 'bg-muted object-cover')} />
    )
  }
  return (
    <span
      aria-hidden
      className={cn(classes, 'flex items-center justify-center bg-accent font-semibold text-accent-foreground')}
    >
      {Array.from(name.trim())[0]?.toLocaleUpperCase()}
    </span>
  )
}
