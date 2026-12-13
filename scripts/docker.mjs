import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Sobe o painel e o servico do WhatsApp (QR Code) juntos, para o pega em Docker (EasyPanel,
 * compose com proxy na frente): `node scripts/docker.mjs`.
 *
 * - Painel: next start escutando em PEGA_WEB_HOST (padrao 0.0.0.0, para o proxy do Docker
 *   alcancar). Em rede aberta e sem proxy, use PEGA_WEB_HOST=127.0.0.1.
 * - WhatsApp: `npm start` de servicos/whatsapp. Se cair, volta sozinho (5s, 10s, 20s... ate 1 min).
 * - Se o painel cair, o script encerra e e o container quem sobe tudo de novo.
 *
 * Nao tem o coletor de 20s do `npm run tudo`: no servidor, a busca de ofertas e o relogio de
 * envios ja rodam dentro do painel (src/instrumentation.ts), no ritmo configurado.
 */

const raiz = process.cwd();
const waDir = path.join(raiz, "servicos", "whatsapp");
const webHost = (process.env.PEGA_WEB_HOST || "0.0.0.0").trim() || "0.0.0.0";

let encerrando = false;
/** Processos diretos deste script, por nome. Cada um lidera o proprio grupo de processos. */
const filhos = new Map();

/** Sinal para o grupo inteiro (npm -> sh -> node), nao so para o processo direto. */
function pararFilho(proc) {
  try {
    process.kill(-proc.pid, "SIGTERM");
  } catch {
    /* ja encerrado */
  }
}

function encerrar(codigo) {
  if (encerrando) return;
  encerrando = true;
  for (const proc of filhos.values()) pararFilho(proc);
  // Ate 3s para o WhatsApp fechar a conexao e o painel responder o que estava em voo.
  const inicio = Date.now();
  const terminar = () => {
    if (filhos.size === 0 || Date.now() - inicio > 3000) process.exit(codigo);
    else setTimeout(terminar, 100);
  };
  terminar();
}

process.on("SIGTERM", () => encerrar(0));
process.on("SIGINT", () => encerrar(0));

/**
 * Sobe um servico. Com `reiniciar`, se ele morrer sozinho volta em seguida (5s, 10s, 20s... ate
 * 1 min; a espera zera depois de 10 min de pe).
 */
function subir(nome, comando, args, cwd, reiniciar = false, quedasSeguidas = 0) {
  const inicio = Date.now();
  const proc = spawn(comando, args, { cwd, stdio: "inherit", detached: true });
  filhos.set(nome, proc);

  let tratado = false;
  const caiu = (motivo, code) => {
    if (tratado) return;
    tratado = true;
    if (filhos.get(nome) === proc) filhos.delete(nome);
    if (encerrando) return;
    console.log(`[${nome}] encerrado (${motivo || `codigo ${code ?? 0}`})`);
    if (nome === "web") {
      console.log("[docker] O painel caiu. Encerrando: o container sobe tudo de novo.");
      encerrar(1);
      return;
    }
    if (!reiniciar) return;
    const seguidas = Date.now() - inicio > 10 * 60_000 ? 0 : quedasSeguidas + 1;
    const espera = Math.min(60_000, 5_000 * 2 ** Math.max(0, seguidas - 1));
    console.log(`[${nome}] ${new Date().toLocaleTimeString("pt-BR")} caiu; subindo de novo em ${espera / 1000}s...`);
    setTimeout(() => {
      if (!encerrando) subir(nome, comando, args, cwd, true, seguidas);
    }, espera);
  };
  proc.on("error", (e) => caiu(`erro: ${e.message}`));
  proc.on("exit", (code, sinal) => caiu(code === null ? `sinal ${sinal ?? "?"}` : null, code));
  return proc;
}

console.log(
  `[docker] Subindo pega-oferta: painel em ${webHost}:${process.env.PORT || 3000} + WhatsApp QR Code`
);
subir(
  "web",
  process.execPath,
  [path.join(raiz, "node_modules", "next", "dist", "bin", "next"), "start", "-H", webHost],
  raiz
);

if (fs.existsSync(path.join(waDir, "node_modules"))) {
  subir("whatsapp", "npm", ["start"], waDir, true);
} else {
  console.log(
    "[docker] servicos/whatsapp sem node_modules: QR Code do WhatsApp desligado. Rode dentro dessa pasta: npm install"
  );
}
