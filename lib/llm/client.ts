import { createAnthropic } from "@ai-sdk/anthropic"
import { MODEL_ID } from "@/lib/config"

const anthropic = createAnthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
})

/**
 * Note: claude-sonnet-5 rejects non-default temperature/topP/topK,
 * so no sampling params are set anywhere.
 */
export const model = anthropic(MODEL_ID)
