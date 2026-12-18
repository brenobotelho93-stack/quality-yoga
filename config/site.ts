// Roda no navegador também: só NEXT_PUBLIC_*, escritas por extenso (o Next só substitui `process.env.NEXT_PUBLIC_X` assim).
export const site = {
  name: "Quality Yoga: Os 5 Movimentos-Base",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "",
  // Meta Pixel (ID público, não é segredo). Pode ser trocado por NEXT_PUBLIC_META_PIXEL_ID no build.
  metaPixelId: process.env.NEXT_PUBLIC_META_PIXEL_ID || "2316206902244226",
  // Microsoft Clarity (ID público).
  clarityId: process.env.NEXT_PUBLIC_CLARITY_ID || "zuy5g04j6p",
};
