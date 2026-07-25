"use client"

import { useEffect, useRef, useState } from "react"
import { Chat, useChat } from "@ai-sdk/react"
import { DefaultChatTransport } from "ai"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2, SendHorizonal, Sparkles } from "lucide-react"

const STARTERS = [
  "What's my biggest risk right now?",
  "Summarize today's reports in 5 bullets",
  "How are my option positions doing?",
  "Is now a good time to add exposure?",
]

export function createChat() {
  return new Chat({ transport: new DefaultChatTransport({ api: "/api/chat" }) })
}

export function ChatPanel({
  compact = false,
  chat,
}: {
  compact?: boolean
  /** Pass a hoisted Chat instance to keep the conversation alive when this
   *  panel unmounts (e.g. the launcher sheet closing). */
  chat?: Chat
}) {
  const [input, setInput] = useState("")
  const [fallbackChat] = useState(createChat)
  const { messages, sendMessage, status } = useChat({ chat: chat ?? fallbackChat })
  const busy = status === "submitted" || status === "streaming"
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  function submit(text: string) {
    const t = text.trim()
    if (!t || busy) return
    sendMessage({ text: t })
    setInput("")
  }

  return (
    <div className={`flex flex-col ${compact ? "h-full" : "h-[calc(100vh-10rem)]"}`}>
      <div className="flex-1 space-y-4 overflow-y-auto p-1">
        {messages.length === 0 && (
          <div className="space-y-3 pt-6 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-primary/60" />
            <p className="text-sm text-muted-foreground">
              Ask anything about your portfolio, today's reports, or the market.
              <br />
              Answers use only your stored data — not financial advice.
            </p>
            <div className="mx-auto flex max-w-md flex-wrap justify-center gap-2">
              {STARTERS.map((s) => (
                <Button
                  key={s}
                  variant="outline"
                  size="sm"
                  className="h-auto whitespace-normal py-1.5 text-xs"
                  onClick={() => submit(s)}
                >
                  {s}
                </Button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
              m.role === "user"
                ? "ml-auto bg-primary text-primary-foreground"
                : "bg-muted/60"
            }`}
          >
            {m.parts.map((part, i) =>
              part.type === "text" ? (
                <p key={i} className="whitespace-pre-wrap">
                  {part.text}
                </p>
              ) : null,
            )}
          </div>
        ))}
        {status === "submitted" && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Reading your data…
          </div>
        )}
        {status === "error" && (
          <p className="text-sm text-destructive">
            Chat failed — check that ANTHROPIC_API_KEY is set, then try again.
          </p>
        )}
        <div ref={bottomRef} />
      </div>
      <form
        className="flex gap-2 border-t pt-3"
        onSubmit={(e) => {
          e.preventDefault()
          submit(input)
        }}
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask your analyst…"
          disabled={busy}
        />
        <Button type="submit" size="icon" disabled={busy || !input.trim()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizonal className="h-4 w-4" />}
        </Button>
      </form>
    </div>
  )
}
