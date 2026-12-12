/**
 * Tetos anti-ban e auditoria das escritas da API v1 (fase 2).
 *
 * Agentes de IA podem ajustar regras, mas sempre dentro destes limites. As travas gerais
 * (limite diario, janela, intervalo global, modo teste) continuam so no painel.
 */
import { getDb, gerarId } from "./db";
import { TETOS } from "./tetos-regras";

export { TETOS, VARIAVEIS_MODELO, erroModelo } from "./tetos-regras";

let pronto = false;
function dbAuditoria() {
  const db = getDb();
  if (!pronto) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS api_auditoria (
        id TEXT PRIMARY KEY,
        origem TEXT NOT NULL,
        acao TEXT NOT NULL,
        alvo TEXT NOT NULL DEFAULT '',
        antes TEXT NOT NULL DEFAULT '',
        depois TEXT NOT NULL DEFAULT '',
        criado_em TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_api_auditoria_origem ON api_auditoria(origem, criado_em);
    `);
    pronto = true;
  }
  return db;
}

/** Ainda pode escrever nesta hora? Devolve a mensagem de erro, ou null. */
export function excedeuEscritas(origem: string): string | null {
  const desde = new Date(Date.now() - 3600_000).toISOString();
  const { n } = dbAuditoria()
    .prepare("SELECT COUNT(*) AS n FROM api_auditoria WHERE origem = ? AND criado_em >= ?")
    .get(origem, desde) as { n: number };
  return n >= TETOS.escritas_por_hora
    ? `Limite de ${TETOS.escritas_por_hora} alterações por hora atingido para este token. Tente mais tarde.`
    : null;
}

export function registrarAuditoria(origem: string, acao: string, alvo: string, antes: unknown, depois: unknown) {
  const json = (v: unknown) => (v === undefined || v === null ? "" : JSON.stringify(v).slice(0, 8000));
  dbAuditoria()
    .prepare("INSERT INTO api_auditoria (id, origem, acao, alvo, antes, depois, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(gerarId("aud"), origem, acao, alvo, json(antes), json(depois), new Date().toISOString());
}

export interface LinhaAuditoria {
  id: string;
  origem: string;
  acao: string;
  alvo: string;
  antes: unknown;
  depois: unknown;
  criado_em: string;
}

export function listarAuditoria(filtro: { origem?: string; desde?: string | null; limite: number }): LinhaAuditoria[] {
  const where: string[] = [];
  const args: string[] = [];
  if (filtro.origem) {
    where.push("origem = ?");
    args.push(filtro.origem);
  }
  if (filtro.desde) {
    where.push("criado_em >= ?");
    args.push(filtro.desde);
  }
  const sql = `SELECT * FROM api_auditoria ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY criado_em DESC LIMIT ${Math.floor(filtro.limite)}`;
  const parse = (s: string) => {
    if (!s) return null;
    try {
      return JSON.parse(s);
    } catch {
      return s;
    }
  };
  return (dbAuditoria().prepare(sql).all(...args) as Array<Record<string, string>>).map((l) => ({
    id: l.id,
    origem: l.origem,
    acao: l.acao,
    alvo: l.alvo,
    antes: parse(l.antes),
    depois: parse(l.depois),
    criado_em: l.criado_em,
  }));
}
