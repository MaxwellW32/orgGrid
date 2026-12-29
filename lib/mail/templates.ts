import { APP_NAME } from "@/lib/constants";
import type { MailMessage } from "./provider";

// Emails cannot read globals.css, so the brand colours are literal here (keep in step with it).
const BRAND = "#1d3df0";

export function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function magicLinkEmail({ to, url }: { to: string; url: string }): MailMessage {
  const safe = escapeHtml(url);
  return {
    to,
    subject: `Your ${APP_NAME} sign-in link`,
    text: `Sign in to ${APP_NAME}:\n${url}\n\nThe link works once and expires in an hour. If you didn't ask for it, ignore this email.`,
    html: `
  <div style="background:#f7f8fc;padding:32px 16px;font-family:'Hanken Grotesk',Arial,sans-serif;">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #d8ddec;border-radius:8px;padding:28px;">
      <p style="margin:0 0 16px;font-size:16px;font-weight:600;color:${BRAND};">${APP_NAME}</p>
      <h1 style="margin:0 0 12px;font-size:20px;color:#0a1033;">Sign in to ${APP_NAME}</h1>
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:20px 0 8px;"><tr>
        <td bgcolor="${BRAND}" style="background-color:${BRAND};border-radius:6px;">
          <a href="${safe}" style="display:inline-block;padding:11px 20px;font-size:16px;font-weight:600;color:#ffffff;background-color:${BRAND};border-radius:6px;text-decoration:none;">Sign in</a>
        </td></tr></table>
      <p style="margin:0 0 16px;font-size:13px;color:#5a6280;word-break:break-all;">Or copy this link into your browser:<br><a href="${safe}" style="color:${BRAND};">${safe}</a></p>
      <p style="margin:0;font-size:13px;color:#5a6280;">The link works once and expires in an hour. If you didn't ask for it, you can ignore this email.</p>
    </div>
  </div>`,
  };
}
