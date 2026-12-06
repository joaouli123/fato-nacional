import { NextResponse } from "next/server";
import { manualArticleSchema, publishManualArticle } from "@/lib/automation/manual-publish";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Publica um artigo já escrito e checado pelo editor-assistente (tarefa agendada).
// POST com x-admin-token. Corpo: ver manualArticleSchema; { dryRun: true } só valida.
// Temas YMYL (finanças etc.) entram como rascunho na fila de revisão humana.
function authorized(request: Request): boolean {
  const token = request.headers.get("x-admin-token") || "";
  const accepted = [process.env.AUTOMATION_TOKEN, process.env.IMAGE_GEN_TOKEN].filter(Boolean);
  return Boolean(token) && accepted.includes(token);
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const parsed = manualArticleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "corpo inválido", details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) },
      { status: 400 },
    );
  }
  try {
    const result = await publishManualArticle(parsed.data);
    if (!result.ok) {
      return NextResponse.json(result, { status: result.status });
    }
    return NextResponse.json(result, { status: result.outcome === "published" ? 201 : 200 });
  } catch (error) {
    return NextResponse.json({ ok: false, error: (error as Error).message.slice(0, 500) }, { status: 500 });
  }
}
