import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Nav from "./components/Nav";
import Providers from "./components/Providers";
import { EditModeBanner } from "./components/EditModeProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Lot Tracker — Textile Inventory Management",
  description: "GR parcel tracking, outbound sales, analytics, and daily audit logs",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Lot Tracker",
  },
};

export const viewport: Viewport = {
  themeColor: "#0d1017",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("lt-theme");if(t)document.documentElement.setAttribute("data-theme",t)}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full bg-page text-ink">
        <Providers>
          <div className="min-h-screen flex flex-col lg:flex-row">
            <Nav />
            <div className="flex-1 min-w-0 flex flex-col">
              <EditModeBanner />
              {children}
            </div>
          </div>
        </Providers>
      </body>
    </html>
  );
}
