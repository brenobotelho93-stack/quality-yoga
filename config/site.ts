// Roda no navegador também: só NEXT_PUBLIC_*, escritas por extenso (o Next só substitui `process.env.NEXT_PUBLIC_X` assim).
export const site = {
  name: "Desafio Quality Yoga",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "",
};
