import { NextResponse } from "next/server";
import { exigirApiV1, numeroParam } from "@/lib/api-v1";
import { esteiraUnica } from "@/lib/grupos";

export const dynamic = "force-dynamic";

const ETAPAS = ["chegaram", "fila", "enviadas", "descartadas"] as const;

/**
 * Esteira dos grupos: ofertas que chegaram, na fila, enviadas e descartadas (com o motivo).
 * Filtros: jid=<grupo> (padrao: todos) · etapa=chegaram|fila|enviadas|descartadas · limite=1..150.
 */
export async function GET(req: Request) {
  const { negado } = exigirApiV1(req, "ler");
  if (negado) return negado;
  const p = new URL(req.url).searchParams;
  const jid = (p.get("jid") || "").trim() || null;
  const limite = numeroParam(p, "limite", 50, 1, 150);
  const etapa = (p.get("etapa") || "").trim();
  if (etapa && !(ETAPAS as readonly string[]).includes(etapa)) {
    return NextResponse.json({ erro: `etapa deve ser uma de: ${ETAPAS.join(", ")}.` }, { status: 400 });
  }
  const e = esteiraUnica(jid, limite);
  if (etapa) {
    return NextResponse.json({ etapa, itens: e[etapa as (typeof ETAPAS)[number]], total: e.total });
  }
  return NextResponse.json(e);
}
