/**
 * Permissoes (escopos) dos tokens da API v1.
 *
 * - ler       -> todas as consultas (GET): ofertas, relatorio, esteira, envios, travas, cupons, grupos
 * - ofertas   -> cadastrar ofertas (POST /ofertas)
 * - cupons    -> cadastrar cupons (POST /cupons)
 * - disparar  -> enviar para grupos (POST /disparar)
 * - curar     -> aprovar/descartar ofertas e mexer na esteira (nao envia nada)
 * - configurar -> regras dos grupos, fontes e modelos de mensagem (dentro dos tetos anti-ban)
 *
 * Tokens criados antes das permissoes existirem nao tem "ler" na lista: eles continuam com acesso
 * total, para nenhuma integracao antiga (n8n, extensao, OpenBot) parar de funcionar.
 */
export const ESCOPOS_VALIDOS = ["ler", "ofertas", "cupons", "disparar", "curar", "configurar"] as const;
export type Escopo = (typeof ESCOPOS_VALIDOS)[number];

export const ESCOPOS_COMPLETO = "ler,ofertas,cupons,disparar,curar,configurar";
/** Agente que cuida da operacao mas nao envia nada: le, cura a esteira e ajusta regras. */
export const ESCOPOS_AGENTE = "ler,curar,configurar";
export const ESCOPOS_LEITURA = "ler";

/** Lista limpa, sem repetidos e so com escopos conhecidos. Vazia vira acesso completo. */
export function normalizarEscopos(bruto: string | null | undefined): string {
  const lista = String(bruto || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e): e is Escopo => (ESCOPOS_VALIDOS as readonly string[]).includes(e));
  const unicos = ESCOPOS_VALIDOS.filter((e) => lista.includes(e));
  return unicos.length ? unicos.join(",") : ESCOPOS_COMPLETO;
}

/** Token antigo (sem "ler")? Ele tem acesso total. */
export function tokenLegado(escopos: string | null | undefined): boolean {
  return !String(escopos || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .includes("ler");
}

export function temEscopo(escopos: string | null | undefined, preciso: Escopo): boolean {
  if (tokenLegado(escopos)) return true;
  return String(escopos || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .includes(preciso);
}

/** Rotulo curto para o painel. */
export function descreverEscopos(escopos: string | null | undefined): string {
  if (tokenLegado(escopos)) return "acesso completo (token antigo)";
  const n = normalizarEscopos(escopos);
  if (n === ESCOPOS_LEITURA) return "só leitura";
  if (n === ESCOPOS_COMPLETO) return "acesso completo";
  if (n === ESCOPOS_AGENTE) return "agente (ler, curar, configurar — sem disparar)";
  return n.replace(/,/g, ", ");
}
