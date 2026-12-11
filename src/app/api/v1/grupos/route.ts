import { NextResponse } from "next/server";
import { exigirApiV1 } from "@/lib/api-v1";
import { listarGrupos, resumoDosGrupos } from "@/lib/grupos";
import { cabecalhosWhatsapp } from "@/lib/segredo-interno";

export const dynamic = "force-dynamic";

const WA_URL = (process.env.WHATSAPP_URL || "http://127.0.0.1:4320").replace(/\/+$/, "");

export async function GET(req: Request) {
  const { negado } = exigirApiV1(req, "ler");
  if (negado) return negado;

  // Configuracao de cada grupo no pega (nichos, modo, filtros) + numeros do dia
  const resumo = new Map(resumoDosGrupos().map((r) => [r.jid, r]));
  const configuracao = listarGrupos().map((g) => {
    const r = resumo.get(g.jid);
    return {
      ...g,
      postadas_hoje: r?.postadas_hoje ?? 0,
      na_fila: r?.na_fila ?? 0,
      descartadas: r?.descartadas ?? 0,
    };
  });
  const porJid = new Map(configuracao.map((c) => [c.jid, c]));
  try {
    const [stRes, grRes] = await Promise.all([
      fetch(`${WA_URL}/status`, { cache: "no-store", headers: cabecalhosWhatsapp() }),
      fetch(`${WA_URL}/grupos?instancia=todas`, { cache: "no-store", headers: cabecalhosWhatsapp() }),
    ]);
    const st = stRes.ok ? await stRes.json() : { instancias: [] };
    const gr = grRes.ok ? await grRes.json() : { grupos: [] };
    const grupos = ((gr.grupos || []) as Array<{ jid: string } & Record<string, unknown>>).map((g) => ({
      ...g,
      // null = grupo do WhatsApp que ainda nao foi ligado a esteira do pega
      configuracao: porJid.get(g.jid) || null,
    }));
    return NextResponse.json({
      instancias: st.instancias || [],
      grupos,
      grupos_configurados: configuracao,
    });
  } catch {
    return NextResponse.json(
      { erro: "Servico WhatsApp offline.", instancias: [], grupos: [], grupos_configurados: configuracao },
      { status: 503 }
    );
  }
}
