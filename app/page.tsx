import CheckoutHost from "@/components/CheckoutHost";
import Landing from "@/components/Landing";
import LandingTracker from "@/components/LandingTracker";

// A página de vendas fica em components/Landing.tsx e app/landing.css.
// Os botões com data-plan abrem o checkout; sem JavaScript eles continuam levando a #planos.
export default function Home() {
  return (
    <>
      <Landing />
      <CheckoutHost />
      <LandingTracker />
    </>
  );
}
