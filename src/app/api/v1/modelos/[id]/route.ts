import { NextResponse } from "next/server";
import { corpoJson, exigirEscritaV1 } from "@/lib/api-v1";
import { getDb } from "@/lib/db";
import { erroModelo, registrarAuditoria } from "@/lib/tetos-api";

export const dynamic = "force-dynamic";

/**
 * Troca o modelo de mensagem (texto simples e/ou com botoes) de uma conta de afiliado.
 * So os modelos: tags de afiliado e demais dados da conta ficam no painel.
 */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const { negado, origem } = await exigirEscritaV1(req, "configurar");
  if (negado) return negado;
  const { id } = await context.params;
  const db = getDb();
  const antes = db
    .prepare("SELECT id, nome, template_mensagem, template_mensagem_botoes FROM marcas WHERE id = ?")
    .get(id) as { template_mensagem: string; template_mensagem_botoes: string } | undefined;
  if (!antes) return NextResponse.json({ erro: "Conta de afiliado não encontrada." }, { status: 404 });

  const b = await corpoJson(req);
  const novo = { template_mensagem: antes.template_mensagem, template_mensagem_botoes: antes.template_mensagem_botoes };
  if (b.template_mensagem !== undefined) {
    const t = String(b.template_mensagem);
    const erro = erroModelo(t, true);
    if (erro) return NextResponse.json({ erro: `template_mensagem: ${erro}` }, { status: 400 });
    novo.template_mensagem = t;
  }
  if (b.template_mensagem_botoes !== undefined) {
    // Com botoes o link vai no botao "Ver oferta": vazio = usar o modelo simples
    const t = String(b.template_mensagem_botoes);
    const erro = erroModelo(t, false);
    if (erro) return NextResponse.json({ erro: `template_mensagem_botoes: ${erro}` }, { status: 400 });
    novo.template_mensagem_botoes = t;
  }
  if (
    novo.template_mensagem === antes.template_mensagem &&
    novo.template_mensagem_botoes === antes.template_mensagem_botoes
  ) {
    return NextResponse.json({ erro: "Nada para alterar." }, { status: 400 });
  }
  db.prepare("UPDATE marcas SET template_mensagem = ?, template_mensagem_botoes = ? WHERE id = ?").run(
    novo.template_mensagem,
    novo.template_mensagem_botoes,
    id
  );
  registrarAuditoria(origem, "modelo.atualizar", id, antes, novo);
  return NextResponse.json({ ok: true, modelo: { id, ...novo } });
}
