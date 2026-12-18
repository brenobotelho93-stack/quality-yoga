# Deploy do site (Easypanel n8n/quality-yoga)

Serviço `quality-yoga` no projeto `n8n`, imagem `localhost:5000/quality-yoga-site:latest` (registry local `jejum-registry` no host, só em 127.0.0.1:5000), porta 3000, domínio qualityyoga.vynehub.com (HTTPS Let's Encrypt). Não apague o container `jejum-registry`.
Banco: o mesmo Supabase do Farol e do Jejum (tabela `orders`, `produto = 'quality-yoga'`). A migração `supabase/migrations/0001_yoga_produto.sql` já foi aplicada. Webhook do Asaas: `https://qualityyoga.vynehub.com/api/webhooks/asaas`, com o token de `ASAAS_WEBHOOK_TOKEN`.

## Redeploy após mudar o código
Na pasta do site (`/config/yoga/site`):

```bash
SSH="ssh -i ~/.ssh/id_ed25519_vps root@37.60.242.165"
tar czf - --exclude=node_modules --exclude=.next --exclude=.git --exclude='.env*' . | $SSH 'rm -rf /root/yoga-site && mkdir -p /root/yoga-site && tar xzf - -C /root/yoga-site'
# NEXT_PUBLIC_* entram no build (valores do .env.local)
ARGS=""; for k in NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SITE_URL; do ARGS="$ARGS --build-arg $k='$(grep -E "^$k=" .env.local | cut -d= -f2-)'"; done
$SSH "cd /root/yoga-site && docker build $ARGS -t quality-yoga-site:latest -t localhost:5000/quality-yoga-site:latest . && docker push localhost:5000/quality-yoga-site:latest"
source ~/.config/credentials.env
curl -s -X POST -H "Authorization: Bearer $EASYPANEL_TOKEN" -H 'content-type: application/json' \
  http://easypanel:3000/api/trpc/services.app.deployService -d '{"json":{"projectName":"n8n","serviceName":"quality-yoga"}}'
```

Antes de buildar, confira `free -m` (8 GB sem swap) e que não há render/Whisper rodando.

## Variáveis de ambiente
Mudou `.env.local`: envie por `services.app.updateEnv` (body `{"json":{"projectName":"n8n","serviceName":"quality-yoga","env":"K=V\n..."}}`) e rode o deployService. Mudou algum NEXT_PUBLIC_*: rebuilde a imagem.
No Easypanel a `ASAAS_API_KEY` vai com o valor real (`$aact...`), sem barra invertida. Nunca troque `ACCESS_TOKEN_KEY` depois de vender.

## Conferir
`ssh ... 'docker service ls | grep yoga; docker service logs --tail 20 n8n_quality-yoga'`
