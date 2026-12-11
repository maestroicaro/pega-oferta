import { NextResponse } from "next/server";
import { exigirApiV1, numeroParam } from "@/lib/api-v1";
import { painelRastreamento } from "@/lib/relatorio";

export const dynamic = "force-dynamic";

/**
 * Desempenho dos ultimos N dias (dias=1..90, padrao 7): posts, cliques, vendas e comissao,
 * por canal e por dia, ofertas campeas de clique, mapa de calor (dia da semana x hora) e
 * ultimas vendas. As tags de afiliado de cada canal ficam de fora.
 */
export async function GET(req: Request) {
  const { negado } = exigirApiV1(req, "ler");
  if (negado) return negado;
  const dias = numeroParam(new URL(req.url).searchParams, "dias", 7, 1, 90);
  const r = painelRastreamento(dias);
  return NextResponse.json({
    dias: r.dias,
    totais: r.totais,
    canais: r.canais.map(({ rastreio: _rastreio, ...c }) => c),
    campeas: r.campeas,
    serie: r.serie,
    calor: r.calor,
    ao_vivo: r.ao_vivo,
    ultimas_vendas: r.ultimas,
    lojas_sincronizadas: r.lojas,
    ultima_sync: r.ultima_sync,
  });
}
