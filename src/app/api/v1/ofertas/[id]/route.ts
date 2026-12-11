import { NextResponse } from "next/server";
import { exigirApiV1 } from "@/lib/api-v1";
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
