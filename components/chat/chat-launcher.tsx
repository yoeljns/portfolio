"use client"

import { useState } from "react"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { MessageCircle } from "lucide-react"
import { ChatPanel, createChat } from "./chat-panel"

/** Floating analyst-chat button, available on every dashboard page. */
export function ChatLauncher() {
  const [open, setOpen] = useState(false)
  // Hoisted here (the launcher stays mounted) so the conversation survives
  // the sheet closing and reopening.
  const [chat] = useState(createChat)
  const pathname = usePathname()
  if (pathname.startsWith("/chat")) return null

  return (
    <>
      <Button
        size="icon"
        className="fixed bottom-5 right-5 z-40 h-12 w-12 rounded-full shadow-lg"
        onClick={() => setOpen(true)}
        aria-label="Open analyst chat"
      >
        <MessageCircle className="h-5 w-5" />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Analyst Chat</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1">
            <ChatPanel compact chat={chat} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
