// Publica um artigo escrito pelo editor-assistente (tarefa agendada do Claude)
// pela rota POST /api/admin/publish-article.
//
// Uso:
//   node scripts/publicar-artigo.mjs artigo.json            só valida (dry run): nota, avisos, links removidos
//   node scripts/publicar-artigo.mjs artigo.json --publicar publica de verdade
//
// artigo.json segue o manualArticleSchema de apps/portal/src/lib/automation/manual-publish.ts
// (headline, slug, seoTitle, metaDescription, summary, contentHtml, category, tags,
// primaryKeyword, readingTime, contentType e os opcionais imageQuery, imageAlt, imageCaption, update).
//
// Token: AUTOMATION_TOKEN ou IMAGE_GEN_TOKEN no ambiente; se faltar, lê de
// ~/.segredos/fato/fato.env. O token nunca é impresso.
// Temas sensíveis (finanças e risco alto) não são publicados: entram na fila de revisão do /admin.
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ROTA = "https://www.fatonacional.com/api/admin/publish-article";
// O Cloudflare barra agentes genéricos: mandar um nome próprio.
const AGENTE = "Mozilla/5.0 fato-editor";

function lerToken() {
  const doAmbiente = process.env.AUTOMATION_TOKEN || process.env.IMAGE_GEN_TOKEN;
  if (doAmbiente) return doAmbiente.trim();
  const arquivo = join(homedir(), ".segredos", "fato", "fato.env");
  if (!existsSync(arquivo)) return "";
  for (const linha of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*(?:export\s+)?(AUTOMATION_TOKEN|IMAGE_GEN_TOKEN)\s*=\s*(.*)$/);
    if (m) return m[2].trim().replace(/^["']|["']$/g, "");
  }
  return "";
}

const arquivo = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!arquivo) {
  console.error("Uso: node scripts/publicar-artigo.mjs artigo.json [--publicar]");
  process.exit(2);
}
const token = lerToken();
if (!token) {
  console.error("Token não encontrado (AUTOMATION_TOKEN/IMAGE_GEN_TOKEN ou ~/.segredos/fato/fato.env).");
  process.exit(2);
}
const artigo = JSON.parse(readFileSync(arquivo, "utf8"));
artigo.dryRun = !process.argv.includes("--publicar");

const resposta = await fetch(ROTA, {
  method: "POST",
  headers: { "content-type": "application/json", "x-admin-token": token, "user-agent": AGENTE },
  body: JSON.stringify(artigo),
});
const texto = await resposta.text();
let corpo;
try {
  corpo = JSON.parse(texto);
} catch {
  corpo = { ok: false, error: texto.slice(0, 300) };
}
console.log(`HTTP ${resposta.status}`);
console.log(JSON.stringify(corpo, null, 2));
process.exit(resposta.ok ? 0 : 1);
