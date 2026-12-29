import type { Metadata } from "next";
import { Geologica, Hanken_Grotesk } from "next/font/google";
import { Toaster } from "sonner";
import { APP_NAME, COMPANY_NAME } from "@/lib/constants";
import "./globals.css";

const geologica = Geologica({
  subsets: ["latin"],
  variable: "--font-geologica",
});

const hankenGrotesk = Hanken_Grotesk({
  subsets: ["latin"],
  variable: "--font-hanken-grotesk",
});

export const metadata: Metadata = {
  title: { default: `${APP_NAME} · ${COMPANY_NAME}`, template: `%s · ${APP_NAME}` },
  description: `Who is on what, week by week, at ${COMPANY_NAME}.`,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geologica.variable} ${hankenGrotesk.variable}`}>
      <body className="min-h-screen antialiased">
        {children}
        <Toaster position="bottom-right" richColors closeButton />
      </body>
    </html>
  );
}
