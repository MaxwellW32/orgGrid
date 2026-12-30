import { APP_NAME, COMPANY_NAME } from "@/lib/constants";
import type { MailMessage } from "./provider";

// Emails cannot read globals.css, so the brand colours are literal here (keep in step with it).
const BRAND = "#1d3df0";

export function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

/** Every email looks the same: the app's name, a heading, a line or two, one button, and a small note under it. */
function layout({ heading, lines = [], button, url, note }: { heading: string; lines?: string[]; button: string; url: string; note: string }): string {
  const safe = escapeHtml(url);
  return `
  <div style="background:#f7f8fc;padding:32px 16px;font-family:'Hanken Grotesk',Arial,sans-serif;">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #d8ddec;border-radius:8px;padding:28px;">
      <p style="margin:0 0 16px;font-size:16px;font-weight:600;color:${BRAND};">${APP_NAME}</p>
      <h1 style="margin:0 0 12px;font-size:20px;color:#0a1033;">${escapeHtml(heading)}</h1>${lines.map((line) => `
      <p style="margin:0 0 12px;font-size:16px;line-height:24px;color:#0a1033;">${escapeHtml(line)}</p>`).join("")}
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:20px 0 8px;"><tr>
        <td bgcolor="${BRAND}" style="background-color:${BRAND};border-radius:6px;">
          <a href="${safe}" style="display:inline-block;padding:11px 20px;font-size:16px;font-weight:600;color:#ffffff;background-color:${BRAND};border-radius:6px;text-decoration:none;">${escapeHtml(button)}</a>
        </td></tr></table>
      <p style="margin:0 0 16px;font-size:13px;color:#5a6280;word-break:break-all;">Or copy this link into your browser:<br><a href="${safe}" style="color:${BRAND};">${safe}</a></p>
      <p style="margin:0;font-size:13px;color:#5a6280;">${escapeHtml(note)}</p>
    </div>
  </div>`;
}

export function magicLinkEmail({ to, url }: { to: string; url: string }): MailMessage {
  return {
    to,
    subject: `Your ${APP_NAME} sign-in link`,
    text: `Sign in to ${APP_NAME}:\n${url}\n\nThe link works once and expires in an hour. If you didn't ask for it, ignore this email.`,
    html: layout({ heading: `Sign in to ${APP_NAME}`, button: "Sign in", url, note: "The link works once and expires in an hour. If you didn't ask for it, you can ignore this email." }),
  };
}

export function inviteEmail({ to, name, invitedBy, url }: { to: string; name: string; invitedBy: string; url: string }): MailMessage {
  const lines = [
    `Hello ${name.trim().split(/\s+/)[0]}, ${invitedBy} added you to ${APP_NAME}, where ${COMPANY_NAME} plans who works on which project.`,
    `Sign in with ${to}, using Google or a link we email you. There is no password to set up.`,
  ];
  const note = "Not expecting this? You can ignore this email.";
  return {
    to,
    subject: `You've been added to ${APP_NAME}`,
    text: `${lines.join("\n\n")}\n\nSign in: ${url}\n\n${note}`,
    html: layout({ heading: `You've been added to ${APP_NAME}`, lines, button: `Open ${APP_NAME}`, url, note }),
  };
}
