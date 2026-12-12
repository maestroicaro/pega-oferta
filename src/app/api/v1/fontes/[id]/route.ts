import { NextResponse } from "next/server";
import { corpoJson, exigirEscritaV1 } from "@/lib/api-v1";
import { getDb, type Fonte } from "@/lib/db";
import { TETOS, registrarAuditoria } from "@/lib/tetos-api";

export const dynamic = "force-dynamic";

/** Liga/desliga, renomeia ou muda o ritmo de coleta de uma fonte. (Apagar, so pelo painel.) */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const { negado, origem } = await exigirEscritaV1(req, "configurar");
  if (negado) return negado;
  const { id } = await context.params;
  const db = getDb();
  const antes = db.prepare("SELECT * FROM fontes WHERE id = ?").get(id) as unknown as Fonte | undefined;
  if (!antes) return NextResponse.json({ erro: "Fonte não encontrada." }, { status: 404 });

  const b = await corpoJson(req);
  const novo = { ativa: antes.ativa, nome: antes.nome, intervalo_min: antes.intervalo_min };
  if (b.ativa !== undefined) {
    if (typeof b.ativa !== "boolean") return NextResponse.json({ erro: "ativa deve ser true ou false." }, { status: 400 });
    novo.ativa = b.ativa ? 1 : 0;
  }
  if (b.nome !== undefined) {
    const nome = String(b.nome).trim().slice(0, 120);
    if (!nome) return NextResponse.json({ erro: "nome vazio." }, { status: 400 });
    novo.nome = nome;
  }
  if (b.intervalo_min !== undefined) {
    const n = Number(b.intervalo_min);
    if (!Number.isFinite(n) || n < TETOS.fonte_intervalo_piso || n > 24 * 60) {
      return NextResponse.json({ erro: `intervalo_min deve ficar entre ${TETOS.fonte_intervalo_piso} e 1440.` }, { status: 400 });
    }
    novo.intervalo_min = Math.round(n);
  }
  if (novo.ativa === 1 && antes.ativa !== 1) {
    const { n } = db.prepare("SELECT COUNT(*) AS n FROM fontes WHERE ativa = 1").get() as { n: number };
    if (n >= TETOS.fontes_ativas_max) {
      return NextResponse.json({ erro: `Já há ${n} fontes ativas (teto ${TETOS.fontes_ativas_max}).` }, { status: 409 });
    }
  }
  db.prepare("UPDATE fontes SET ativa = ?, nome = ?, intervalo_min = ? WHERE id = ?").run(
    novo.ativa,
    novo.nome,
    novo.intervalo_min,
    id
  );
  registrarAuditoria(
    origem,
    "fonte.atualizar",
    id,
    { ativa: antes.ativa === 1, nome: antes.nome, intervalo_min: antes.intervalo_min },
    { ativa: novo.ativa === 1, nome: novo.nome, intervalo_min: novo.intervalo_min }
  );
  return NextResponse.json({ ok: true, fonte: db.prepare("SELECT * FROM fontes WHERE id = ?").get(id) });
}
