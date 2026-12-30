import "server-only";

// What a statement of work says, read from the file, so people can check it and AI can use it.

/** Null when the file has no text to read: a scan, or the old .doc format. */
export async function textOfFile(fileName: string, data: Buffer): Promise<string | null> {
  const extension = fileName.toLowerCase().split(".").at(-1);
  let text = "";
  try {
    if (extension === "pdf") {
      const { extractText } = await import("unpdf");
      text = (await extractText(new Uint8Array(data), { mergePages: false })).text.join("\n\n");
    } else if (extension === "docx") {
      const mammoth = await import("mammoth");
      // Through HTML, not its plain text: that drops line breaks and pulls every table cell onto its own line.
      text = textOfHtml((await (mammoth.default ?? mammoth).convertToHtml({ buffer: data })).value);
    } else if (extension === "txt" || extension === "md") {
      text = data.toString("utf8");
    }
  } catch {
    return null; // Damaged or locked with a password: the same to the person as no text.
  }
  return tidyText(text) || null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

/** The plain HTML mammoth writes, as text: a table row on one line, a list item after a dash. */
export function textOfHtml(html: string): string {
  return html
    .replace(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g, (_, cell: string) => `${cell.replace(/<\/p>\s*<p[^>]*>|<br\s*\/?>/g, " ").replace(/<\/?p[^>]*>/g, "")} | `)
    .replace(/(?: \| )?<\/tr>/g, "\n")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<li[^>]*>/g, "- ")
    .replace(/<\/li>/g, "\n")
    .replace(/<\/(?:p|h\d|ul|ol|table)>/g, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name]);
}

/** Postgres refuses the null character; Word leaves long runs of empty lines. */
export function tidyText(text: string): string {
  return text
    .replaceAll("\u0000", "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
