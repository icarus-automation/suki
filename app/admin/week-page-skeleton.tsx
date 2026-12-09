import { Skeleton } from '@/components/ui/skeleton'

/** A week's page while it loads: header, a summary, and lists. */
export function WeekPageSkeleton() {
  return (
    <div>
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-2 mb-6 h-4 w-full max-w-md" />
      <div className="space-y-8">
        <Skeleton className="h-28 w-full rounded-lg" />
        <Skeleton className="h-48 w-full rounded-lg" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    </div>
  )
}
