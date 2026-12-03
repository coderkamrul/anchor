import "./globals.css";
import { AuthProvider } from "@/lib/auth";
import { ThemeProvider } from "@/lib/theme-mode";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://anchor.uiory.com"
).replace(/\/+$/, "");

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAFAFA" },
    { media: "(prefers-color-scheme: dark)", color: "#0D0D0E" },
  ],
};

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Anchor — Precision Vector & Layout Design Studio",
    template: "%s | Anchor",
  },
  description:
    "Compose infinite vector artboards, responsive auto-layout frames, live design tokens, and cloud collaboration in one fast studio.",
  applicationName: "Anchor",
  keywords: [
    "Anchor",
    "Anchor Studio",
    "vector design tool",
    "UI design tool",
    "auto layout canvas",
    "design tokens",
    "collaborative prototyping",
    "web design studio",
  ],
  authors: [{ name: "Anchor Studio", url: SITE_URL }],
  creator: "Anchor Studio",
  publisher: "Anchor Studio",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Anchor",
    locale: "en_US",
    title: "Anchor — Precision Vector & Layout Design Studio",
    description:
      "Compose infinite vector artboards, responsive auto-layout frames, live design tokens, and cloud collaboration.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Anchor — Precision Vector & Layout Design Studio",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Anchor — Precision Vector & Layout Design Studio",
    description:
      "Compose infinite vector artboards, responsive auto-layout frames, live design tokens, and cloud collaboration.",
    images: ["/og-image.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      {
        url: "/brand-logo-light.png",
        type: "image/png",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/brand-logo-dark.png",
        type: "image/png",
        media: "(prefers-color-scheme: dark)",
      },
    ],
    shortcut: ["/favicon.ico"],
    apple: [{ url: "/brand-logo-light.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Anchor",
    applicationCategory: "DesignApplication",
    operatingSystem: "Web, macOS, Windows, Linux",
    url: SITE_URL,
    image: `${SITE_URL}/og-image.png`,
    description:
      "Precision vector and layout design studio for infinite artboards, auto-layout frames, design tokens, and cloud collaboration.",
    offers: [
      {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        name: "Free Workspace",
      },
      {
        "@type": "Offer",
        price: "12",
        priceCurrency: "USD",
        name: "Anchor Pro (Annual)",
      },
    ],
  };

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var key = "canvastool:theme";
                  var stored = window.localStorage.getItem(key);
                  var mode = (stored === "light" || stored === "dark" || stored === "system") ? stored : "system";
                  var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
                  var resolved = mode === "system" ? (prefersDark ? "dark" : "light") : mode;
                  var root = document.documentElement;
                  root.classList.toggle("dark", resolved === "dark");
                  root.classList.toggle("light", resolved === "light");
                  root.style.colorScheme = resolved;
                } catch (e) {}
              })();
            `,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              // Suppress external Chrome extension runtime errors from crashing Next.js dev overlay
              if (typeof window !== "undefined") {
                window.addEventListener("error", function(e) {
                  var fn = e && e.filename;
                  var stk = e && e.error && e.error.stack;
                  if ((fn && fn.indexOf("chrome-extension://") !== -1) || (stk && stk.indexOf("chrome-extension://") !== -1)) {
                    e.stopImmediatePropagation();
                    e.preventDefault();
                    return true;
                  }
                }, true);
                window.addEventListener("unhandledrejection", function(e) {
                  var r = e && e.reason;
                  var msg = r && (r.message || String(r));
                  var stk = r && r.stack;
                  if ((stk && stk.indexOf("chrome-extension://") !== -1) || (msg && msg.indexOf("chrome-extension://") !== -1)) {
                    e.stopImmediatePropagation();
                    e.preventDefault();
                  }
                }, true);
              }
            `,
          }}
        />
      </head>
      <body className="antialiased">
        <AuthProvider>
          <ThemeProvider>{children}</ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
