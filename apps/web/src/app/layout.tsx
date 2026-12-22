import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./brand.css";
import { brandFont, textFont } from "@/app/fonts";
import { AppProviders } from "@/components/AppProviders";
import { preferencesScript } from "@/lib/preferencesScript";

export const metadata: Metadata = {
  description: "Sistema de gestión de sílabos de la Universidad Estatal de Bolívar: elaboración, revisión y aprobación de los sílabos de cada carrera.",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#051729",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${brandFont.variable} ${textFont.variable}`} suppressHydrationWarning>
      <head>
        <title>Sílabos UEB</title>
        <script dangerouslySetInnerHTML={{ __html: preferencesScript }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
