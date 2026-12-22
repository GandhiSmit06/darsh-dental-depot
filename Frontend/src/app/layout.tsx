import Script from "next/script";
import "../../public/photo/search.css";
import type { Metadata, Viewport } from "next";
import { bootScript } from "@/lib/site/theme";
import { Providers } from "./providers";
import "./globals.css";
import "./portals.css";
import "./studio.css";
import "./entry.css";
import "./dispatch.css";
import "@/components/books/books.css";
import "../../public/site/assets/css/glass.css";
import "./glass.css";
import "../../public/site/assets/css/pointer.css";

export const metadata: Metadata = {
  manifest: "/clinic.webmanifest",
  appleWebApp: { capable: true, title: "DDD", statusBarStyle: "default" },
  title: "Darsh Dental Depot — Premium Dental Materials Supplier",
  description:
    "Trusted supplier of premium dental materials, instruments and supplies for clinics and professionals across India.",
  icons: {
    icon: "/site/assets/img/brand/logo-mark-192.png",
    apple: "/mobile/apple.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Jost:wght@400;500;600;700;800;900&family=Manrope:wght@300;400;500;600;700;800&display=swap"
        />
      </head>
      <body>
        <Script src="/photo/search.js?v=preview2" strategy="afterInteractive" />
        <Script src="/site/assets/js/pointer.js?v=prism2" strategy="afterInteractive" />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
