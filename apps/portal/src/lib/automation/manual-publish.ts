import { getPayload } from "payload";
import config from "@payload-config";
import sharp from "sharp";
import { z } from "zod";
import { categories as seedCategories, authorProfiles } from "@/lib/data/seed";
import { meetsPublishBar } from "@/lib/agents/editorial-standard";
import { scoreArticle, YMYL_CATEGORIES } from "@/lib/agents/score";
import { auditArticleLinks, type CheckedExternalSource } from "@/lib/agents/source-validation";
import { getAutomationSettings, matchesBlockedTopic } from "@/lib/automation/settings";
import { countArticlesCreatedToday } from "@/lib/automation/budget";
import { fetchStockImage } from "@/lib/images/stock";
import { r2Configured, r2Put } from "@/lib/images/r2";
import { getArticles } from "@/lib/data/repository";
import { absoluteUrl, slugify } from "@/lib/utils";

/**
 * Publicação de um artigo já escrito e checado fora do portal (pauta, pesquisa e
 * redação feitas pelo editor-assistente). O portal não gera texto aqui: só valida
 * links e fontes, pontua com o mesmo portão da automação, busca a imagem de banco,
 * grava e publica. Temas sensíveis (YMYL ou risco alto) vão para a fila de revisão
 * humana do /admin, a não ser que o /admin libere a publicação direta
 * (autoApproveSensitive): aí saem com recibo de aprovação automática, sem revisor, e o
 * site informa isso ao leitor. "Exigir revisão humana para todos" vence essa opção.
 */

export const AUTHOR_BY_CATEGORY: Record<string, string> = {
  financas: "Mesa de Economia",
  brasil: "Mesa de Economia",
  mundo: "Mesa Internacional",
  "tecnologia-e-ia": "Mesa de Tecnologia",
  marketing: "Mesa de Tecnologia",
  esportes: "Mesa de Esportes",
  games: "Mesa de Cultura",
  entretenimento: "Mesa de Cultura",
};

const IMAGE_QUERY_BY_CATEGORY: Record<string, string> = {
  games: "video game console controller gaming",
  entretenimento: "cinema streaming tv remote popcorn",
  esportes: "stadium sport football arena",
  financas: "finance money calculator brazil",
  "tecnologia-e-ia": "technology security laptop digital",
  brasil: "brazil documents public service government",
  mundo: "world map global economy",
};

export const manualArticleSchema = z.object({
  headline: z.string().trim().min(20).max(140),
  slug: z.string().trim().regex(/^[a-z0-9-]{8,90}$/),
  seoTitle: z.string().trim().min(20).max(70),
  metaDescription: z.string().trim().min(70).max(170),
  summary: z.string().trim().min(80).max(600),
  contentHtml: z.string().trim().min(1500),
  category: z.string().trim().regex(/^[a-z0-9-]{3,80}$/),
  tags: z.array(z.string().trim().min(2).max(120)).min(1).max(8),
  primaryKeyword: z.string().trim().min(3).max(120),
  readingTime: z.string().trim().min(3).max(20),
  contentType: z.enum(["news", "article", "guide", "service"]),
  primaryIntent: z.string().trim().max(600).optional(),
  imageQuery: z.string().trim().min(3).max(160).optional(),
  imageAlt: z.string().trim().min(10).max(200).optional(),
  imageCaption: z.string().trim().min(10).max(300).optional(),
  /** true = substitui um artigo já publicado com o mesmo slug (atualização editorial). */
  update: z.boolean().optional(),
  /** true = só valida e pontua; não grava nada. */
  dryRun: z.boolean().optional(),
});

export type ManualArticle = z.infer<typeof manualArticleSchema>;

type PayloadClient = Awaited<ReturnType<typeof getPayload>>;

export function minimalLexical(text: string) {
  return {
    root: {
      type: "root", format: "", indent: 0, version: 1, direction: "ltr" as const,
      children: [
        {
          type: "paragraph", format: "", indent: 0, version: 1, direction: "ltr" as const,
          children: [{ type: "text", format: 0, style: "", mode: "normal" as const, detail: 0, text, version: 1 }],
        },
      ],
    },
  };
}

async function findOrCreateCategory(payload: PayloadClient, slug: string) {
  const found = await payload.find({ collection: "categories", where: { slug: { equals: slug } }, limit: 1, depth: 0, overrideAccess: true });
  if (found.docs.length) return found.docs[0].id;
  const seed = seedCategories.find((c) => c.slug === slug);
  const created = await payload.create({
    collection: "categories",
    data: { name: seed?.name || slug, slug, description: seed?.description || "", color: seed?.color || "#0f766e" },
    overrideAccess: true,
  });
  return created.id;
}

async function findOrCreateAuthor(payload: PayloadClient, name: string) {
  const slug = slugify(name);
  const found = await payload.find({ collection: "authors", where: { slug: { equals: slug } }, limit: 1, depth: 0, overrideAccess: true });
  if (found.docs.length) return found.docs[0].id;
  const profile = authorProfiles.find((p) => p.slug === slug);
  const created = await payload.create({
    collection: "authors",
    data: {
      name, slug,
      role: profile?.role || "Redação",
      bio: profile?.bio || "",
      disclosure: "Conteúdo produzido com apoio de IA; revisão humana é informada quando efetivamente registrada.",
    },
    overrideAccess: true,
  });
  return created.id;
}

async function findOrCreateTag(payload: PayloadClient, name: string) {
  const slug = slugify(name).slice(0, 80);
  const found = await payload.find({ collection: "tags", where: { slug: { equals: slug } }, limit: 1, depth: 0, overrideAccess: true });
  if (found.docs.length) return found.docs[0].id;
  const created = await payload.create({
    collection: "tags",
    data: { name: name.trim().slice(0, 120), slug },
    overrideAccess: true,
  });
  return created.id;
}

async function findOrCreateSource(payload: PayloadClient, source: CheckedExternalSource) {
  const found = await payload.find({ collection: "sources", where: { url: { equals: source.href } }, limit: 1, depth: 0, overrideAccess: true });
  const data = {
    name: (source.text || source.authorityKey).slice(0, 180),
    url: source.href,
    finalUrl: source.finalUrl,
    sourceType: source.official ? "official" : "recognized_media",
    reliability: source.official ? 0.95 : 0.75,
    httpStatus: source.status ?? undefined,
    retrievedAt: new Date().toISOString(),
    publisher: source.authorityKey,
  };
  if (found.docs.length) {
    const updated = await payload.update({ collection: "sources", id: found.docs[0].id, data, overrideAccess: true });
    return updated.id;
  }
  const created = await payload.create({ collection: "sources", data, overrideAccess: true });
  return created.id;
}

/** Tira o <a> (mantém o texto) de links externos que não abrem e de links internos para slugs inexistentes. */
function stripLinks(html: string, shouldStrip: (href: string) => boolean): string {
  return html.replace(
    /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (full, href: string, body: string) => (shouldStrip(href.trim()) ? body : full),
  );
}

export type ManualPublishResult =
  | { ok: true; outcome: "dry_run" | "published" | "human_review_required" | "updated"; slug: string; url: string; score: number; warnings: string[]; removedLinks: string[]; sources: number; sensitive: boolean; autoApproved: boolean }
  | { ok: false; status: number; error: string; details?: unknown };

export async function publishManualArticle(input: ManualArticle): Promise<ManualPublishResult> {
  const settings = await getAutomationSettings();
  if (!settings.enabled) {
    return { ok: false, status: 423, error: "Automação desligada em /admin (Configurações da automação)." };
  }
  if (!settings.categoriesEnabled.includes(input.category)) {
    return { ok: false, status: 400, error: `Editoria "${input.category}" desligada em /admin.` };
  }
  const blocked = matchesBlockedTopic(`${input.headline} ${input.primaryKeyword}`, settings.blockedTopics);
  if (blocked) return { ok: false, status: 400, error: `Tema bloqueado em /admin: ${blocked}` };

  const published = await getArticles();
  const knownSlugs = new Set(published.map((a) => a.slug));
  const exists = knownSlugs.has(input.slug);
  if (exists && !input.update) {
    return { ok: false, status: 409, error: `Já existe artigo com o slug ${input.slug}. Use update: true para atualizar.` };
  }
  if (!exists && !input.dryRun && !input.update) {
    const today = await countArticlesCreatedToday();
    if (today >= settings.maxPostsPerDay) {
      return { ok: false, status: 429, error: `Limite diário de ${settings.maxPostsPerDay} posts atingido (definido em /admin).` };
    }
  }
  knownSlugs.delete(input.slug);

  const ymyl = (YMYL_CATEGORIES as readonly string[]).includes(input.category);

  // Links: externos que não abrem e internos para slug inexistente perdem o <a>.
  let html = input.contentHtml;
  let linkAudit = await auditArticleLinks({ html, knownArticleSlugs: knownSlugs, ymyl });
  const removedLinks = [
    ...linkAudit.invalidExternal.map((link) => link.href),
    ...linkAudit.brokenInternal.map((link) => link.href),
  ];
  if (removedLinks.length) {
    const broken = new Set(removedLinks.map((href) => href.trim()));
    html = stripLinks(html, (href) => broken.has(href));
    linkAudit = await auditArticleLinks({ html, knownArticleSlugs: knownSlugs, ymyl });
  }

  const author = AUTHOR_BY_CATEGORY[input.category] || "Redação Fato Nacional";
  const nowIso = new Date().toISOString();
  const imagePath = `/api/media/articles/${input.slug}.webp`;
  const imageAlt = input.imageAlt || `Imagem ilustrativa sobre ${input.headline}`;
  const gate = scoreArticle({
    slug: input.slug,
    headline: input.headline,
    description: input.summary,
    category: input.category,
    author,
    publishedAt: nowIso,
    readingTime: input.readingTime,
    image: imagePath,
    imageAlt,
    tags: input.tags,
    content: [],
    contentHtml: html,
    seoTitle: input.seoTitle,
    metaDescription: input.metaDescription,
    summary: input.summary,
    updatedAt: nowIso.slice(0, 10),
  }, {
    validInternalSlugs: knownSlugs,
    strictInternalLinks: true,
    officialSourceUrls: linkAudit.officialSourceUrls,
    criticalIssues: linkAudit.criticalIssues,
    requireHumanReviewForSensitive: false,
  });
  const warnings = gate.warnings.map((issue) => `${issue.label}: ${issue.detail}`);
  if (!gate.passes || !meetsPublishBar(gate.score, ymyl)) {
    return {
      ok: false,
      status: 422,
      error: `Reprovado no portão editorial (nota ${gate.score}).`,
      details: {
        missing: gate.missing,
        hardBlockers: gate.hardBlockers.map((issue) => `${issue.label}: ${issue.detail}`),
        warnings,
        removedLinks,
        linkIssues: linkAudit.criticalIssues,
      },
    };
  }

  const url = absoluteUrl(`/artigos/${input.slug}`);
  const validSources = [...new Map(
    linkAudit.external
      .filter((source) => source.valid)
      .map((source) => [source.finalUrl || source.href, source] as const),
  ).values()];
  if (input.dryRun) {
    return {
      ok: true,
      outcome: "dry_run",
      slug: input.slug,
      url,
      score: gate.score,
      warnings,
      removedLinks,
      sources: validSources.length,
      sensitive: ymyl,
      autoApproved: ymyl && settings.autoApproveSensitive && !settings.requireHumanReviewAll,
    };
  }

  if (!r2Configured()) return { ok: false, status: 500, error: "R2 não configurado para a imagem." };
  const query = input.imageQuery || `${IMAGE_QUERY_BY_CATEGORY[input.category] || "editorial news brazil"} ${input.primaryKeyword}`;
  const stock = await fetchStockImage(query);
  if (!stock) return { ok: false, status: 502, error: `Nenhuma imagem licenciável encontrada para "${query}".` };
  const webp = await sharp(stock.buffer)
    .resize(1600, 900, { fit: "cover", position: "attention" })
    .webp({ quality: 72 })
    .toBuffer();
  await r2Put(`articles/${input.slug}.webp`, webp, "image/webp");

  const payload = await getPayload({ config });
  const uniqueTags = [...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean))];
  const [categoryId, authorId, tagIds, sourceIds] = await Promise.all([
    findOrCreateCategory(payload, input.category),
    findOrCreateAuthor(payload, author),
    Promise.all(uniqueTags.map((tag) => findOrCreateTag(payload, tag))),
    Promise.all(validSources.map((source) => findOrCreateSource(payload, source))),
  ]);

  // Sensível (YMYL): fila de revisão humana, salvo se o /admin liberou a publicação
  // direta (autoApproveSensitive). "Exigir revisão para todos" vence as duas opções.
  const autoApproved = ymyl && settings.autoApproveSensitive && !settings.requireHumanReviewAll;
  const reviewRequired = settings.requireHumanReviewAll || (ymyl && !autoApproved);
  const now = new Date();
  const nextReview = new Date(now.getTime() + (ymyl ? 90 : input.contentType === "news" ? 30 : 180) * 86_400_000);
  const data = {
    headline: input.headline,
    seoTitle: input.seoTitle,
    socialTitle: input.seoTitle,
    description: input.summary,
    slug: input.slug,
    primaryKeyword: input.primaryKeyword,
    primaryCategory: categoryId,
    tags: tagIds,
    summary: input.summary,
    readingTime: input.readingTime,
    content: minimalLexical(input.summary),
    contentHtml: html,
    imagePath,
    imageAlt,
    imageCaption: input.imageCaption || `Imagem de apoio sobre ${input.headline}`,
    imageCredit: stock.credit,
    imageProvider: stock.provider,
    imageLicense: stock.license,
    imageSourceUrl: stock.sourceUrl,
    sources: sourceIds,
    author: authorId,
    nextReviewAt: nextReview.toISOString(),
    contentType: input.contentType,
    editorialRunId: `editor-assistente-${now.getTime()}`,
    primaryIntent: input.primaryIntent || input.summary,
    updateTriggers: ["mudança em fonte oficial", "queda de desempenho", "revisão programada"],
    riskLevel: (ymyl || reviewRequired ? "high" : "low") as "high" | "low",
    status: (reviewRequired ? "human_review" : "published") as "human_review" | "published",
    scores: { editorial: gate.score, checks: gate.checks },
    qualityReport: {
      gate,
      linkAudit,
      origin: "editor-assistente",
      removedLinks,
      approval: autoApproved ? "automatic" : reviewRequired ? "human_review_queue" : "standard",
    },
    meta: { title: input.seoTitle, description: input.metaDescription },
    _status: (reviewRequired ? "draft" : "published") as "draft" | "published",
  };

  if (exists && input.update) {
    const found = await payload.find({ collection: "articles", where: { slug: { equals: input.slug } }, limit: 1, depth: 0, overrideAccess: true });
    const current = found.docs[0] as { id: string | number; publishedAt?: string } | undefined;
    if (!current) return { ok: false, status: 404, error: "Artigo para atualizar não encontrado." };
    await payload.update({
      collection: "articles",
      id: current.id,
      data: { ...data, ...(reviewRequired ? {} : { editorialUpdatedAt: now.toISOString() }) },
      overrideAccess: true,
      // Só o servidor monta este contexto (não chega por HTTP): o hook de Articles grava
      // o recibo de aprovação automática no lugar de exigir um revisor logado.
      context: { autoApproved },
    });
    return {
      ok: true,
      outcome: reviewRequired ? "human_review_required" : "updated",
      slug: input.slug,
      url,
      score: gate.score,
      warnings,
      removedLinks,
      sources: validSources.length,
      sensitive: ymyl,
      autoApproved,
    };
  }

  await payload.create({
    collection: "articles",
    data: {
      ...data,
      ...(reviewRequired ? {} : { publishedAt: now.toISOString(), editorialUpdatedAt: now.toISOString() }),
    },
    overrideAccess: true,
    context: { autoApproved },
  });
  return {
    ok: true,
    outcome: reviewRequired ? "human_review_required" : "published",
    slug: input.slug,
    url,
    score: gate.score,
    warnings,
    removedLinks,
    sources: validSources.length,
    sensitive: ymyl,
    autoApproved,
  };
}
