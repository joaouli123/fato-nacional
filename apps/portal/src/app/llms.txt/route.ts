import { getArticles, getCategories } from "@/lib/data/repository";
import { siteConfig } from "@/lib/site";
import { absoluteUrl } from "@/lib/utils";

export const revalidate = 600;

// Mapa do site para buscadores de IA (llms.txt): quem somos, editorias,
// políticas e os artigos mais recentes, com link e resumo.
function line(value: string | undefined): string {
  return (value || "").replace(/\s+/g, " ").trim();
}

export async function GET() {
  const [articles, categories] = await Promise.all([getArticles(), getCategories()]);
  const recent = articles.slice(0, 60);

  const body = [
    `# ${siteConfig.name}`,
    "",
    `> ${line(siteConfig.description)}`,
    "",
    "Portal brasileiro de notícias e guias de serviço. Todo artigo cita as fontes consultadas, com link para a página do dado, e mostra a data de publicação e de atualização. Temas sensíveis (finanças, saúde, direito) só são publicados depois de revisão humana registrada.",
    "",
    "## Editorias",
    ...categories.map((c) => `- [${c.name}](${absoluteUrl(`/categoria/${c.slug}`)}): ${line(c.description)}`),
    "",
    "## Como trabalhamos",
    `- [Política editorial](${absoluteUrl("/politica-editorial")})`,
    `- [Como usamos IA](${absoluteUrl("/como-usamos-ia")})`,
    `- [Política de correções](${absoluteUrl("/politica-de-correcoes")})`,
    `- [Expediente](${absoluteUrl("/expediente")})`,
    `- [Contato](${absoluteUrl("/contato")})`,
    "",
    "## Artigos recentes",
    ...recent.map((a) => `- [${line(a.headline)}](${absoluteUrl(`/artigos/${a.slug}`)}): ${line(a.metaDescription || a.description)}`),
    "",
    "## Mais",
    `- [Sitemap](${absoluteUrl("/sitemap.xml")})`,
    `- [RSS](${absoluteUrl("/rss.xml")})`,
    "",
  ].join("\n");

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=600, stale-while-revalidate=3600",
    },
  });
}
