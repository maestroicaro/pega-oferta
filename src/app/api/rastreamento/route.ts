import { NextResponse } from "next/server";
import { listarGrupos } from "@/lib/grupos";
import { JID_BIO, lerLinkProprio, salvarLinkProprio, testarLinkProprio } from "@/lib/link-proprio";
import { rastreioDoDestino, salvarRastreio, sincronizarVendas } from "@/lib/rastreio";
import { painelRastreamento as painel } from "@/lib/relatorio";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const dias = Number(new URL(req.url).searchParams.get("dias")) === 7 ? 7 : Number(new URL(req.url).searchParams.get("dias")) === 90 ? 90 : 30;
  return NextResponse.json(painel(dias));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    acao?: string;
    dias?: number;
    jid?: string;
    amazon_tag?: string;
    ml_link?: string;
    limpar_ml?: boolean;
    subid?: string;
    modo?: string;
    url?: string;
    lojas?: string[];
  };
  const dias = body.dias === 7 ? 7 : body.dias === 90 ? 90 : 30;
  if (body.acao === "salvar_canal") {
    if (body.jid !== JID_BIO && !listarGrupos().some((g) => g.jid === body.jid)) return NextResponse.json({ erro: "Canal não encontrado." }, { status: 404 });
    const erro = salvarRastreio(String(body.jid), {
      amazon_tag: body.amazon_tag,
      ml_link: body.ml_link,
      limpar_ml: body.limpar_ml,
      subid: body.subid,
    });
    if (erro) return NextResponse.json({ erro }, { status: 400 });
    return NextResponse.json(painel(dias));
  }
  if (body.acao === "salvar_link_proprio") {
    const erro = salvarLinkProprio({ modo: body.modo, url: body.url, lojas: body.lojas });
    if (erro) return NextResponse.json({ erro }, { status: 400 });
    // Endereco novo ou mudado: ja testa, para o envio so encurtar quando abre de verdade
    const teste = lerLinkProprio().modo !== "nenhum" ? await testarLinkProprio() : null;
    return NextResponse.json({ ...painel(dias), teste });
  }
  if (body.acao === "testar_link_proprio") {
    const teste = await testarLinkProprio();
    return NextResponse.json({ ...painel(dias), teste });
  }
  if (body.acao === "sincronizar") {
    const subids = new Set(listarGrupos().map((g) => rastreioDoDestino(g.jid, g.nome).subid));
    const sync = await sincronizarVendas(subids);
    return NextResponse.json({ ...painel(dias), sync });
  }
  return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
}
