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

test("todo GET da API pede 'ler' e todo POST pede uma permissão de escrita", () => {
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
