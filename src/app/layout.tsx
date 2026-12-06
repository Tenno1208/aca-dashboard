import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

// GANTI dengan URL Vercel kamu yang asli (tanpa garis miring di akhir)
const SITE_URL = "https://aca-dashboard-chi.vercel.app";

export const viewport: Viewport = {
  themeColor: "#0B0C0E",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Aca — Academic Companion Workspace",
  description:
    "Asisten kuliah cerdas untuk pantau deadline tugas, jadwal KRS otomatis, dan tanya jawab materi PDF secara real-time.",
  applicationName: "Aca Workspace",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Aca",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: SITE_URL,
    siteName: "Aca Workspace",
    title: "Aca — Academic Companion Workspace",
    description:
      "Pantau deadline tugas, jadwal kuliah KRS, dan diskusi materi PDF secara real-time.",
    images: [
      {
        url: `${SITE_URL}/logo.png`,
        secureUrl: `${SITE_URL}/logo.png`,
        width: 512,
        height: 512,
        type: "image/png",
        alt: "Aca Academic Companion Logo",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "Aca — Academic Companion Workspace",
    description:
      "Pantau deadline tugas, jadwal kuliah KRS, dan diskusi materi PDF secara real-time.",
    images: [`${SITE_URL}/logo.png`],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`dark ${jakarta.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen font-sans selection:bg-emerald-500/20 selection:text-emerald-300">
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function() {});
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}