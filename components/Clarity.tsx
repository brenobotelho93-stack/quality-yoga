import Script from "next/script";
import { site } from "@/config/site";

/** Microsoft Clarity: gravação de sessão e mapa de cliques. Checkout e obrigado levam data-clarity-mask (dados pessoais).
 * Como o pixel, não carrega com ?t= na URL (link do e-mail): o token de acesso iria junto com o endereço. */
export default function Clarity() {
  const id = site.clarityId;
  if (!/^[a-z0-9]{6,20}$/.test(id)) return null;
  return (
    <Script id="ms-clarity" strategy="afterInteractive">
      {`if(!/[?&]t=/.test(location.search)){(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${id}");}`}
    </Script>
  );
}
