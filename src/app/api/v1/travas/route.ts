import { NextResponse } from "next/server";
import { exigirApiV1 } from "@/lib/api-v1";
import { getConfigOperacao } from "@/lib/db";
import { contarEnviosHoje, dentroDaJanela, segundosParaProximoEnvio } from "@/lib/disparador";

export const dynamic = "force-dynamic";

/**
 * Quanto ainda da para enviar agora: limite do dia, envios ja feitos, janela de horario,
 * intervalo minimo e modo teste. Agentes devem consultar antes de disparar.
 */
export async function GET(req: Request) {
  const { negado } = exigirApiV1(req, "ler");
  if (negado) return negado;
  const cfg = getConfigOperacao();
  const enviadosHoje = contarEnviosHoje();
  const restantes = Math.max(0, cfg.limite_diario - enviadosHoje);
  const naJanela = dentroDaJanela(cfg.horario_inicio, cfg.horario_fim);
  const proximoEm = segundosParaProximoEnvio(cfg.intervalo_segundos);
  return NextResponse.json({
    pode_enviar_agora: restantes > 0 && naJanela && proximoEm === 0,
    modo_teste: cfg.modo_teste,
    limite_diario: cfg.limite_diario,
    enviados_hoje: enviadosHoje,
    restantes_hoje: restantes,
    janela: { inicio: cfg.horario_inicio, fim: cfg.horario_fim, dentro_agora: naJanela },
    intervalo_segundos: cfg.intervalo_segundos,
    proximo_envio_em_segundos: proximoEm,
    fuso: process.env.PEGA_FUSO || "America/Sao_Paulo",
  });
}
