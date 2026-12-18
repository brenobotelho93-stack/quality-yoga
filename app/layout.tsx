import type { Metadata, Viewport } from "next";
import "./landing.css";
import "./checkout.css";
import Clarity from "@/components/Clarity";
import MetaPixel from "@/components/MetaPixel";

export const metadata: Metadata = {
  title: "Desafio Quality Yoga: 21 dias de yoga em casa",
  description: "E-book ilustrado com 21 dias de yoga em casa para mulheres de 40+: aulas de 10 minutos, no tapete ou na cadeira.",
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
