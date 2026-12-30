import { describe, expect, it } from "vitest";
import { aiEngine } from "./engine";

describe("which AI the app asks", () => {
  it("is off with neither set", () => expect(aiEngine({ NODE_ENV: "development" })).toBeNull());
  it("asks the Claude on this computer when the switch is on, even with a key", () =>
    expect(aiEngine({ NODE_ENV: "development", LOCAL_CLAUDE: "on", ANTHROPIC_API_KEY: "k" })?.via).toBe("local"));
  it("never does that in a release", () => {
    expect(aiEngine({ NODE_ENV: "production", LOCAL_CLAUDE: "on" })).toBeNull();
    expect(aiEngine({ NODE_ENV: "production", LOCAL_CLAUDE: "on", ANTHROPIC_API_KEY: "k" })?.via).toBe("api");
  });
});
