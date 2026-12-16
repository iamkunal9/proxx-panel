/**
 * proxx: the decision-model and embeddings upstreams as AI provider brands.
 *
 * They live in the proxx section of the config and are read and written through
 * `/v8/management/proxx/{decisions,embeddings}` (see `src/services/api/proxxPassthrough.ts`), not
 * the generic config. The upstream workbench only sees them through the dispatch hooks listed in
 * `docs/proxx.md`.
 */

import openaiLightLogo from '@/assets/icons/openai-light.svg';
import openaiDarkLogo from '@/assets/icons/openai-dark.svg';
import type {
  DecisionVendorConfig,
  DecisionVendorId,
  EmbeddingProviderConfig,
} from '@/types/proxx';
import type { ProviderBrandLogo } from '../brandLogos';
import type { ProviderDescriptor } from '../descriptors';

export type ProxxDecisionBrand = 'proxxTypesafe' | 'proxxOpenaiDecisions';
export type ProxxProviderBrand = ProxxDecisionBrand | 'proxxEmbeddings';

/** Rail order: after the upstream provider brands. */
export const PROXX_PROVIDER_BRANDS: readonly ProxxProviderBrand[] = [
  'proxxTypesafe',
  'proxxOpenaiDecisions',
  'proxxEmbeddings',
];

const PROXX_BRAND_SET: ReadonlySet<string> = new Set(PROXX_PROVIDER_BRANDS);

export const isProxxBrand = (brand: string): brand is ProxxProviderBrand =>
  PROXX_BRAND_SET.has(brand);

export const isProxxDecisionBrand = (brand: string): brand is ProxxDecisionBrand =>
  brand === 'proxxTypesafe' || brand === 'proxxOpenaiDecisions';

export const DECISION_BRAND_VENDOR: Record<ProxxDecisionBrand, DecisionVendorId> = {
  proxxTypesafe: 'typesafe',
  proxxOpenaiDecisions: 'openai',
};

/** The client route each brand serves. */
export const PROXX_BRAND_ROUTES: Record<ProxxProviderBrand, string> = {
  proxxTypesafe: 'POST /v1/systemone',
  proxxOpenaiDecisions: 'POST /v1/decisions',
  proxxEmbeddings: 'POST /v1/embeddings',
};

/** i18n key of a brand's display name: upstream brands keep theirs, proxx brands use `proxx.*`. */
export const providerBrandNameKey = (brand: string): string =>
  isProxxBrand(brand)
    ? `proxx.passthrough.brands.${brand}`
    : `providersPage.providerNames.${brand}`;

export type ProxxResourceSelector =
  | { brand: ProxxDecisionBrand; vendor: DecisionVendorId }
  | { brand: 'proxxEmbeddings'; name: string; index: number };

/** What a proxx sheet form submits, carried on `ProviderEntryFormInput.proxx`. */
export type ProxxProviderDraft =
  | { kind: 'decision'; vendor: DecisionVendorId; config: DecisionVendorConfig }
  | { kind: 'embedding'; config: EmbeddingProviderConfig };

const descriptor = (
  id: ProxxProviderBrand,
  patch: Partial<ProviderDescriptor>
): ProviderDescriptor => ({
  id,
  supportsName: false,
  supportsApiKey: false,
  supportsDisabled: false,
  supportsBaseUrl: true,
  baseUrlRequired: false,
  supportsProxyUrl: true,
  supportsPrefix: false,
  supportsModels: false,
  supportsHeaders: false,
  supportsExcludedModels: false,
  supportsPriority: false,
  supportsRequestScopedErrors: false,
  supportsTestModel: false,
  supportsWebsockets: false,
  supportsCloak: false,
  supportsApiKeyEntries: false,
  sheetSize: 'md',
  ...patch,
});

export const PROXX_PROVIDER_DESCRIPTORS: Record<ProxxProviderBrand, ProviderDescriptor> = {
  proxxTypesafe: descriptor('proxxTypesafe', {}),
  proxxOpenaiDecisions: descriptor('proxxOpenaiDecisions', {}),
  proxxEmbeddings: descriptor('proxxEmbeddings', {
    supportsName: true,
    baseUrlRequired: true,
    supportsModels: true,
    sheetSize: 'lg',
  }),
};

/* Simple line glyphs on the themed logo tile, drawn in the panel accent colour. */
const glyph = (paths: string, stroke: string): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`
  )}`;

/** TypeSafe: a "T" in braces (typed judgments). */
const TYPESAFE_GLYPH =
  '<path d="M8 4H7a2 2 0 0 0-2 2v3.5a2.5 2.5 0 0 1-2 2.5 2.5 2.5 0 0 1 2 2.5V18a2 2 0 0 0 2 2h1"/>' +
  '<path d="M16 4h1a2 2 0 0 1 2 2v3.5a2.5 2.5 0 0 0 2 2.5 2.5 2.5 0 0 0-2 2.5V18a2 2 0 0 1-2 2h-1"/>' +
  '<path d="M9 8.5h6"/><path d="M12 8.5v7.5"/>';

/** Embeddings: points in a vector space with an axis arrow. */
const EMBEDDINGS_GLYPH =
  '<path d="M4 20 20 4"/><path d="M14 4h6v6"/>' +
  '<circle cx="7" cy="9" r="1.6"/><circle cx="15" cy="16" r="1.6"/><circle cx="10" cy="15" r="1.6"/>';

const LIGHT_STROKE = '#5e6ad2';
const DARK_STROKE = '#a3abf5';

export const PROXX_PROVIDER_LOGOS: Record<ProxxProviderBrand, ProviderBrandLogo> = {
  proxxTypesafe: {
    src: glyph(TYPESAFE_GLYPH, LIGHT_STROKE),
    darkSrc: glyph(TYPESAFE_GLYPH, DARK_STROKE),
  },
  proxxOpenaiDecisions: { src: openaiLightLogo, darkSrc: openaiDarkLogo, transparent: true },
  proxxEmbeddings: {
    src: glyph(EMBEDDINGS_GLYPH, LIGHT_STROKE),
    darkSrc: glyph(EMBEDDINGS_GLYPH, DARK_STROKE),
  },
};
