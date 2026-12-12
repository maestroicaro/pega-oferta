import { NextResponse } from "next/server";
import { corpoJson, exigirApiV1, exigirEscritaV1, numeroParam } from "@/lib/api-v1";
import { esteiraUnica, getDbGrupos, listarGrupos, moverNaEsteira } from "@/lib/grupos";
import { registrarAuditoria } from "@/lib/tetos-api";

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

/**
 * Curadoria da esteira de um grupo: descartar uma oferta ou devolver para a fila.
 * Nao envia nada. Num grupo em modo auto, o que esta na fila sai no ritmo do grupo.
 * Aceita um item ({ jid, oferta_id, acao }) ou varios ({ itens: [...] }, ate 50).
 */
export async function POST(req: Request) {
  const { negado, origem } = await exigirEscritaV1(req, "curar");
  if (negado) return negado;
  const b = await corpoJson(req);
  const itens = (Array.isArray(b.itens) ? b.itens : [b]) as Array<Record<string, unknown>>;
  if (!itens.length || itens.length > 50) {
    return NextResponse.json({ erro: "Envie de 1 a 50 itens." }, { status: 400 });
  }
  const grupos = new Set(listarGrupos().map((g) => g.jid));
  const db = getDbGrupos();
  const resultados = itens.map((it) => {
    const jid = String(it.jid || "").trim();
    const ofertaId = String(it.oferta_id || "").trim();
    const acao = String(it.acao || "");
    const base = { jid, oferta_id: ofertaId, acao };
    if (acao !== "descartar" && acao !== "voltar") return { ...base, ok: false, erro: "acao deve ser descartar ou voltar." };
    if (!grupos.has(jid)) return { ...base, ok: false, erro: "Grupo não está ligado à esteira." };
    const oferta = db.prepare("SELECT status FROM ofertas WHERE id = ?").get(ofertaId) as { status: string } | undefined;
    if (!oferta) return { ...base, ok: false, erro: "Oferta não encontrada." };
    const atual = db.prepare("SELECT status FROM grupo_esteira WHERE jid = ? AND oferta_id = ?").get(jid, ofertaId) as
      | { status: string }
      | undefined;
    if (atual?.status === "enviada") return { ...base, ok: false, erro: "Já foi enviada para este grupo." };
    const para = acao === "descartar" ? "descartada" : "fila";
    moverNaEsteira(jid, ofertaId, para);
    registrarAuditoria(origem, `esteira.${acao}`, `${jid} ${ofertaId}`, atual?.status ?? null, para);
    return { ...base, ok: true, status: para };
  });
  const falhas = resultados.filter((r) => !r.ok).length;
  return NextResponse.json(
    { ok: falhas === 0, resultados },
    { status: falhas === resultados.length ? 400 : 200 }
  );
}
