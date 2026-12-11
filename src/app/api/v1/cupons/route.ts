import { NextResponse } from "next/server";
import { exigirApiV1, listaParam, numeroParam } from "@/lib/api-v1";
import { getDbV3 } from "@/lib/db-v3";
import { registrarCupomAutomatico } from "@/lib/scraper-og";

export const dynamic = "force-dynamic";

/**
 * Cupons do Radar, dos mais novos para os mais velhos.
 * Filtros: status=ativo,expirado · loja=amazon,shopee,... · q=texto no codigo ou descricao · limite=1..200 (padrao 50).
 */
export async function GET(req: Request) {
  const { negado } = exigirApiV1(req, "ler");
  if (negado) return negado;
  const p = new URL(req.url).searchParams;
  const onde: string[] = ["1 = 1"];
  const args: Array<string | number> = [];
  for (const campo of ["status", "loja"] as const) {
    const lista = listaParam(p, campo);
    if (lista.length) {
      onde.push(`${campo} IN (${lista.map(() => "?").join(",")})`);
      args.push(...lista);
    }
  }
  const q = (p.get("q") || "").trim().replace(/[%_]/g, "");
  if (q) {
    onde.push("(codigo LIKE ? OR descricao LIKE ?)");
    args.push(`%${q}%`, `%${q}%`);
  }
  const limite = numeroParam(p, "limite", 50, 1, 200);
  const db = getDbV3();
  const cupons = db
    .prepare(`SELECT * FROM cupons WHERE ${onde.join(" AND ")} ORDER BY criado_em DESC LIMIT ?`)
    .all(...args, limite);
  return NextResponse.json({ cupons });
}

export async function POST(req: Request) {
  const { negado } = exigirApiV1(req, "cupons");
  if (negado) return negado;
  const body = (await req.json().catch(() => ({}))) as {
    codigo?: string;
    loja?: string;
    descricao?: string;
  };
  if (!body.codigo?.trim()) {
    return NextResponse.json({ erro: "Campo codigo obrigatorio." }, { status: 400 });
  }
  registrarCupomAutomatico(
    body.codigo.trim().toUpperCase(),
    (body.loja || "outra").trim(),
    (body.descricao || "").trim()
  );
  return NextResponse.json({ ok: true, codigo: body.codigo.trim().toUpperCase() }, { status: 201 });
}
