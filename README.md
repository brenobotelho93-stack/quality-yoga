# Quality Yoga: Os 5 Movimentos-Base

Página de vendas + checkout Asaas (Pix e cartão em até 3x) em Next.js 16. Produção: https://qualityyoga.vynehub.com (Easypanel).

## Como funciona
- `/`: a página de vendas (HTML original em `lib/landing-html.ts`, estilos em `app/landing.css`). Os botões "Quero o Plano Essencial" e "Sim! Quero o acesso completo" têm `data-plan` e abrem o checkout (`components/Checkout.tsx`).
- Planos e preços ficam no servidor (`config/plans.ts`): essencial R$ 27,90, completo R$ 47,90. O navegador nunca manda preço.
- `POST /api/checkout` cria o pedido (tabela `orders`, `produto = 'quality-yoga'`) e a cobrança no Asaas (descrição "Quality Yoga: ...", `externalReference` = id do pedido).
- `GET /api/orders/[id]`: status do pedido, só para o navegador que o criou (cookie `qy_a`). O link de acesso só sai com o pedido pago.
- `POST /api/webhooks/asaas`: confirma o pagamento relendo a cobrança no Asaas. Ignora (200 silencioso) qualquer pedido cujo `produto` não seja `quality-yoga`.
- `/obrigado?o=<pedido>`: mostra o link de acesso (só com o pedido pago, para o dono ou com o token do e-mail). O e-mail (Resend, texto simples) leva o mesmo link.
- Meta Pixel/CAPI estão fora. Pontos para ligar: `lib/client/tracking.ts` e `markPaid` em `lib/server/fulfillment.ts`.

## Rodar local
```bash
npm install
cp .env.example .env.local   # preencha
npm run dev                  # ou: npm run build && npm test
```

## Variáveis (`.env.example`)
`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ASAAS_ENV`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `NEXT_PUBLIC_SITE_URL`, `ACCESS_TOKEN_KEY`, `YOGA_ACCESS_URL_ESSENCIAL`, `YOGA_ACCESS_URL_COMPLETO`.
`NEXT_PUBLIC_*` entram no build (no Docker são build args).

## Banco
Mesmo Supabase do Farol e do Jejum. Antes de vender, rode `supabase/migrations/0001_yoga_produto.sql` (o check `orders_produto_check` do Farol só aceita 'farol' e 'jejum').

## Deploy (Easypanel)
`Dockerfile` standalone, porta 3000. Build: `docker build --build-arg NEXT_PUBLIC_SUPABASE_URL=... --build-arg NEXT_PUBLIC_SITE_URL=https://qualityyoga.vynehub.com -t quality-yoga .`. Configure as variáveis acima no serviço e o domínio qualityyoga.vynehub.com.

## Webhook do Asaas
No painel do Asaas, crie um webhook para `https://qualityyoga.vynehub.com/api/webhooks/asaas`, eventos de cobrança (PAYMENT_*), com o token de autenticação igual a `ASAAS_WEBHOOK_TOKEN`. A conta é compartilhada: os webhooks do Farol e do Jejum continuam ativos e cada site ignora pedidos dos outros.

## Funil de visita e checkout (`funnel_events`)
O site grava o funil em `funnel_events` (tabela do Farol, só `insert`; nunca em `sessions`, `checkout_leads`, `checkout_logs`, `leads` ou `answers`). Todo evento leva `props.produto = 'quality-yoga'` (posto pelo servidor) e nome com prefixo `yoga_`. Cliente: `lib/client/funnel.ts`; rota: `POST /api/events` (lista fechada de nomes e chaves em `lib/events.ts`; chave desconhecida é rejeitada). Sem nome, e-mail, telefone, CPF, CEP, cartão, Pix nem IP.

Eventos: `yoga_page_view` (UTMs, referrer, device, in_app), `yoga_cta_click` (position, label), `yoga_plans_view`, `yoga_checkout_open` (plan, value_cents), `yoga_checkout_data_ok`, `yoga_method_select` (method), `yoga_pay_submit` (method, installments), `yoga_pay_result` (ok, status), `yoga_pix_copy`, `yoga_checkout_close` (step), `yoga_purchase_view` (uma vez por pedido).

Funil por sessão (últimos 7 dias):
```sql
select count(distinct session_id) filter (where name = 'yoga_page_view')     as visitas,
       count(distinct session_id) filter (where name = 'yoga_cta_click')     as cliques,
       count(distinct session_id) filter (where name = 'yoga_plans_view')    as viram_planos,
       count(distinct session_id) filter (where name = 'yoga_checkout_open') as abriram_checkout,
       count(distinct session_id) filter (where name = 'yoga_checkout_data_ok') as dados_ok,
       count(distinct session_id) filter (where name = 'yoga_pay_submit')    as pagar,
       count(distinct session_id) filter (where name = 'yoga_purchase_view') as compras
from funnel_events
where props->>'produto' = 'quality-yoga' and created_at > now() - interval '7 days';
```
