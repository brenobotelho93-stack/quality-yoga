import type { Metadata, Viewport } from "next";
import "./landing.css";
import "./checkout.css";
import Clarity from "@/components/Clarity";
import MetaPixel from "@/components/MetaPixel";

export const metadata: Metadata = {
  title: "Os 5 Movimentos-Base | Quality Yoga",
  description: "5 movimentos de yoga simples, 15 minutos por dia, em casa e sem aparelho. Dá para fazer sentada. Para quem tem a lombar que alivia uns dias e volta.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#FFF8F0" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,600;0,9..144,700;1,9..144,700&family=Nunito+Sans:wght@400;600;700;800&display=swap" />
      </head>
      <body>
        {children}
        <MetaPixel />
        <Clarity />
      </body>
    </html>
  );
}
