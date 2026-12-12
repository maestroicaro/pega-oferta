import { NextResponse } from "next/server";
import { corpoJson, exigirApiV1, exigirEscritaV1 } from "@/lib/api-v1";
import { getDb, gerarId, normalizarUrlFonte, type Fonte } from "@/lib/db";
import { urlPublica } from "@/lib/rede-segura";
import { TETOS, registrarAuditoria } from "@/lib/tetos-api";

export const dynamic = "force-dynamic";

/** Fontes de onde o pega garimpa ofertas (RSS e canais espelhados). */
export async function GET(req: Request) {
  const { negado } = exigirApiV1(req, "ler");
  if (negado) return negado;
  const fontes = getDb().prepare("SELECT * FROM fontes ORDER BY criado_em DESC").all() as unknown as Fonte[];
  return NextResponse.json({
    fontes,
    ativas: fontes.filter((f) => f.ativa === 1).length,
    tetos: { fontes_ativas_max: TETOS.fontes_ativas_max, intervalo_min_piso: TETOS.fonte_intervalo_piso },
  });
}

/** Cadastra uma fonte RSS/espelho. Mesma URL ja cadastrada e religada em vez de duplicada. */
export async function POST(req: Request) {
  const { negado, origem } = await exigirEscritaV1(req, "configurar");
  if (negado) return negado;
  const b = await corpoJson(req);
  const nome = String(b.nome || "").trim().slice(0, 120);
  const url = String(b.url || "").trim();
  const tipo = b.tipo === undefined ? "rss" : String(b.tipo);
  const intervalo = b.intervalo_min === undefined ? 15 : Number(b.intervalo_min);

  if (!nome) return NextResponse.json({ erro: "nome é obrigatório." }, { status: 400 });
  if (tipo !== "rss" && tipo !== "espelho") {
    return NextResponse.json({ erro: "tipo deve ser rss ou espelho." }, { status: 400 });
  }
  if (!Number.isFinite(intervalo) || intervalo < TETOS.fonte_intervalo_piso || intervalo > 24 * 60) {
    return NextResponse.json(
      { erro: `intervalo_min deve ficar entre ${TETOS.fonte_intervalo_piso} e 1440.` },
      { status: 400 }
    );
  }
  if (!(await urlPublica(url))) {
    return NextResponse.json({ erro: "url deve ser um endereço http(s) público." }, { status: 400 });
  }

  const db = getDb();
  const ativas = (db.prepare("SELECT COUNT(*) AS n FROM fontes WHERE ativa = 1").get() as { n: number }).n;
  const chave = normalizarUrlFonte(url);
  const existente = (db.prepare("SELECT * FROM fontes WHERE url != ''").all() as unknown as Fonte[]).find(
    (f) => normalizarUrlFonte(f.url) === chave
  );
  if (existente?.ativa === 1) return NextResponse.json({ ok: true, fonte: existente, ja_existia: true });
  if (ativas >= TETOS.fontes_ativas_max) {
    return NextResponse.json({ erro: `Já há ${ativas} fontes ativas (teto ${TETOS.fontes_ativas_max}).` }, { status: 409 });
  }
  if (existente) {
    db.prepare("UPDATE fontes SET ativa = 1 WHERE id = ?").run(existente.id);
    const fonte = db.prepare("SELECT * FROM fontes WHERE id = ?").get(existente.id);
    registrarAuditoria(origem, "fonte.religar", existente.id, { ativa: false }, { ativa: true });
    return NextResponse.json({ ok: true, fonte, ja_existia: true });
  }

  const marca = db.prepare("SELECT id FROM marcas ORDER BY criado_em ASC LIMIT 1").get() as { id: string } | undefined;
  const id = gerarId("fnt");
  db.prepare(
    `INSERT INTO fontes (id, nome, tipo, url, loja_padrao, marca_id, ativa, intervalo_min, ultima_coleta, total_coletadas, criado_em)
     VALUES (?, ?, ?, ?, 'outra', ?, 1, ?, NULL, 0, ?)`
  ).run(id, nome, tipo, url, marca?.id || "mrc_principal", Math.round(intervalo), new Date().toISOString());
  const fonte = db.prepare("SELECT * FROM fontes WHERE id = ?").get(id);
  registrarAuditoria(origem, "fonte.criar", id, null, fonte);
  return NextResponse.json({ ok: true, fonte }, { status: 201 });
}
