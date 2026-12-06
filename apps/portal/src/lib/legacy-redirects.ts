/**
 * Endereços antigos que saíram do ar na limpeza do acervo e ainda aparecem no
 * Google como 404. Cada um aponta para a matéria atual mais próxima ou, quando
 * não há equivalente, para a categoria do assunto.
 *
 * Só é consultado quando a página não existe: se um artigo, tag ou autor voltar
 * a usar o mesmo endereço, ele aparece normalmente e o redirecionamento some.
 */

const CATEGORIA = {
  brasil: "/categoria/brasil",
  esportes: "/categoria/esportes",
  financas: "/categoria/financas",
  games: "/categoria/games",
  marketing: "/categoria/marketing",
} as const;

const artigo = (slug: string) => `/artigos/${slug}`;

const GOLPES = artigo("golpes-digitais-mais-comuns-como-se-proteger");
const RENDA_FIXA_INICIANTES = artigo("guia-renda-fixa-iniciantes-2026");
const TESOURO_CDB_LCI = artigo("tesouro-selic-cdb-lci-qual-rende-mais-iniciantes");
const CONSORCIO = artigo("como-funciona-consorcio-vale-a-pena-carro-casa-imovel");
const CPTM = artigo("falha-linha-11-coral-cptm-o-que-fazer");
const JUSTA_CAUSA = artigo("justa-causa-direitos-trabalhador-o-que-perde");

export const legacyArticleRedirects: Record<string, string> = {
  // Matéria atual equivalente
  "saque-aniversario-fgts-como-antecipar": artigo("como-funciona-fgts-saldo-saques-modalidades"),
  "golpe-do-pix-como-identificar-links-falsos": GOLPES,
  "como-evitar-golpes-com-pix": GOLPES,
  "golpes-em-marketplace-como-se-proteger": GOLPES,
  "senhas-fortes-e-autenticacao-em-duas-etapas": GOLPES,
  "seguranca-digital-no-celular-como-proteger-dados": GOLPES,
  "celular-seguro-como-bloquear-aparelho": artigo("celular-usado-roubado-como-consultar-imei-evitar-golpe"),
  "renda-fixa-cdi-selic-como-funciona": artigo("o-que-e-cdi-como-afeta-investimentos"),
  "tesouro-selic-como-investir": TESOURO_CDB_LCI,
  "fgc-fundo-garantidor-de-creditos": artigo("o-que-e-fgc-protecao-investimentos"),
  "financiamento-ou-consorcio": CONSORCIO,
  "como-funciona-o-lance-no-consorcio": CONSORCIO,
  "dicas-para-comprar-casa-propria": artigo("financiamento-imovel-sac-ou-price-como-funciona-qual-escolher"),
  "como-organizar-orcamento-familiar": artigo("como-sair-das-dividas-passo-a-passo"),
  "como-consultar-status-cptm-metro-sp": CPTM,
  "comprovante-atraso-transporte-publico-como-registrar": CPTM,
  "tecnologia-na-linha-de-gol": artigo("o-que-e-var-como-funciona-futebol"),
  "ps5-com-leitor-ou-digital-qual-comprar": artigo("sony-fim-discos-fisicos-playstation-2028-o-que-muda"),
  "direitos-trabalhistas-clt": JUSTA_CAUSA,
  "seguro-desemprego-quem-tem-direito-como-pedir": JUSTA_CAUSA,
  "direitos-trabalhistas-feriados-trabalho": artigo("9-de-julho-feriado-sp-o-que-abre-bancos-comercio-direitos"),
  "inss-aposentadoria-regras-beneficios": artigo("salario-minimo-2026-valor-reajuste-o-que-indexa"),

  // Sem equivalente: categoria do assunto
  "pec-emenda-constitucional-como-funciona": CATEGORIA.brasil,
  "como-consultar-multas-de-transito": CATEGORIA.brasil,
  "como-consultar-multas-renavam-pela-internet": CATEGORIA.brasil,
  "cnh-digital-como-baixar-e-usar": CATEGORIA.brasil,
  "documentos-para-regularizar-veiculo": CATEGORIA.brasil,
  "superlotacao-carceraria-brasil-dados-atuais": CATEGORIA.brasil,
  "bilhete-unico-top-integracao-sp": CATEGORIA.brasil,
  "feriados-estaduais-e-nacionais-brasil": CATEGORIA.brasil,
  "impostos-federais-o-que-sao": CATEGORIA.financas,
  "reforma-tributaria-ibs-cbs-o-que-muda": CATEGORIA.financas,
  "risco-regulatorio-investimentos": CATEGORIA.financas,
  "como-comecar-investir-acoes-b3": CATEGORIA.financas,
  "bens-investimentos-ou-renda-passiva": CATEGORIA.financas,
  "calendario-esportivo-como-acompanhar-eventos-ao-vivo": CATEGORIA.esportes,
  "calendario-esportivo-como-funciona": CATEGORIA.esportes,
  "como-funciona-copa-do-mundo": CATEGORIA.esportes,
  "historia-da-copa-do-mundo": CATEGORIA.esportes,
  "regras-do-futebol": CATEGORIA.esportes,
  "regras-do-futebol-guia-completo": CATEGORIA.esportes,
  "alto-rendimento-esportivo-preparacao-atletas": CATEGORIA.esportes,
  "melhores-jogos-multijogador-online": CATEGORIA.games,
  "como-montar-um-setup-gamer-em-casa": CATEGORIA.games,
  "como-montar-pc-gamer": CATEGORIA.games,
  "ssd-ps5-como-escolher-e-instalar": CATEGORIA.games,
  "playstation-plus-essential-extra-deluxe-diferencas": CATEGORIA.games,
  "historia-dos-games": CATEGORIA.games,
};

export const legacyTagRedirects: Record<string, string> = {
  alimentos: artigo("como-economizar-supermercado-alimentos-em-alta"),
  "calendario-editorial": artigo("calendario-editorial-semanal-21-pautas-sem-canibalizacao"),
  seo: CATEGORIA.marketing,
  conteudo: CATEGORIA.marketing,
  publishers: CATEGORIA.marketing,
  selic: artigo("taxa-selic-decisao-copom-impacto-investimentos-renda-fixa"),
  "tesouro-selic": TESOURO_CDB_LCI,
  "tesouro-direto": TESOURO_CDB_LCI,
  cdb: TESOURO_CDB_LCI,
  lci: artigo("lci-lca-isencao-ir-quando-compensam"),
  "renda-fixa": RENDA_FIXA_INICIANTES,
  "investimentos-para-iniciantes": RENDA_FIXA_INICIANTES,
  investimentos: CATEGORIA.financas,
};

export const legacyAuthorRedirects: Record<string, string> = {
  "redacao-fato-nacional": "/autores/redacao-ia-com-revisao-humana",
};

export function findLegacyRedirect(map: Record<string, string>, slug: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(map, slug) ? map[slug] : undefined;
}
