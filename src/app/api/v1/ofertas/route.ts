import { NextResponse } from "next/server";
import { gerarId, type Marca } from "@/lib/db";
import { getDbV4 } from "@/lib/db-v4";
import { parsearTextoOferta } from "@/lib/parser";
import { jaExisteRecente } from "@/lib/coletor";
import { dispararOferta } from "@/lib/disparador";
import { registrarCupomAutomatico } from "@/lib/scraper-og";
import { registrarPrecoHistorico } from "@/lib/db-v3";
import { booleanoParam, dataParam, exigirApiV1, lerCursor, listaParam, montarCursor, numeroParam } from "@/lib/api-v1";

export const dynamic = "force-dynamic";

/**
 * Lista ofertas, das mais novas para as mais velhas.
 * Filtros (todos opcionais): status=nova,aprovada,enviada,descartada · loja=amazon,mercadolivre,shopee,aliexpress
 * · desde=ISO · ate=ISO · com_cupom=1 · desconto_min=20 · q=texto no titulo · limite=1..200 (padrao 50)
 * · cursor=<proximo_cursor> para a proxima pagina.
 */
export async function GET(req: Request) {
  const { negado } = exigirApiV1(req, "ler");
  if (negado) return negado;
  const db = getDbV4();
  const p = new URL(req.url).searchParams;
  const onde: string[] = ["exemplo = 0"];
  const args: Array<string | number> = [];

  const status = listaParam(p, "status");
  if (status.length) {
    onde.push(`status IN (${status.map(() => "?").join(",")})`);
    args.push(...status);
  }
  const lojas = listaParam(p, "loja");
  if (lojas.length) {
    onde.push(`loja IN (${lojas.map(() => "?").join(",")})`);
    args.push(...lojas);
  }
  const desde = dataParam(p, "desde");
  if (desde) {
    onde.push("criado_em >= ?");
    args.push(desde);
  }
  const ate = dataParam(p, "ate");
  if (ate) {
    onde.push("criado_em <= ?");
    args.push(ate);
  }
  const cursor = lerCursor(p.get("cursor"));
  if (cursor) {
    onde.push("(criado_em < ? OR (criado_em = ? AND id < ?))");
    args.push(cursor.criado_em, cursor.criado_em, cursor.id);
  }
  const comCupom = booleanoParam(p, "com_cupom");
  if (comCupom === true) onde.push("cupom != ''");
  if (comCupom === false) onde.push("cupom = ''");
  const descontoMin = numeroParam(p, "desconto_min", 0, 0, 100);
  if (descontoMin > 0) {
    onde.push("COALESCE(desconto_pct, 0) >= ?");
    args.push(descontoMin);
  }
  const q = (p.get("q") || "").trim();
  if (q) {
    onde.push("titulo LIKE ?");
    args.push(`%${q.replace(/[%_]/g, "")}%`);
  }
  const limite = numeroParam(p, "limite", 50, 1, 200);

  const ofertas = db
    .prepare(`SELECT * FROM ofertas WHERE ${onde.join(" AND ")} ORDER BY criado_em DESC, id DESC LIMIT ?`)
    .all(...args, limite + 1) as Array<{ id: string; criado_em: string }>;
  const temMais = ofertas.length > limite;
  const pagina = temMais ? ofertas.slice(0, limite) : ofertas;
  return NextResponse.json({
    ofertas: pagina,
    proximo_cursor: temMais ? montarCursor(pagina[pagina.length - 1]) : null,
  });
}

export async function POST(req: Request) {
  const { negado } = exigirApiV1(req, "ofertas");
  if (negado) return negado;
  const db = getDbV4();
  const body = (await req.json()) as {
    texto?: string;
    marca_id?: string;
    disparar?: boolean;
    origem_label?: string;
    imagem_url?: string;
    criado_em?: string;
  };

  if (!body.texto?.trim()) {
    return NextResponse.json({ erro: "Campo texto obrigatorio." }, { status: 400 });
  }

  const marca = (
    body.marca_id
      ? db.prepare("SELECT * FROM marcas WHERE id = ?").get(body.marca_id)
      : db.prepare("SELECT * FROM marcas ORDER BY criado_em ASC LIMIT 1").get()
  ) as Marca | undefined;

  if (!marca) {
    return NextResponse.json({ erro: "Marca nao encontrada." }, { status: 404 });
  }

  const origemLabel = (body.origem_label || "").trim() || "API / Extensao";
  // Mensagem espelhada de grupo/canal: a foto que veio junto e a do grupo, nao a do produto
  const espelhada = /^(WhatsApp|Telegram) · /.test(origemLabel);
  const parseada = await parsearTextoOferta(body.texto, marca, espelhada);
  if (jaExisteRecente(parseada.hash_dedup)) {
    return NextResponse.json({ duplicada: true, parseada }, { status: 409 });
  }

  const id = gerarId("ofr");
  const imagem = (espelhada ? "" : (body.imagem_url || "").trim()) || parseada.imagem_url;
  const statusInicial = body.disparar ? "aprovada" : "nova";

  const criadoEm =
    body.criado_em && !Number.isNaN(Date.parse(body.criado_em))
      ? new Date(body.criado_em).toISOString()
      : new Date().toISOString();

  db.prepare(`
    INSERT INTO ofertas (
      id, marca_id, fonte_id, titulo, loja, preco, preco_antigo, desconto_pct,
      cupom, url_original, url_afiliado, imagem_url, hash_dedup, status,
      cliques, exemplo, texto_original, origem_label, criado_em, enviada_em
    ) VALUES (?, ?, 'api_v1', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, NULL)
  `).run(
    id,
    marca.id,
    parseada.titulo,
    parseada.loja,
    parseada.preco,
    parseada.preco_antigo,
    parseada.desconto_pct,
    parseada.cupom,
    parseada.url_original,
    parseada.url_afiliado,
    imagem,
    parseada.hash_dedup,
    statusInicial,
    body.texto.trim(),
    origemLabel,
    criadoEm
  );

  if (parseada.cupom) registrarCupomAutomatico(parseada.cupom, parseada.loja, parseada.titulo);
  registrarPrecoHistorico(parseada.hash_dedup, parseada.preco);
  const disparo = body.disparar ? await dispararOferta(id) : null;
  const oferta = db.prepare("SELECT * FROM ofertas WHERE id = ?").get(id);
  return NextResponse.json({ oferta, disparo }, { status: 201 });
}
