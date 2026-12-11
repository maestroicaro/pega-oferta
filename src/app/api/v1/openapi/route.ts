import { NextResponse } from "next/server";
import { autenticarApiV1 } from "@/lib/api-tokens";
import { gerarOpenApi } from "@/lib/endpoints-v1";

export const dynamic = "force-dynamic";

/** Documentacao OpenAPI da API v1 (para agentes, n8n e Make). Qualquer token valido le. */
export async function GET(req: Request) {
  const auth = autenticarApiV1(req);
  if (!auth.ok) return NextResponse.json({ erro: auth.erro }, { status: auth.status || 401 });
  const base = (process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin).split(",")[0].trim().replace(/\/+$/, "");
  return NextResponse.json(gerarOpenApi(base), {
    headers: { "Content-Disposition": 'inline; filename="pega-oferta-openapi.json"' },
  });
}
