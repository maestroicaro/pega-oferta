import { NextResponse } from "next/server";
import { dataParam, exigirApiV1, numeroParam } from "@/lib/api-v1";
import { listarAuditoria } from "@/lib/tetos-api";

export const dynamic = "force-dynamic";

/** O que os tokens alteraram pela API (antes e depois), do mais novo para o mais velho. */
export async function GET(req: Request) {
  const { negado } = exigirApiV1(req, "ler");
  if (negado) return negado;
  const p = new URL(req.url).searchParams;
  const itens = listarAuditoria({
    origem: (p.get("origem") || "").trim() || undefined,
    desde: dataParam(p, "desde"),
    limite: numeroParam(p, "limite", 50, 1, 200),
  });
  return NextResponse.json({ itens });
}
