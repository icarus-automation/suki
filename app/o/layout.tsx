import { Wordmark } from '@/components/wordmark'

// Suki order links. Public, with no sign-in and no admin sidebar. Suki open their
// link from Messenger, so like /prices it is laid out for phones first.
export default function OrderLinkLayout({ children }: LayoutProps<'/o'>) {
  return (
    <div className="flex flex-1 flex-col bg-surface">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 w-full max-w-md items-center px-4">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-6">{children}</main>
    </div>
  )
}
