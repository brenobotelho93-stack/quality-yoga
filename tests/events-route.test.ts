import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleEvents, type EventRow, type EventsDeps } from "@/app/api/events/route";

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1";
const post = (body: unknown, ua = UA) =>
  new NextRequest("https://x.test/api/events", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.4", "user-agent": ua },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const ev = (over: object = {}) => ({ session_id: crypto.randomUUID(), event_id: crypto.randomUUID(), name: "yoga_cta_click", props: { position: 2, label: "Quero o Plano Essencial" }, ...over });

let rows: EventRow[];
let deps: EventsDeps;
beforeEach(() => {
  rows = [];
  deps = { hit: vi.fn().mockResolvedValue(true), insert: vi.fn(async (r: EventRow) => void rows.push(r)) };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/events", () => {
  it("grava com produto e nome certos", async () => {
    const body = ev();
    const res = await handleEvents(post(body), deps);
    expect(res.status).toBe(204);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ session_id: body.session_id, event_id: body.event_id, name: "yoga_cta_click", props: { produto: "quality-yoga", position: 2 } });
  });

  it("rejeita nome desconhecido", async () => {
    expect((await handleEvents(post(ev({ name: "PageView" })), deps)).status).toBe(400);
    expect(rows).toHaveLength(0);
  });

  it.each(["email", "cpf", "phone", "produto", "name"])("rejeita chave extra %s nas props", async (k) => {
    const res = await handleEvents(post(ev({ props: { plan: "essencial", [k]: "x" } })), deps);
    expect(res.status).toBe(400);
    expect(rows).toHaveLength(0);
  });

  it("rejeita chave extra no corpo e ids que não são uuid", async () => {
    expect((await handleEvents(post(ev({ email: "a@b.c" })), deps)).status).toBe(400);
    expect((await handleEvents(post(ev({ session_id: "abc" })), deps)).status).toBe(400);
    expect((await handleEvents(post(ev({ event_id: "abc" })), deps)).status).toBe(400);
    expect(rows).toHaveLength(0);
  });

  it("rejeita string longa e corpo grande", async () => {
    expect((await handleEvents(post(ev({ props: { label: "a".repeat(61) } })), deps)).status).toBe(400);
    expect((await handleEvents(post(ev({ props: { referrer: "a".repeat(5000) } })), deps)).status).toBe(413);
  });

  it("ignora bot com 204 sem gravar", async () => {
    const res = await handleEvents(post(ev(), "Mozilla/5.0 (compatible; Googlebot/2.1)"), deps);
    expect(res.status).toBe(204);
    expect(rows).toHaveLength(0);
    expect(deps.insert).not.toHaveBeenCalled();
  });

  it("responde 429 acima do limite por IP", async () => {
    deps.hit = vi.fn().mockResolvedValue(false);
    expect((await handleEvents(post(ev()), deps)).status).toBe(429);
    expect(rows).toHaveLength(0);
  });

  it("erro do banco ainda responde 204 e não loga dados da requisição", async () => {
    deps.insert = vi.fn().mockRejectedValue(new Error("db down"));
    const body = ev();
    const res = await handleEvents(post(body), deps);
    expect(res.status).toBe(204);
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).not.toContain(body.session_id);
    expect(logged).not.toContain(body.event_id);
  });
});
