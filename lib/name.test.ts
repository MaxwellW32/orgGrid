import { describe, expect, it } from "vitest";
import { senderFor } from "@/lib/mail/config";
import { isTestEmail, personaEmails } from "@/lib/test-mode";

describe("the app's name", () => {
  it("is who every email comes from, whatever name EMAIL_FROM carries", () => {
    expect(senderFor("Old name <info@example.com>", undefined)).toBe("PlanHR <info@example.com>");
    expect(senderFor("info@example.com", "other@example.com")).toBe("PlanHR <info@example.com>");
    expect(senderFor(undefined, "account@example.com")).toBe("PlanHR <account@example.com>");
  });
  it("test accounts seeded before the rename still count as test accounts", () => {
    for (const email of personaEmails("admin")) expect(isTestEmail(email)).toBe(true);
    expect(isTestEmail("lorna@planhr.test.example.com")).toBe(false);
  });
});
