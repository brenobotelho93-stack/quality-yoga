// Roda no navegador também: só NEXT_PUBLIC_*, escritas por extenso (o Next só substitui `process.env.NEXT_PUBLIC_X` assim).
export const site = {
  name: "Quality Yoga: Os 5 Movimentos-Base",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "",
};
