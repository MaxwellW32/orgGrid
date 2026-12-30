import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { aiEngine } from "@/lib/ai/engine";
import { askLocalClaude } from "@/lib/ai/local";
import { errorFields, log } from "@/lib/log";

// The one place the app talks to Claude. A question and the shape of the answer go in, a checked answer comes out,
// whichever way it was asked. Nothing is written here: a person looks at every suggestion before it is added.

/** Something to tell the person; anything else is logged and becomes a general message. */
export class AiError extends Error {}

type Question<S extends z.ZodType> = { name: string; system: string; prompt: string; schema: S; effort?: "low" | "medium" };

export async function askAi<S extends z.ZodType>({ name, system, prompt, schema, effort = "low" }: Question<S>): Promise<z.infer<S>> {
  const engine = aiEngine();
  if (!engine) throw new AiError("AI is switched off here.");
  const started = Date.now();
  const answer = engine.via === "local" ? await viaLocal({ system, prompt, schema, effort, model: engine.model }) : await viaApi({ system, prompt, schema, effort, model: engine.model });
  // The same check for both ways, so what works on a laptop works on the server.
  const parsed = schema.safeParse(answer);
  if (!parsed.success) {
    log.error("ai.unreadable", { name, via: engine.via, issues: z.prettifyError(parsed.error).slice(0, 400) });
    throw new AiError("The answer couldn't be read. Try again.");
  }
  log.info("ai.answered", { name, via: engine.via, model: engine.model, ms: Date.now() - started });
  return parsed.data;
}

type Call = { system: string; prompt: string; schema: z.ZodType; effort: "low" | "medium"; model: string };

async function viaLocal({ schema, ...call }: Call): Promise<unknown> {
  const shape: Record<string, unknown> = { ...z.toJSONSchema(schema) };
  delete shape.$schema;
  try {
    return await askLocalClaude({ ...call, schema: shape });
  } catch (error) {
    log.error("ai.local_failed", errorFields(error));
    const message = error instanceof Error ? error.message : "";
    if (message === "timeout") throw new AiError("Claude took too long. Try again.");
    if (/ENOENT/.test(message)) throw new AiError("Claude isn't installed on this computer. Install it, or set LOCAL_CLAUDE_PATH.");
    if (/log ?in|auth|credential/i.test(message)) throw new AiError("Claude on this computer isn't signed in. Open Claude Code and sign in, then try again.");
    if (/limit/i.test(message)) throw new AiError("The Claude plan on this computer has reached its limit for now. Try again later.");
    throw new AiError("Claude on this computer didn't answer. Try again.");
  }
}

async function viaApi({ system, prompt, schema, effort, model }: Call): Promise<unknown> {
  try {
    const message = await new Anthropic().beta.messages.parse({
      model,
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content: prompt }],
      output_config: { format: betaZodOutputFormat(schema), effort },
      // Asks another model when a safety check wrongly declines a harmless contract.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    if (message.stop_reason === "refusal") throw new AiError("Claude declined to read this text.");
    if (message.stop_reason === "max_tokens") throw new AiError("That was too much at once. Ask for a smaller part of it.");
    if (message.stop_reason !== "end_turn") throw new AiError("The answer couldn't be read. Try again.");
    return message.parsed_output;
  } catch (error) {
    if (error instanceof AiError) throw error;
    log.error("ai.api_failed", { model, ...errorFields(error) });
    if (error instanceof Anthropic.AuthenticationError) throw new AiError("The AI key was refused. Ask an admin to check it.");
    if (error instanceof Anthropic.RateLimitError) throw new AiError("AI is busy right now. Try again in a minute.");
    if (error instanceof Anthropic.APIConnectionError) throw new AiError("AI couldn't be reached. Try again.");
    if (error instanceof Anthropic.BadRequestError) throw new AiError("AI couldn't take that request. If it keeps happening, ask an admin to check the AI account.");
    throw new AiError("AI didn't answer. Try again.");
  }
}
