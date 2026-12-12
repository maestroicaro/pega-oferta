import { NextResponse } from "next/server";
import { exigirApiV1 } from "@/lib/api-v1";
import { getDb } from "@/lib/db";
import { TETOS, VARIAVEIS_MODELO } from "@/lib/tetos-api";

export const dynamic = "force-dynamic";

/** Modelos de mensagem de cada conta de afiliado (sem as tags de afiliado). */
export async function GET(req: Request) {
  const { negado } = exigirApiV1(req, "ler");
  if (negado) return negado;
  const modelos = getDb()
    .prepare("SELECT id, nome, template_mensagem, template_mensagem_botoes FROM marcas ORDER BY criado_em ASC")
    .all();
  return NextResponse.json({ modelos, variaveis: VARIAVEIS_MODELO, max_caracteres: TETOS.modelo_max_caracteres });
}
