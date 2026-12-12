/**
 * Tetos anti-ban das escritas da API v1 e validacao dos modelos de mensagem.
 * Sem imports de servidor: os testes rodam direto.
 */
function numeroEnv(nome: string, padrao: number): number {
  const n = Number(process.env[nome]);
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

export const TETOS = {
  /** Menor intervalo entre rodadas de envio de um grupo, em minutos. */
  intervalo_envio_min_piso: numeroEnv("PEGA_API_INTERVALO_MIN", 15),
  /** Maximo de ofertas por rodada de um grupo. */
  por_ciclo_max: numeroEnv("PEGA_API_POR_CICLO_MAX", 3),
  /** Menor intervalo de coleta de uma fonte, em minutos. */
  fonte_intervalo_piso: numeroEnv("PEGA_API_FONTE_INTERVALO_MIN", 10),
  /** Maximo de fontes ativas (evita o agente sair ligando tudo). */
  fontes_ativas_max: numeroEnv("PEGA_API_FONTES_MAX", 60),
  /** Maximo de escritas por token por hora. */
  escritas_por_hora: numeroEnv("PEGA_API_ESCRITAS_HORA", 120),
  /** Tamanho maximo de um modelo de mensagem. */
  modelo_max_caracteres: 1500,
  /** Ligar o modo "auto" (envia sozinho) pela API so com PEGA_API_LIBERA_AUTO=1. */
  libera_modo_auto: process.env.PEGA_API_LIBERA_AUTO === "1",
};

/** Variaveis aceitas nos modelos de mensagem. */
export const VARIAVEIS_MODELO = [
  "{{titulo}}", "{{preco}}", "{{preco_antigo}}", "{{desconto}}", "{{economia}}", "{{parcelas}}",
  "{{cupom}}", "{{loja}}", "{{link}}", "{{bloco_preco}}", "{{bloco_cupom}}", "{{marca}}", "{{vitrine}}",
] as const;

/** Confere um modelo de mensagem. Devolve o erro, ou null. */
export function erroModelo(texto: string, exigeLink: boolean): string | null {
  if (texto.length > TETOS.modelo_max_caracteres) return `Modelo passa de ${TETOS.modelo_max_caracteres} caracteres.`;
  if (exigeLink && !texto.includes("{{link}}")) return "O modelo precisa ter {{link}}.";
  const desconhecidas = (texto.match(/\{\{[^}]*\}\}/g) || []).filter(
    (v) => !(VARIAVEIS_MODELO as readonly string[]).includes(v)
  );
  if (desconhecidas.length) return `Variáveis desconhecidas: ${[...new Set(desconhecidas)].join(", ")}.`;
  return null;
}
