import { NextResponse } from "next/server";
import { exigirApiV1 } from "@/lib/api-v1";
import { gerarId, getConfigOperacao, getDb } from "@/lib/db";
import {
  checarTravas,
  contarEnviosHoje,
  dispararOferta,
  dispararOfertaEmGrupos,
  emModoTeste,
  MSG_MODO_TESTE,
  segundosParaProximoEnvio,
} from "@/lib/disparador";
import { cabecalhosWhatsapp } from "@/lib/segredo-interno";

export const dynamic = "force-dynamic";

const WA_URL = (process.env.WHATSAPP_URL || "http://127.0.0.1:4320").replace(/\/+$/, "");

/** oferta_id usado no historico de envios para mensagens de texto livre (sem oferta). */
const ID_TEXTO_LIVRE = "texto_livre";

export async function POST(req: Request) {
  const { negado } = exigirApiV1(req, "disparar");
  if (negado) return negado;

  const body = (await req.json().catch(() => ({}))) as {
    oferta_id?: string;
    destinos?: string[];
    instancia?: string;
    texto?: string;
    imagem_url?: string;
    ignorar_travas?: boolean;
  };
  const ignorarTravas = Boolean(body.ignorar_travas);

  // Caso 1: disparo livre de texto/imagem para um ou mais grupos via API/OpenBot.
  // Respeita as mesmas travas anti-ban das ofertas (limite do dia, janela e intervalo)
  // e fica no historico de envios, para contar no limite do dia.
  if (!body.oferta_id && body.texto?.trim() && Array.isArray(body.destinos) && body.destinos.length > 0) {
    const texto = body.texto.trim();
    const destinos = Array.from(new Set(body.destinos.map((d) => String(d).trim()).filter(Boolean)));
    const db = getDb();
    const registrar = (destino: string, status: string, detalhe: string) =>
      db
        .prepare(
          "INSERT INTO envios (id, oferta_id, conexao_id, canal, destino, status, detalhe, mensagem, criado_em) VALUES (?, ?, NULL, 'whatsapp_baileys', ?, ?, ?, ?, ?)"
        )
        .run(gerarId("env"), ID_TEXTO_LIVRE, destino, status, detalhe, texto, new Date().toISOString());

    if (!ignorarTravas) {
      const bloqueio = checarTravas(ID_TEXTO_LIVRE, texto);
      if (bloqueio) {
        return NextResponse.json(
          { ok: false, bloqueado: true, detalhe: bloqueio.detalhe, resultados: [] },
          { status: 429 }
        );
      }
    }

    if (emModoTeste()) {
      for (const destino of destinos) registrar(destino, "simulado", MSG_MODO_TESTE);
      return NextResponse.json({
        ok: true,
        simulado: true,
        detalhe: MSG_MODO_TESTE,
        resultados: destinos.map((destino) => ({ destino, ok: true, simulado: true })),
      });
    }

    const cfg = getConfigOperacao();
    const vagas = ignorarTravas ? destinos.length : Math.max(0, cfg.limite_diario - contarEnviosHoje());
    let usados = 0;
    const resultados: Array<Record<string, unknown>> = [];
    for (const destino of destinos) {
      if (usados >= vagas) {
        resultados.push({ destino, ok: false, erro: "Limite diario de envios atingido." });
        continue;
      }
      // Com as travas ligadas, o intervalo entre envios vale entre um grupo e outro tambem
      if (!ignorarTravas && usados > 0) {
        const falta = segundosParaProximoEnvio(cfg.intervalo_segundos);
        if (falta > 0) {
          resultados.push({ destino, ok: false, erro: `Intervalo entre envios: tente esse grupo daqui a ${falta}s.` });
          continue;
        }
      }
      const r = await fetch(`${WA_URL}/enviar`, {
        method: "POST",
        signal: AbortSignal.timeout(100_000),
        headers: { "Content-Type": "application/json", ...cabecalhosWhatsapp() },
        body: JSON.stringify({
          destino,
          texto,
          ...(body.instancia ? { instancia: body.instancia } : {}),
          ...(body.imagem_url ? { imagem_url: body.imagem_url } : {}),
        }),
      }).catch(() => null);
      const d = (r ? await r.json().catch(() => ({})) : { ok: false, erro: "WhatsApp offline" }) as {
        ok?: boolean;
        erro?: string;
      };
      const ok = Boolean(r?.ok && d.ok);
      if (ok) usados++;
      registrar(destino, ok ? "enviado" : "erro", ok ? "Texto livre enviado via API v1." : d.erro || "Falha no envio.");
      resultados.push({ destino, ...d, ok });
    }
    return NextResponse.json({
      ok: resultados.some((x) => x.ok),
      resultados,
    });
  }

  // Caso 2: disparar uma oferta existente por ID
  if (!body.oferta_id) {
    return NextResponse.json(
      { erro: "Informe oferta_id ou (texto + destinos)." },
      { status: 400 }
    );
  }

  // Oferta pra grupos escolhidos: mesmo caminho do painel (confere link e tag, respeita o modo
  // teste e as travas; ignorar_travas: true passa por cima das travas, como o clique manual).
  if (Array.isArray(body.destinos) && body.destinos.length > 0) {
    const r = await dispararOfertaEmGrupos(body.oferta_id, body.destinos, {
      instancia: body.instancia,
      ignorarTravas,
    });
    if (!r) return NextResponse.json({ erro: "Oferta nao encontrada." }, { status: 404 });
    return NextResponse.json(r);
  }

  const res = await dispararOferta(body.oferta_id, ignorarTravas);
  return NextResponse.json(res, { status: res.ok ? 200 : 422 });
}
