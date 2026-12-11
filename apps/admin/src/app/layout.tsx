import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";

import { SITE_NAME } from "@/lib/site";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";

import "./globals.css";

const manrope = localFont({
  src: "../fonts/Manrope-Variable.woff2",
  variable: "--font-manrope",
  weight: "200 800",
  display: "swap",
});

const bricolage = localFont({
  src: "../fonts/BricolageGrotesque-Variable.woff2",
  variable: "--font-bricolage",
  weight: "600 800",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: `Restaurant and operations panels for ${SITE_NAME} delivery.`,
  // Panels and sign-in pages; only the legal pages are worth indexing, and
  // they opt back in.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2F6EE" },
    { media: "(prefers-color-scheme: dark)", color: "#0E1712" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Reading the theme cookie renders every page per request, which the
  // per-request script nonce needs anyway.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html
      lang="en"
      data-theme={theme === "system" ? undefined : theme}
      className={`${manrope.variable} ${bricolage.variable} h-full antialiased`}
    >
      <body className="ambient flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only z-50 rounded-full bg-foreground px-4 py-2 text-sm font-bold text-background focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
