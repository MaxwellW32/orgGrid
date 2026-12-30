import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { textOfFile, textOfHtml, tidyText } = await import("./sow-text");

describe("the text of a statement of work", () => {
  it("keeps line breaks, lists and table rows from a Word document", () => {
    const html = "<h1>Scope</h1><p>Portal<br />Phase 1</p><ul><li>Design</li><li>Build &amp; test</li></ul><table><tr><td><p>Design</p></td><td><p>1 March</p></td></tr></table>";
    expect(tidyText(textOfHtml(html))).toBe("Scope\n\nPortal\nPhase 1\n\n- Design\n- Build & test\n\nDesign | 1 March");
  });
  it("tidies what other programs leave behind", () => expect(tidyText("a\u0000  \r\n\r\n\r\n\r\nb ")).toBe("a\n\nb"));
  it("reads a text file, and says when there is nothing to read", async () => {
    expect(await textOfFile("Contract.TXT", Buffer.from("Hello"))).toBe("Hello");
    expect(await textOfFile("old.doc", Buffer.from("x"))).toBeNull();
    expect(await textOfFile("broken.pdf", Buffer.from("not a pdf"))).toBeNull();
  });
});
