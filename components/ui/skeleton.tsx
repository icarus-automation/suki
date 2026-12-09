import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      // The border color shows on both white cards and the light surface behind them.
      className={cn("animate-pulse rounded-md bg-border/70", className)}
      {...props}
    />
  )
}

export { Skeleton }
