import type { Article, ArticleReviewer } from "@/lib/data/seed";

const SENSITIVE_CATEGORIES = new Set([
  "financas",
  "saude",
  "direito",
  "politica",
  "seguranca",
]);

const SHA256_PATTERN = /^(?:sha256:)?[a-f0-9]{64}$/i;

type ReviewFields = Pick<
  Article,
  | "reviewer"
  | "reviewedAt"
  | "reviewedContentHash"
  | "reviewedVersionMatches"
>;

export type PublicReviewStatus =
  | {
      kind: "verified";
      reviewer: ArticleReviewer;
      reviewedAt: string;
      reviewedContentHash: string;
    }
  | {
      /** Approved by the editorial gate with no human reviewer (enabled in /admin). */
      kind: "automatic";
      reviewedAt: string;
      reviewedContentHash: string;
    }
  | {
      kind: "none" | "incomplete" | "stale";
      reviewer?: ArticleReviewer;
    };

export function isSensitiveArticle(
  article: Pick<Article, "category" | "riskLevel">,
): boolean {
  return article.riskLevel === "high" || SENSITIVE_CATEGORIES.has(article.category);
}

export function getPublicReviewStatus(article: ReviewFields): PublicReviewStatus {
  const reviewedAt = article.reviewedAt;
  const reviewedContentHash = article.reviewedContentHash?.trim();
  const receiptIsComplete = Boolean(
    reviewedAt &&
      Number.isFinite(new Date(reviewedAt).getTime()) &&
      reviewedContentHash &&
      SHA256_PATTERN.test(reviewedContentHash),
  );

  if (!article.reviewer?.id.trim()) {
    // No reviewer: only a complete receipt bound to this exact version counts, and it
    // is reported as an automatic approval, never as a human review.
    if (receiptIsComplete && article.reviewedVersionMatches === true) {
      return {
        kind: "automatic",
        reviewedAt: reviewedAt as string,
        reviewedContentHash: reviewedContentHash as string,
      };
    }
    return { kind: "none" };
  }

  if (!reviewedAt || !reviewedContentHash || !receiptIsComplete) {
    return { kind: "incomplete", reviewer: article.reviewer };
  }

  if (article.reviewedVersionMatches !== true) {
    return { kind: "stale", reviewer: article.reviewer };
  }

  return {
    kind: "verified",
    reviewer: article.reviewer,
    reviewedAt,
    reviewedContentHash,
  };
}

export function hasVerifiedHumanReview(article: ReviewFields): boolean {
  return getPublicReviewStatus(article).kind === "verified";
}

/** Approved for publication: hash-bound human review or automatic approval. */
export function hasApprovedPublication(article: ReviewFields): boolean {
  const kind = getPublicReviewStatus(article).kind;
  return kind === "verified" || kind === "automatic";
}

/**
 * Public fail-closed gate. Sensitive content remains available in the CMS but
 * is excluded from every public repository consumer until its exact version
 * has a complete, hash-bound approval record (human review, or the automatic
 * approval that /admin can enable).
 */
export function isPubliclyEligibleArticle(
  article: Pick<
    Article,
    | "category"
    | "riskLevel"
    | "reviewer"
    | "reviewedAt"
    | "reviewedContentHash"
    | "reviewedVersionMatches"
  >,
): boolean {
  return !isSensitiveArticle(article) || hasApprovedPublication(article);
}
