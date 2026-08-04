import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getBootDiagnosticScript, getModuleBootstrapScript, MODULE_BOOTSTRAP_MARKER } from "./boot-diagnostics";

export const metadata: Metadata = {
  title: "Green Felt Club",
  description: "A phone-first, valueless counter companion for in-person poker.",
};

export const viewport: Viewport = {
  themeColor: "#031f17",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>
    <script id="gfc-boot-diagnostics" data-gfc-temporary="true" dangerouslySetInnerHTML={{ __html: getBootDiagnosticScript() }} />
    {/* Temporary WebKit compatibility fallback; both imports resolve to the same ES module URL. */}
    <script id={MODULE_BOOTSTRAP_MARKER} data-gfc-temporary="true" type="module" dangerouslySetInnerHTML={{ __html: getModuleBootstrapScript() }} />
    <noscript><div style={{ position: "fixed", inset: 0, zIndex: 2147483647, display: "grid", placeItems: "center", padding: 24, background: "#fffdf3", color: "#031f17", fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif", textAlign: "center" }}>Green Felt Club needs JavaScript to load. Please enable JavaScript and reload this page.</div></noscript>
    {children}
  </body></html>;
}
