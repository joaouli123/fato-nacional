import { describe, expect, it } from "vitest";
import {
  findLegacyRedirect,
  legacyArticleRedirects,
  legacyAuthorRedirects,
  legacyTagRedirects,
} from "./legacy-redirects";

const all = { ...legacyArticleRedirects, ...legacyTagRedirects, ...legacyAuthorRedirects };

describe("legacy redirects", () => {
  it("aponta só para endereços internos de artigo, categoria ou autor", () => {
    for (const target of Object.values(all)) {
      expect(target).toMatch(/^\/(artigos|categoria|autores)\/[a-z0-9-]+$/);
    }
  });

  it("nunca redireciona um endereço para ele mesmo", () => {
    for (const [slug, target] of Object.entries(legacyArticleRedirects)) {
      expect(target).not.toBe(`/artigos/${slug}`);
    }
  });

  it("ignora chaves herdadas do objeto", () => {
    expect(findLegacyRedirect(legacyArticleRedirects, "constructor")).toBeUndefined();
    expect(findLegacyRedirect(legacyArticleRedirects, "toString")).toBeUndefined();
  });

  it("acha os endereços antigos", () => {
    expect(findLegacyRedirect(legacyArticleRedirects, "fgc-fundo-garantidor-de-creditos")).toBe(
      "/artigos/o-que-e-fgc-protecao-investimentos",
    );
    expect(findLegacyRedirect(legacyAuthorRedirects, "redacao-fato-nacional")).toBe(
      "/autores/redacao-ia-com-revisao-humana",
    );
  });
});
