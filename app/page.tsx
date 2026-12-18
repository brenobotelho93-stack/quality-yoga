import CheckoutHost from "@/components/CheckoutHost";
import LandingTracker from "@/components/LandingTracker";
import { LANDING_HTML } from "@/lib/landing-html";

// A página de vendas é o HTML original (lib/landing-html.ts, gerado do index.html): idêntica ao design aprovado.
// Os botões com data-plan abrem o checkout; sem JavaScript eles continuam levando a #planos.
export default function Home() {
  return (
    <>
      <div dangerouslySetInnerHTML={{ __html: LANDING_HTML }} />
      <CheckoutHost />
      <LandingTracker />
    </>
  );
}
