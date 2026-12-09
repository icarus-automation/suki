'use client'

import { useRouter } from 'next/navigation'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export type WeekOption = { value: string; label: string }

/** Switches a week's page (orders, packing, bills…) to another week: `basePath`/<weekId>. */
export function WeekPicker({ weeks, value, basePath }: { weeks: WeekOption[]; value: string; basePath: string }) {
  const router = useRouter()

  return (
    <Select
      items={weeks}
      value={value}
      onValueChange={(weekId) => {
        if (weekId && weekId !== value) router.push(`${basePath}/${weekId}`)
      }}
    >
      <SelectTrigger aria-label="Week" className="w-full bg-background sm:w-60">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {weeks.map((week) => (
          <SelectItem key={week.value} value={week.value}>
            {week.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
