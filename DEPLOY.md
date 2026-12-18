# Deploy do site (Easypanel n8n/quality-yoga)

Serviço `quality-yoga` no projeto `n8n`, origem GitHub (branch `main`, build pelo `Dockerfile`), porta 3000, domínio qualityyoga.vynehub.com (HTTPS Let's Encrypt). Não apague o container `jejum-registry` (o Jejum e a imagem de emergência dependem dele).
Banco: o mesmo Supabase do Farol e do Jejum (tabela `orders`, `produto = 'quality-yoga'`). A migração `supabase/migrations/0001_yoga_produto.sql` já foi aplicada. Webhook do Asaas: `https://qualityyoga.vynehub.com/api/webhooks/asaas`, com o token de `ASAAS_WEBHOOK_TOKEN`.

## Deploy: push na `main`
O workflow `.github/workflows/deploy.yml` roda lint, testes e build. Se tudo passar, chama a URL de deploy do Easypanel (secret `EASYPANEL_DEPLOY_URL` do repositório), que baixa a `main`, builda o `Dockerfile` na VPS e publica. Acompanhe na aba Actions do GitHub e nos logs de deploy do Easypanel: o Actions verde só garante que o deploy foi pedido.

O build roda na VPS: confira antes disco (`df -h`) e memória (`free -m`, 8 GB sem swap), sem render/Whisper rodando.

**Voltar atrás:** `git revert` e push. Em emergência, aponte a origem do serviço no Easypanel para a imagem `localhost:5000/quality-yoga-site:antes-github` (versão de 2026-12-18) e faça o deploy.

## Variáveis de ambiente
Mudou `.env.local`: envie por `services.app.updateEnv` (body `{"json":{"projectName":"n8n","serviceName":"quality-yoga","env":"K=V\n..."}}`) e rode o deployService. Mudou algum NEXT_PUBLIC_*: atualize também o `deploy.yml` e faça um novo deploy.
No Easypanel a `ASAAS_API_KEY` vai com o valor real (`$aact...`), sem barra invertida. Nunca troque `ACCESS_TOKEN_KEY` depois de vender.

## Conferir
`ssh ... 'docker service ls | grep yoga; docker service logs --tail 20 n8n_quality-yoga'`
