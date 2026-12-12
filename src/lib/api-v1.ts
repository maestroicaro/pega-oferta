import { NextResponse } from "next/server";
import { autenticarApiV1, type AuthApiV1 } from "./api-tokens";
import type { Escopo } from "./escopos";
import { excedeuEscritas } from "./tetos-api";

/**
 * Confere o token (e a permissao) de uma rota da /api/v1.
 * Devolve a resposta de erro pronta, ou null quando pode seguir.
 */
export function exigirApiV1(req: Request, escopo: Escopo): { negado: NextResponse | null; auth: AuthApiV1 } {
  const auth = autenticarApiV1(req, escopo);
  if (auth.ok) return { negado: null, auth };
  return {
    negado: NextResponse.json({ erro: auth.erro || "Nao autorizado." }, { status: auth.status || 401 }),
    auth,
  };
}

/** Numero inteiro de um parametro da URL, preso entre min e max. */
export function numeroParam(params: URLSearchParams, nome: string, padrao: number, min: number, max: number): number {
  const bruto = params.get(nome);
  if (bruto === null || bruto.trim() === "") return padrao;
  const n = Math.floor(Number(bruto));
  if (!Number.isFinite(n)) return padrao;
  return Math.min(max, Math.max(min, n));
}

/** Data ISO de um parametro (aceita "2026-12-01" ou ISO completo). Invalida = null. */
export function dataParam(params: URLSearchParams, nome: string): string | null {
  const bruto = (params.get(nome) || "").trim();
  if (!bruto) return null;
  const t = Date.parse(bruto);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/** Lista separada por virgula ("nova,aprovada"). */
export function listaParam(params: URLSearchParams, nome: string): string[] {
  return (params.get(nome) || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Booleano de parametro: 1, true, sim. */
export function booleanoParam(params: URLSearchParams, nome: string): boolean | null {
  const v = (params.get(nome) || "").trim().toLowerCase();
  if (!v) return null;
  return ["1", "true", "sim", "yes"].includes(v);
}

/** Cursor de paginacao (data + id), para nao pular itens criados no mesmo instante. */
export function montarCursor(item: { id: string; criado_em: string }): string {
  return Buffer.from(`${item.criado_em}|${item.id}`).toString("base64url");
}

export function lerCursor(bruto: string | null): { criado_em: string; id: string } | null {
  if (!bruto) return null;
  try {
    const [criado_em, id] = Buffer.from(bruto, "base64url").toString("utf8").split("|");
    if (!criado_em || !id || Number.isNaN(Date.parse(criado_em))) return null;
    return { criado_em, id };
  } catch {
    return null;
  }
}

/**
 * Rota de escrita da fase 2: confere token, permissao e o limite de alteracoes por hora.
 * Devolve a origem (nome do token) para a auditoria.
 */
export async function exigirEscritaV1(
  req: Request,
  escopo: Escopo
): Promise<{ negado: NextResponse | null; origem: string; escopos: string }> {
  const { negado, auth } = exigirApiV1(req, escopo);
  if (negado) return { negado, origem: "", escopos: "" };
  const escopos = auth.escopos || "";
  const origem = auth.origem || "desconhecido";
  const erro = excedeuEscritas(origem);
  if (erro) return { negado: NextResponse.json({ erro }, { status: 429 }), origem, escopos };
  return { negado: null, origem, escopos };
}

/** Corpo JSON como objeto (lixo vira {}). */
export async function corpoJson(req: Request): Promise<Record<string, unknown>> {
  const b = await req.json().catch(() => null);
  return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
}
