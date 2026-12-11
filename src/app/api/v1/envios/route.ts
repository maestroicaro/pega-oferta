import { NextResponse } from "next/server";
import { dataParam, exigirApiV1, lerCursor, listaParam, montarCursor, numeroParam } from "@/lib/api-v1";
import { getDb } from "@/lib/db";
import { listarGrupos } from "@/lib/grupos";

export const dynamic = "force-dynamic";

/**
 * Historico de envios (inclui erros, bloqueios das travas e simulados do modo teste).
 * Filtros: status=enviado,erro,bloqueado,simulado · destino=<jid> · oferta_id · canal
 * · desde=ISO · ate=ISO · limite=1..200 (padrao 50) · cursor=<proximo_cursor>.
 */
export async function GET(req: Request) {
  const { negado } = exigirApiV1(req, "ler");
  if (negado) return negado;
  const p = new URL(req.url).searchParams;
  const onde: string[] = ["1 = 1"];
  const args: Array<string | number> = [];

  const status = listaParam(p, "status");
  if (status.length) {
    onde.push(`e.status IN (${status.map(() => "?").join(",")})`);
    args.push(...status);
  }
  for (const campo of ["destino", "oferta_id", "canal"] as const) {
    const v = (p.get(campo) || "").trim();
    if (v) {
      onde.push(`e.${campo} = ?`);
      args.push(v);
    }
  }
  const desde = dataParam(p, "desde");
  if (desde) {
    onde.push("e.criado_em >= ?");
    args.push(desde);
  }
  const ate = dataParam(p, "ate");
  if (ate) {
    onde.push("e.criado_em <= ?");
    args.push(ate);
  }
  const cursor = lerCursor(p.get("cursor"));
  if (cursor) {
    onde.push("(e.criado_em < ? OR (e.criado_em = ? AND e.id < ?))");
    args.push(cursor.criado_em, cursor.criado_em, cursor.id);
  }
  const limite = numeroParam(p, "limite", 50, 1, 200);

  const linhas = getDb()
    .prepare(
      `SELECT e.id, e.oferta_id, e.canal, e.destino, e.status, e.detalhe, e.mensagem, e.criado_em,
              o.titulo AS oferta_titulo, o.loja AS oferta_loja
       FROM envios e LEFT JOIN ofertas o ON o.id = e.oferta_id
       WHERE ${onde.join(" AND ")}
       ORDER BY e.criado_em DESC, e.id DESC LIMIT ?`
    )
    .all(...args, limite + 1) as Array<{ id: string; destino: string; criado_em: string } & Record<string, unknown>>;
  const temMais = linhas.length > limite;
  const pagina = temMais ? linhas.slice(0, limite) : linhas;
  const nomes = new Map(listarGrupos().map((g) => [g.jid, g.nome || g.jid]));
  return NextResponse.json({
    envios: pagina.map((e) => ({ ...e, grupo: nomes.get(e.destino) || "" })),
    proximo_cursor: temMais ? montarCursor(pagina[pagina.length - 1]) : null,
  });
}
