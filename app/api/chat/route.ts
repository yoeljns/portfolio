import { streamText, convertToModelMessages, type UIMessage } from "ai"
import { model } from "@/lib/llm/client"
import { buildChatContext, CHAT_SYSTEM } from "@/lib/llm/chatContext"

export const maxDuration = 60
export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json()
  const context = await buildChatContext()

  const result = streamText({
    model,
    system: `${CHAT_SYSTEM}\n\nCONTEXT:\n${context}`,
    messages: convertToModelMessages(messages.slice(-12)),
  })
  return result.toUIMessageStreamResponse()
}
