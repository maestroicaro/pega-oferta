import { NextResponse } from "next/server";
import { corpoJson, exigirEscritaV1 } from "@/lib/api-v1";
import { ehLojaOficial } from "@/lib/afiliado";
import { atualizarGrupo, listarGrupos, type GrupoAuto } from "@/lib/grupos";
import { NICHOS_POR_ID } from "@/lib/nichos";
import { TETOS, registrarAuditoria } from "@/lib/tetos-api";

export const dynamic = "force-dynamic";

/**
 * Ajusta as regras de um grupo ja ligado a esteira: nichos, filtros de desconto/preco/loja,
 * ritmo de envio e pausa. Valores fora dos tetos anti-ban sao recusados (nao corrigidos em
 * silencio), para o agente saber o que aconteceu. Ligar o modo "auto" pela API e bloqueado,
 * a menos que PEGA_API_LIBERA_AUTO=1.
 */
export async function PATCH(req: Request, context: { params: Promise<{ jid: string }> }) {
  const { negado, origem } = await exigirEscritaV1(req, "configurar");
  if (negado) return negado;
  const jid = decodeURIComponent((await context.params).jid);
  const antes = listarGrupos().find((g) => g.jid === jid);
  if (!antes) return NextResponse.json({ erro: "Grupo não está ligado à esteira." }, { status: 404 });

  const b = await corpoJson(req);
  const erros: string[] = [];
  const parcial: Parameters<typeof atualizarGrupo>[1] = {};

  const numero = (k: string, min: number, max: number): number | undefined => {
    if (b[k] === undefined) return undefined;
    const n = Number(b[k]);
    if (!Number.isFinite(n) || n < min || n > max) {
      erros.push(`${k} deve ficar entre ${min} e ${max}.`);
      return undefined;
    }
    return n;
  };

  if (b.nichos !== undefined) {
    if (!Array.isArray(b.nichos)) erros.push("nichos deve ser uma lista.");
    else {
      const lista = b.nichos.map(String);
      const ruins = lista.filter((n) => !NICHOS_POR_ID.has(n));
      if (ruins.length) erros.push(`Nichos desconhecidos: ${ruins.join(", ")}.`);
      else parcial.nichos = lista;
    }
  }
  if (b.lojas !== undefined) {
    if (!Array.isArray(b.lojas)) erros.push("lojas deve ser uma lista.");
    else {
      const lista = b.lojas.map(String);
      const ruins = lista.filter((l) => !ehLojaOficial(l));
      if (ruins.length) erros.push(`Lojas desconhecidas: ${ruins.join(", ")}.`);
      else parcial.lojas = lista as GrupoAuto["lojas"];
    }
  }
  parcial.desconto_min = numero("desconto_min", 0, 95);
  parcial.preco_min = numero("preco_min", 0, 1_000_000);
  parcial.preco_max = numero("preco_max", 0, 1_000_000);
  parcial.por_ciclo = numero("por_ciclo", 1, TETOS.por_ciclo_max);
  parcial.intervalo_envio_min = numero("intervalo_envio_min", TETOS.intervalo_envio_min_piso, 24 * 60);
  const precoMin = parcial.preco_min ?? antes.preco_min;
  const precoMax = parcial.preco_max ?? antes.preco_max;
  if (precoMax > 0 && precoMin > precoMax) erros.push("preco_min maior que preco_max.");

  if (b.ativo !== undefined) {
    if (typeof b.ativo !== "boolean") erros.push("ativo deve ser true ou false.");
    else parcial.ativo = b.ativo;
  }
  if (b.modo !== undefined) {
    if (b.modo !== "auto" && b.modo !== "manual") erros.push("modo deve ser manual ou auto.");
    else if (b.modo === "auto" && antes.modo !== "auto" && !TETOS.libera_modo_auto) {
      erros.push("Ligar o modo auto (enviar sozinho) só pelo painel. Peça a aprovação do dono.");
    } else parcial.modo = b.modo;
  }
  // Grupo em auto que fica mais agressivo tambem precisa respeitar os tetos: ja checado acima.

  if (erros.length) return NextResponse.json({ erro: erros.join(" "), erros, tetos: TETOS }, { status: 400 });
  const mudou = Object.fromEntries(Object.entries(parcial).filter(([, v]) => v !== undefined));
  if (!Object.keys(mudou).length) return NextResponse.json({ erro: "Nada para alterar." }, { status: 400 });

  const grupo = atualizarGrupo(jid, mudou);
  const campos = Object.keys(mudou) as Array<keyof GrupoAuto>;
  registrarAuditoria(
    origem,
    "grupo.atualizar",
    jid,
    Object.fromEntries(campos.map((k) => [k, antes[k]])),
    Object.fromEntries(campos.map((k) => [k, grupo?.[k]]))
  );
  return NextResponse.json({ ok: true, grupo });
}
