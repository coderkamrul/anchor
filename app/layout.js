import "./globals.css";
import { AuthProvider } from "@/lib/auth";
import { ThemeProvider } from "@/lib/theme-mode";

export const metadata = {
  title: "Anchor — Design Workspace",
  description:
    "Vector and layout design studio crafted for precision, speed, and cloud collaboration.",
  icons: {
    icon: "/brand-logo.png",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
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
                  }
                }, true);
                window.addEventListener("unhandledrejection", function(e) {
                  var r = e && e.reason;
                  var stk = r && r.stack;
                  var msg = r && (r.message || String(r));
                  if ((stk && stk.indexOf("chrome-extension://") !== -1) || (msg && msg.indexOf("Failed to fetch") !== -1 && stk && stk.indexOf("frame_ant") !== -1)) {
                    e.stopImmediatePropagation();
                    e.preventDefault();
                  }
                }, true);
              }
            `,
          }}
        />
      </head>
      <body className="antialiased font-sans">
        <AuthProvider>
          <ThemeProvider>{children}</ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
