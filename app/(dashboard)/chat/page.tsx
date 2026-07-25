import { ChatPanel } from "@/components/chat/chat-panel"

export const dynamic = "force-dynamic"

export default function ChatPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-3 text-2xl font-semibold">Analyst Chat</h1>
      <ChatPanel />
    </div>
  )
}
