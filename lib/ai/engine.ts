// Which Claude the app asks, decided in one place. Two ways, same prompts and same answers:
//   local  the Claude command line on this computer, signed in with its owner's own plan. For trying things out without
//          paying for the API. LOCAL_CLAUDE=on, development only.
//   api    Anthropic's API, with ANTHROPIC_API_KEY. What a server uses.
// With neither, the AI buttons don't show and everything is planned by hand.

export type AiEngine = { via: "local" | "api"; model: string };

export function aiEngine(env: Record<string, string | undefined> = process.env): AiEngine | null {
  const model = env.AI_MODEL || "claude-opus-5-6";
  if (env.LOCAL_CLAUDE === "on" && env.NODE_ENV !== "production") return { via: "local", model };
  if (env.ANTHROPIC_API_KEY) return { via: "api", model };
  return null;
}

export const aiOn = () => aiEngine() !== null;
