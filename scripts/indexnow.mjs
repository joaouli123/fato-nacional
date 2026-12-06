// Avisa o IndexNow (Bing, Yandex, Seznam, Naver e outros) das páginas do sitemap no ar.
//
// Uso, depois que o deploy terminar:
//   node scripts/indexnow.mjs             avisa todas as páginas do sitemap
//   node scripts/indexnow.mjs --conferir  só confere se a chave está no ar
//   node scripts/indexnow.mjs <url> [url...]  avisa só esses endereços (post novo)
//
// A chave é pública por definição e mora em apps/portal/public/4f51d7e457d21a48208657f84464ea12.txt (nome igual ao conteúdo).
// Não apagar esse arquivo: sem ele o IndexNow recusa os avisos.
// Resposta 200 ou 202 = aviso aceito. Basta rodar uma vez por mudança.
const HOST = "www.fatonacional.com";
const CHAVE = "4f51d7e457d21a48208657f84464ea12";
const LOCAL_CHAVE = `https://${HOST}/${CHAVE}.txt`;
// O Cloudflare barra agentes genéricos: mandar um nome próprio.
const AGENTE = { "User-Agent": "indexnow-fato/1.0" };

async function texto(url) {
  const resposta = await fetch(url, { headers: AGENTE });
  if (!resposta.ok) throw new Error(`${url} respondeu ${resposta.status}`);
  return resposta.text();
}

async function enderecos(url) {
  const xml = await texto(url);
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
  if (!xml.includes("<sitemapindex")) return locs;
  const filhos = await Promise.all(locs.map(enderecos));
  return filhos.flat();
}

const noAr = await texto(LOCAL_CHAVE).catch(() => "");
if (noAr.trim() !== CHAVE) {
  console.error(`Chave fora do ar ou diferente em ${LOCAL_CHAVE}`);
  process.exit(1);
}
console.log(`Chave no ar: ${LOCAL_CHAVE}`);
if (process.argv.includes("--conferir")) process.exit(0);

// Endereços passados na linha de comando: avisa só eles (post novo), sem reenviar o site inteiro.
const pedidos = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const origem = pedidos.length ? pedidos : await enderecos(`https://${HOST}/sitemap.xml`);
const urls = [...new Set(origem)].filter((u) => new URL(u).host === HOST);
if (urls.length === 0) {
  console.error(`Nenhum endereço de ${HOST} para avisar.`);
  process.exit(1);
}
const resposta = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8", ...AGENTE },
  body: JSON.stringify({ host: HOST, key: CHAVE, keyLocation: LOCAL_CHAVE, urlList: urls.slice(0, 10000) }),
});
const aceito = resposta.status === 200 || resposta.status === 202;
console.log(`IndexNow respondeu ${resposta.status} para ${urls.length} endereço(s): ${aceito ? "aceito" : "recusado"}`);
process.exit(aceito ? 0 : 1);
