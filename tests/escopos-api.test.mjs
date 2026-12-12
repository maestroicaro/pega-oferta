// Rode com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ESCOPOS_COMPLETO,
  descreverEscopos,
  normalizarEscopos,
  temEscopo,
  tokenLegado,
} from "../src/lib/escopos.ts";
import { ENDPOINTS_V1, gerarOpenApi } from "../src/lib/endpoints-v1.ts";
import { TETOS, erroModelo } from "../src/lib/tetos-regras.ts";

test("token antigo (sem 'ler') continua com acesso completo", () => {
  const antigo = "ofertas,cupons,disparar,grupos";
  assert.equal(tokenLegado(antigo), true);
  for (const e of ["ler", "ofertas", "cupons", "disparar"]) assert.equal(temEscopo(antigo, e), true);
});

test("token só leitura consulta mas não dispara nem cadastra", () => {
  assert.equal(temEscopo("ler", "ler"), true);
  assert.equal(temEscopo("ler", "disparar"), false);
  assert.equal(temEscopo("ler", "ofertas"), false);
  assert.equal(temEscopo("ler", "cupons"), false);
});

test("normaliza: ignora desconhecidos, tira repetidos e vazio vira completo", () => {
  assert.equal(normalizarEscopos("disparar, LER ,ler,admin"), "ler,disparar");
  assert.equal(normalizarEscopos(""), ESCOPOS_COMPLETO);
  assert.equal(normalizarEscopos("admin,tudo"), ESCOPOS_COMPLETO);
});

test("descreve as permissões para o painel", () => {
  assert.equal(descreverEscopos("ler"), "só leitura");
  assert.equal(descreverEscopos(ESCOPOS_COMPLETO), "acesso completo");
  assert.match(descreverEscopos("ofertas,cupons,disparar,grupos"), /token antigo/);
});

test("todo GET da API pede 'ler' e toda escrita pede outra permissão", () => {
  for (const e of ENDPOINTS_V1) {
    if (e.metodo === "GET") assert.equal(e.escopo, "ler", e.caminho);
    else assert.notEqual(e.escopo, "ler", e.caminho);
  }
});

test("OpenAPI tem todas as rotas do catálogo e o esquema Bearer", () => {
  const doc = gerarOpenApi("https://exemplo.com");
  assert.equal(doc.openapi, "3.1.0");
  for (const e of ENDPOINTS_V1) {
    assert.ok(doc.paths[e.caminho]?.[e.metodo.toLowerCase()], `${e.metodo} ${e.caminho}`);
  }
  assert.equal(doc.components.securitySchemes.bearer.scheme, "bearer");
});

test("token de agente cura e configura, mas não dispara nem cadastra", () => {
  const agente = normalizarEscopos("ler,curar,configurar");
  assert.equal(tokenLegado(agente), false);
  for (const e of ["ler", "curar", "configurar"]) assert.equal(temEscopo(agente, e), true);
  for (const e of ["disparar", "ofertas", "cupons"]) assert.equal(temEscopo(agente, e), false);
  assert.match(descreverEscopos(agente), /agente/);
});

test("token completo antigo da v1.5 não ganha curar/configurar sozinho", () => {
  const v15 = "ler,ofertas,cupons,disparar";
  assert.equal(temEscopo(v15, "configurar"), false);
  assert.equal(temEscopo(v15, "curar"), false);
});

test("modelo de mensagem: exige {{link}} no simples e recusa variável desconhecida", () => {
  assert.equal(erroModelo("🔥 {{titulo}}\n{{bloco_preco}}\n{{link}}", true), null);
  assert.match(erroModelo("{{titulo}} sem link", true), /link/);
  assert.equal(erroModelo("{{titulo}} {{bloco_cupom}}", false), null);
  assert.match(erroModelo("{{link}} {{comissao}}", true), /comissao/);
  assert.match(erroModelo("x".repeat(TETOS.modelo_max_caracteres + 1) + "{{link}}", true), /caracteres/);
});

test("tetos anti-ban têm padrões conservadores e auto fica travado", () => {
  assert.ok(TETOS.intervalo_envio_min_piso >= 15);
  assert.ok(TETOS.por_ciclo_max <= 3);
  assert.equal(TETOS.libera_modo_auto, false);
});

test("catálogo: rotas de escrita da fase 2 com a permissão certa", () => {
  const achar = (m, c) => ENDPOINTS_V1.find((e) => e.metodo === m && e.caminho === c)?.escopo;
  assert.equal(achar("PATCH", "/api/v1/grupos/{jid}"), "configurar");
  assert.equal(achar("POST", "/api/v1/fontes"), "configurar");
  assert.equal(achar("PATCH", "/api/v1/modelos/{id}"), "configurar");
  assert.equal(achar("POST", "/api/v1/esteira"), "curar");
  assert.equal(achar("PATCH", "/api/v1/ofertas/{id}"), "curar");
});
