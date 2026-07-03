import { NextResponse } from "next/server"
import { generateText } from "ai"
import { model } from "@/lib/llm/client"

export const maxDuration = 60
export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  const { text, context } = await req.json().catch(() => ({}))
  if (!text || typeof text !== "string") {
    return NextResponse.json({ error: "text required" }, { status: 400 })
  }
  try {
    const { text: explanation } = await generateText({
      model,
      system:
        "You explain financial analysis to complete beginners. Rewrite the given text in plain, friendly language in 3-6 short sentences. Keep all the numbers, but explain what each one means using everyday comparisons. No jargon without an immediate explanation.",
      prompt: `${context ? `Context: ${context}\n\n` : ""}Explain this simply:\n\n${text.slice(0, 4000)}`,
    })
    return NextResponse.json({ explanation })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    )
  }
}
