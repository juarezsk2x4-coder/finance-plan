/**
 * Shared Anthropic client + response-handling helpers used by every agent
 * route. Centralized so retry/parsing behavior changes happen in one place.
 */

import Anthropic from "@anthropic-ai/sdk";

let client;

/** Lazily construct a singleton Anthropic client from ANTHROPIC_API_KEY. */
export function getAnthropicClient() {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY is not set. Add it in Vercel Project Settings -> Environment Variables."
      );
    }
    client = new Anthropic({ apiKey });
  }
  return client;
}

/**
 * Strips a ```json ... ``` or ``` ... ``` fence from a model response,
 * returning the inner text unchanged if no fence is present.
 */
export function stripCodeFence(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  return fenced ? fenced[1].trim() : text.trim();
}

/**
 * Pulls the final text block out of a Claude response:
 *  - end_turn / stop_sequence with one text block -> that text
 *  - multiple content blocks -> the LAST text block (not the first)
 *  - max_tokens -> throws a clear, catchable error instead of parsing a
 *    truncated JSON blob
 *  - any other stop_reason -> throws with the stop_reason included
 */
export function extractFinalText(message) {
  if (message.stop_reason === "max_tokens") {
    throw new Error(
      "Claude response was truncated (stop_reason=max_tokens). Increase max_tokens or shorten the prompt/context."
    );
  }
  if (message.stop_reason !== "end_turn" && message.stop_reason !== "stop_sequence") {
    throw new Error(`Unexpected stop_reason from Claude: ${message.stop_reason}`);
  }

  const textBlocks = (message.content || []).filter((block) => block.type === "text");
  if (textBlocks.length === 0) {
    throw new Error("Claude response contained no text block to parse.");
  }
  return textBlocks[textBlocks.length - 1].text;
}

/**
 * Calls Claude with a system prompt + user content, and returns parsed JSON.
 * Throws a descriptive error (never a raw parse exception) on malformed
 * JSON so route handlers can turn it into a clean 502 instead of a 500.
 */
export async function callAgentForJson({
  system,
  userContent,
  model = "claude-sonnet-5",
  maxTokens = 4096,
  temperature = 0.4,
}) {
  const anthropic = getAnthropicClient();

  const message = await anthropic.messages.create({
    model,
    max_tokens: maxTokens,
    temperature,
    system,
    messages: [{ role: "user", content: userContent }],
  });

  const rawText = extractFinalText(message);
  const jsonText = stripCodeFence(rawText);

  try {
    return JSON.parse(jsonText);
  } catch (err) {
    throw new Error(
      `Failed to parse JSON from ${model} response: ${err.message}\n--- raw text (first 500 chars) ---\n${jsonText.slice(
        0,
        500
      )}`
    );
  }
}
