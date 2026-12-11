/**
 * Catalogo da API v1. Fonte unica para o bloco "Endpoints da API" do painel (Conexoes)
 * e para a documentacao OpenAPI servida em /api/v1/openapi. Sem imports de servidor:
 * roda no navegador tambem.
 */
import type { Escopo } from "./escopos";

export interface ParametroV1 {
  nome: string;
  onde: "query" | "path" | "body";
  tipo: "string" | "integer" | "number" | "boolean" | "array";
  obrigatorio?: boolean;
  descricao: string;
  exemplo?: string | number | boolean | string[];
}

export interface EndpointV1 {
  metodo: "GET" | "POST";
  caminho: string;
  escopo: Escopo;
  resumo: string;
  descricao: string;
  parametros: ParametroV1[];
}

const LIMITE = (padrao: number, max: number): ParametroV1 => ({
  nome: "limite",
  onde: "query",
  tipo: "integer",
  descricao: `Quantos itens devolver (1 a ${max}, padrão ${padrao}).`,
});
const CURSOR: ParametroV1 = {
  nome: "cursor",
  onde: "query",
  tipo: "string",
  descricao: "Próxima página: use o proximo_cursor da resposta anterior.",
};

export const ENDPOINTS_V1: EndpointV1[] = [
  // ---------- Leitura ----------
  {
    metodo: "GET",
    caminho: "/api/v1/status",
    escopo: "ler",
    resumo: "Saúde da operação",
    descricao:
      "Total de ofertas, pendentes, configuração do piloto automático, WhatsApp conectado e as permissões do token usado.",
    parametros: [],
  },
  {
    metodo: "GET",
    caminho: "/api/v1/travas",
    escopo: "ler",
    resumo: "Quanto ainda dá para enviar",
    descricao:
      "Limite do dia, envios já feitos, janela de horário, intervalo mínimo e modo teste. Consulte antes de disparar.",
    parametros: [],
  },
  {
    metodo: "GET",
    caminho: "/api/v1/ofertas",
    escopo: "ler",
    resumo: "Buscar ofertas",
    descricao: "Lista ofertas das mais novas para as mais velhas, com filtros e paginação.",
    parametros: [
      { nome: "status", onde: "query", tipo: "string", descricao: "nova, aprovada, enviada, descartada (vírgula para vários).", exemplo: "nova,aprovada" },
      { nome: "loja", onde: "query", tipo: "string", descricao: "amazon, mercadolivre, shopee, aliexpress (vírgula para várias).", exemplo: "shopee" },
      { nome: "com_cupom", onde: "query", tipo: "boolean", descricao: "1 = só com cupom; 0 = só sem cupom." },
      { nome: "desconto_min", onde: "query", tipo: "integer", descricao: "Desconto mínimo em %.", exemplo: 30 },
      { nome: "q", onde: "query", tipo: "string", descricao: "Texto no título.", exemplo: "air fryer" },
      { nome: "desde", onde: "query", tipo: "string", descricao: "Data inicial (ISO ou AAAA-MM-DD)." },
      { nome: "ate", onde: "query", tipo: "string", descricao: "Data final (ISO ou AAAA-MM-DD)." },
      LIMITE(50, 200),
      CURSOR,
    ],
  },
  {
    metodo: "GET",
    caminho: "/api/v1/ofertas/{id}",
    escopo: "ler",
    resumo: "Tudo sobre uma oferta",
    descricao:
      "Dados da oferta, onde ela está na esteira de cada grupo (e por que foi descartada), envios feitos, cliques por grupo e histórico de preço.",
    parametros: [{ nome: "id", onde: "path", tipo: "string", obrigatorio: true, descricao: "ID da oferta (ofr_...)." }],
  },
  {
    metodo: "GET",
    caminho: "/api/v1/relatorio",
    escopo: "ler",
    resumo: "Desempenho e comissão",
    descricao:
      "Posts, cliques, vendas e comissão por canal e por dia, ofertas campeãs, mapa de calor (dia x hora) e últimas vendas.",
    parametros: [{ nome: "dias", onde: "query", tipo: "integer", descricao: "Período em dias (1 a 90, padrão 7).", exemplo: 7 }],
  },
  {
    metodo: "GET",
    caminho: "/api/v1/esteira",
    escopo: "ler",
    resumo: "Esteira dos grupos",
    descricao: "Ofertas que chegaram, na fila, enviadas e descartadas de cada grupo, com o motivo do descarte.",
    parametros: [
      { nome: "jid", onde: "query", tipo: "string", descricao: "Só um grupo (JID). Sem ele, todos." },
      { nome: "etapa", onde: "query", tipo: "string", descricao: "chegaram, fila, enviadas ou descartadas." },
      LIMITE(50, 150),
    ],
  },
  {
    metodo: "GET",
    caminho: "/api/v1/envios",
    escopo: "ler",
    resumo: "Histórico de envios",
    descricao: "Tudo que foi enviado, com erros, bloqueios das travas e simulados do modo teste.",
    parametros: [
      { nome: "status", onde: "query", tipo: "string", descricao: "enviado, erro, bloqueado, simulado (vírgula para vários).", exemplo: "erro,bloqueado" },
      { nome: "destino", onde: "query", tipo: "string", descricao: "JID do grupo." },
      { nome: "oferta_id", onde: "query", tipo: "string", descricao: "Só os envios de uma oferta." },
      { nome: "canal", onde: "query", tipo: "string", descricao: "whatsapp_baileys, telegram, buffer..." },
      { nome: "desde", onde: "query", tipo: "string", descricao: "Data inicial (ISO ou AAAA-MM-DD)." },
      { nome: "ate", onde: "query", tipo: "string", descricao: "Data final (ISO ou AAAA-MM-DD)." },
      LIMITE(50, 200),
      CURSOR,
    ],
  },
  {
    metodo: "GET",
    caminho: "/api/v1/grupos",
    escopo: "ler",
    resumo: "Grupos e números do WhatsApp",
    descricao:
      "Instâncias conectadas, grupos do WhatsApp e a configuração de cada grupo no pega (nichos, modo, filtros, postadas hoje, na fila).",
    parametros: [],
  },
  {
    metodo: "GET",
    caminho: "/api/v1/cupons",
    escopo: "ler",
    resumo: "Radar de cupons",
    descricao: "Cupons guardados, com status (ativo/expirado), loja e validade.",
    parametros: [
      { nome: "status", onde: "query", tipo: "string", descricao: "ativo ou expirado." },
      { nome: "loja", onde: "query", tipo: "string", descricao: "Loja do cupom." },
      { nome: "q", onde: "query", tipo: "string", descricao: "Texto no código ou na descrição." },
      LIMITE(50, 200),
    ],
  },
  // ---------- Escrita ----------
  {
    metodo: "POST",
    caminho: "/api/v1/ofertas",
    escopo: "ofertas",
    resumo: "Cadastrar oferta",
    descricao:
      "Lê um texto com link (troca pela sua tag, pega preço, foto e cupom) e cadastra a oferta. Repetida devolve 409. Com disparar: true, já envia.",
    parametros: [
      { nome: "texto", onde: "body", tipo: "string", obrigatorio: true, descricao: "Texto da oferta com o link do produto." },
      { nome: "marca_id", onde: "body", tipo: "string", descricao: "Marca (padrão: a primeira)." },
      { nome: "disparar", onde: "body", tipo: "boolean", descricao: "Enviar logo após cadastrar." },
      { nome: "imagem_url", onde: "body", tipo: "string", descricao: "Foto do produto, se já tiver." },
      { nome: "origem_label", onde: "body", tipo: "string", descricao: "De onde veio (aparece no painel)." },
    ],
  },
  {
    metodo: "POST",
    caminho: "/api/v1/cupons",
    escopo: "cupons",
    resumo: "Cadastrar cupom",
    descricao: "Guarda um cupom no Radar.",
    parametros: [
      { nome: "codigo", onde: "body", tipo: "string", obrigatorio: true, descricao: "Código do cupom." },
      { nome: "loja", onde: "body", tipo: "string", descricao: "Loja do cupom." },
      { nome: "descricao", onde: "body", tipo: "string", descricao: "Regra ou valor do cupom." },
    ],
  },
  {
    metodo: "POST",
    caminho: "/api/v1/disparar",
    escopo: "disparar",
    resumo: "Disparar nos grupos",
    descricao:
      "Envia uma oferta (oferta_id) ou um texto livre (texto + destinos). Respeita o modo teste e as travas anti-ban; ignorar_travas: true passa por cima das travas.",
    parametros: [
      { nome: "oferta_id", onde: "body", tipo: "string", descricao: "Oferta a enviar." },
      { nome: "destinos", onde: "body", tipo: "array", descricao: "JIDs dos grupos." },
      { nome: "texto", onde: "body", tipo: "string", descricao: "Texto livre (sem oferta_id)." },
      { nome: "imagem_url", onde: "body", tipo: "string", descricao: "Foto para o texto livre." },
      { nome: "instancia", onde: "body", tipo: "string", descricao: "Número do WhatsApp que envia." },
      { nome: "ignorar_travas", onde: "body", tipo: "boolean", descricao: "Passa por cima do limite, janela e intervalo." },
    ],
  },
];

/** Documento OpenAPI 3.1 gerado do catalogo acima. */
export function gerarOpenApi(servidor: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const e of ENDPOINTS_V1) {
    const naUrl = e.parametros.filter((p) => p.onde !== "body");
    const noCorpo = e.parametros.filter((p) => p.onde === "body");
    const tipoSchema = (p: ParametroV1) =>
      p.tipo === "array" ? { type: "array", items: { type: "string" } } : { type: p.tipo };
    const op: Record<string, unknown> = {
      operationId: `${e.metodo.toLowerCase()}_${e.caminho.replace("/api/v1/", "").replace(/[{}]/g, "").replace(/\//g, "_")}`,
      summary: e.resumo,
      description: `${e.descricao}\n\nPermissão do token: \`${e.escopo}\`.`,
      tags: [e.metodo === "GET" ? "Leitura" : "Escrita"],
      parameters: naUrl.map((p) => ({
        name: p.nome,
        in: p.onde,
        required: p.onde === "path" ? true : Boolean(p.obrigatorio),
        description: p.descricao,
        schema: tipoSchema(p),
        ...(p.exemplo !== undefined ? { example: p.exemplo } : {}),
      })),
      responses: {
        "200": { description: "OK" },
        "401": { description: "Token ausente ou inválido." },
        "403": { description: `O token não tem a permissão "${e.escopo}".` },
      },
    };
    if (noCorpo.length) {
      op.requestBody = {
        required: noCorpo.some((p) => p.obrigatorio),
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: noCorpo.filter((p) => p.obrigatorio).map((p) => p.nome),
              properties: Object.fromEntries(
                noCorpo.map((p) => [p.nome, { ...tipoSchema(p), description: p.descricao }])
              ),
            },
          },
        },
      };
    }
    paths[e.caminho] = { ...(paths[e.caminho] || {}), [e.metodo.toLowerCase()]: op };
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "pega-oferta API v1",
      version: "1.5.0",
      description:
        "API para agentes de IA, n8n e Make. Autentique com Authorization: Bearer po_live_... (token criado em Conexões > API). " +
        "Permissões: ler (consultas), ofertas, cupons, disparar.",
    },
    servers: [{ url: servidor }],
    security: [{ bearer: [] }],
    components: { securitySchemes: { bearer: { type: "http", scheme: "bearer" } } },
    paths,
  };
}
