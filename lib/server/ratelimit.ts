import "server-only";

// Janela deslizante em memória, por instância do servidor. O yoga não escreve na tabela rate_hits do Farol (banco compartilhado):
// o limite é um freio contra toque duplo e scripts, não uma cota global. O Asaas já recusa cartões ruins repetidos. true = permitido.
const hits = new Map<string, number[]>();
let lastSweep = 0;

export async function hit(key: string, limit: number, windowSec: number, _opts: { failOpen?: boolean } = {}): Promise<boolean> {
  const now = Date.now();
  const since = now - windowSec * 1000;
  const list = (hits.get(key) ?? []).filter((t) => t > since);
  list.push(now);
  hits.set(key, list);
  if (now - lastSweep > 60_000) {
    lastSweep = now;
    for (const [k, v] of hits) if (v.every((t) => t <= now - 3_600_000)) hits.delete(k);
  }
  return list.length <= limit;
}

/** Test helper. */
export function resetRateLimit() {
  hits.clear();
}
