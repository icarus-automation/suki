import { Wordmark } from '@/components/wordmark'

// Bill links. Public and read-only, with no sign-in and no admin sidebar. Suki open their
// bill from Messenger, so like /prices and /o it is laid out for phones first.
export default function BillLinkLayout({ children }: LayoutProps<'/b'>) {
  return (
    <div className="flex flex-1 flex-col bg-surface">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 w-full max-w-md items-center px-4">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-6 pb-8">{children}</main>
    </div>
  )
}
