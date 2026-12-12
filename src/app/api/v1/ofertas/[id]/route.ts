import { NextResponse } from "next/server";
import { corpoJson, exigirApiV1, exigirEscritaV1 } from "@/lib/api-v1";
import { temEscopo } from "@/lib/escopos";
import { registrarAuditoria } from "@/lib/tetos-api";
import { getDbV3 } from "@/lib/db-v3";
import { getDbGrupos, listarGrupos } from "@/lib/grupos";
import { cliquesDaOferta } from "@/lib/link-proprio";

export const dynamic = "force-dynamic";

/**
 * Tudo sobre uma oferta: os dados, onde ela esta na esteira de cada grupo (e por que foi
 * descartada), os envios feitos, os cliques por grupo e o historico de preco do produto.
 */
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { negado } = exigirApiV1(req, "ler");
  if (negado) return negado;
  const { id } = await context.params;

  const db = getDbV3();
  const oferta = db.prepare("SELECT * FROM ofertas WHERE id = ?").get(id) as
    | ({ hash_dedup: string } & Record<string, unknown>)
    | undefined;
  if (!oferta) return NextResponse.json({ erro: "Oferta nao encontrada." }, { status: 404 });

  const nomes = new Map(listarGrupos().map((g) => [g.jid, g.nome || g.jid]));
  const esteira = (
    getDbGrupos()
      .prepare("SELECT jid, status, motivo, manual, atualizado_em FROM grupo_esteira WHERE oferta_id = ? ORDER BY atualizado_em DESC")
      .all(id) as Array<{ jid: string; status: string; motivo: string; manual: number; atualizado_em: string }>
  ).map((e) => ({ ...e, grupo: nomes.get(e.jid) || "", manual: Boolean(e.manual) }));

  const envios = (
    db
      .prepare("SELECT id, canal, destino, status, detalhe, criado_em FROM envios WHERE oferta_id = ? ORDER BY criado_em DESC LIMIT 100")
      .all(id) as Array<{ destino: string } & Record<string, unknown>>
  ).map((e) => ({ ...e, grupo: nomes.get(e.destino) || "" }));

  const cliques = cliquesDaOferta(id).map((c) => ({ ...c, grupo: nomes.get(c.jid) || "" }));

  const historico_preco = db
    .prepare("SELECT preco, criado_em FROM historico_precos WHERE hash_dedup = ? ORDER BY criado_em DESC LIMIT 60")
    .all(oferta.hash_dedup);

  return NextResponse.json({
    oferta,
    esteira,
    envios,
    cliques: {
      total: cliques.reduce((t, c) => t + c.cliques, 0),
      unicos: cliques.reduce((t, c) => t + c.unicos, 0),
      por_grupo: cliques,
    },
    historico_preco,
  });
}

/**
 * Muda o status geral de uma oferta: descartada ou nova (permissao "curar").
 * aprovada tambem pede "disparar", porque ofertas aprovadas saem pelas conexoes antigas
 * (Telegram, webhook...) quando "disparar aprovadas" esta ligado no painel.
 */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const { negado, origem, escopos } = await exigirEscritaV1(req, "curar");
  if (negado) return negado;
  const { id } = await context.params;
  const b = await corpoJson(req);
  const status = String(b.status || "");
  if (!["nova", "aprovada", "descartada"].includes(status)) {
    return NextResponse.json({ erro: "status deve ser nova, aprovada ou descartada." }, { status: 400 });
  }
  if (status === "aprovada" && !temEscopo(escopos, "disparar")) {
    return NextResponse.json({ erro: 'Aprovar pode enviar a oferta: o token precisa também da permissão "disparar".' }, { status: 403 });
  }
  const db = getDbV3();
  const atual = db.prepare("SELECT status FROM ofertas WHERE id = ?").get(id) as { status: string } | undefined;
  if (!atual) return NextResponse.json({ erro: "Oferta nao encontrada." }, { status: 404 });
  if (atual.status === "enviada") return NextResponse.json({ erro: "Oferta já enviada." }, { status: 409 });
  db.prepare("UPDATE ofertas SET status = ? WHERE id = ?").run(status, id);
  registrarAuditoria(origem, "oferta.status", id, atual.status, status);
  return NextResponse.json({ ok: true, id, status });
}
