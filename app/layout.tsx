import type { Metadata } from "next";
import { Toaster } from "sonner";
import { APP_NAME, COMPANY_NAME } from "@/lib/constants";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${APP_NAME} · ${COMPANY_NAME}`, template: `%s · ${APP_NAME}` },
  description: `Who is on what, week by week, at ${COMPANY_NAME}.`,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        {children}
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
