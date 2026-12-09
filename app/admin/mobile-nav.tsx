'use client'

import { useState } from 'react'
import { MenuIcon } from 'lucide-react'
import { Wordmark } from '@/components/wordmark'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { CurrentSidebarNav } from './sidebar-nav'

/** On phones, the sidebar slides out from the menu button in the top bar. */
export function MobileNav() {
  const [open, setOpen] = useState(false)

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="-ml-2 md:hidden" />}>
        <MenuIcon />
        <span className="sr-only">Open menu</span>
      </SheetTrigger>
      <SheetContent side="left" className="gap-0 bg-sidebar">
        <div className="flex h-14 shrink-0 items-center border-b px-5">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <Wordmark />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-5">
          <CurrentSidebarNav onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  )
}
