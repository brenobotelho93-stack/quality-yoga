-- Quality Yoga usa a tabela `orders` compartilhada com o Farol e o Jejum (mesmo projeto Supabase), com produto = 'quality-yoga'.
-- NÃO APLICADA. Rodar no SQL editor do Supabase ANTES de o site vender (é idempotente, pode rodar mais de uma vez).
--
-- Por quê: a migração 0014_produto.sql do Farol cria orders_produto_check como  check (produto in ('farol', 'jejum')),
-- que REJEITA 'quality-yoga' (o insert do checkout falharia). Esta migração troca o check por um que aceita os três.
-- Não há check/enum em plan, items, provider ou installments que barre o yoga: plan é text livre ("essencial"/"completo"),
-- items é jsonb, installments aceita 1 a 3, provider só aceita asaas/stripe (o yoga não envia provider: vale o default).
--
-- A migração não mexe em nenhuma linha existente e não toca nas views do Farol (todas já filtram produto = 'farol').

alter table orders add column if not exists produto text not null default 'farol';
alter table orders drop constraint if exists orders_produto_check;
alter table orders add constraint orders_produto_check check (produto in ('farol', 'jejum', 'quality-yoga'));
create index if not exists orders_produto_idx on orders (produto);
