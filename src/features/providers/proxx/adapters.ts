/**
 * proxx: pure mapping between the decision/embeddings settings and the workbench resource model,
 * and the drafts the proxx sheet form edits. No raw key ever enters a resource: stored keys are
 * only known by id and mask.
 */

import { DEFAULT_BASE_URLS } from '@/services/api/proxxPassthrough';
import type {
  DecisionsConfig,
  DecisionVendorConfig,
  DecisionVendorId,
  EmbeddingProviderConfig,
} from '@/types/proxx';
import {
  addKey,
  emptyProvider,
  resolvedAlias,
  validateDecisionVendor,
  validateEmbeddings,
  type ValidationIssue,
} from '@/features/passthroughModels/logic';
import type { ProviderEntryFormInput, ProviderGroup, ProviderResource } from '../types';
import {
  DECISION_BRAND_VENDOR,
  type ProxxDecisionBrand,
  type ProxxProviderBrand,
  type ProxxProviderDraft,
} from './brands';

export interface ProxxProvidersData {
  decisions: DecisionsConfig;
  embeddings: EmbeddingProviderConfig[];
}

/** Display names of the decision vendors (product names, not translated). */
export const DECISION_VENDOR_NAMES: Record<DecisionVendorId, string> = {
  typesafe: 'TypeSafe Jev',
  openai: 'OpenAI Decisions',
};

const VENDOR_BRAND: Record<DecisionVendorId, ProxxDecisionBrand> = {
  typesafe: 'proxxTypesafe',
  openai: 'proxxOpenaiDecisions',
};

/** A vendor shows as a resource once anything is configured for it. */
export const isDecisionVendorConfigured = (config: DecisionVendorConfig): boolean =>
  config.keys.length > 0 || Boolean(config.baseUrl.trim()) || Boolean(config.proxyUrl.trim());

const keyPreview = (config: { keys: { masked: string }[] }): string | null =>
  config.keys[0]?.masked ?? null;

export function decisionToResource(
  vendor: DecisionVendorId,
  config: DecisionVendorConfig
): ProviderResource {
  const brand = VENDOR_BRAND[vendor];
  const raw: ProxxProviderDraft = { kind: 'decision', vendor, config };
  return {
    id: `${brand}:${vendor}`,
    brand,
    originalIndex: 0,
    name: DECISION_VENDOR_NAMES[vendor],
    identifier: DECISION_VENDOR_NAMES[vendor],
    apiKeyPreview: keyPreview(config),
    apiKey: null,
    authIndex: null,
    baseUrl: config.baseUrl || null,
    proxyUrl: config.proxyUrl || null,
    prefix: null,
    modelCount: 0,
    models: [],
    priority: 0,
    headerCount: 0,
    excludedModelCount: 0,
    apiKeyEntryCount: config.keys.length,
    // Without a key the route cannot serve; show it like a disabled entry.
    disabled: config.keys.length === 0,
    flags: {},
    selector: { brand, vendor },
    raw,
  };
}

export function embeddingToResource(
  config: EmbeddingProviderConfig,
  index: number
): ProviderResource {
  const models = new Set<string>();
  config.models.forEach((model) => {
    if (model.name.trim()) models.add(model.name.trim());
    const alias = resolvedAlias(model);
    if (alias) models.add(alias);
  });
  const raw: ProxxProviderDraft = { kind: 'embedding', config };
  return {
    id: `proxxEmbeddings:${index}:${config.name}`,
    brand: 'proxxEmbeddings',
    originalIndex: index,
    name: config.name,
    identifier: config.name,
    apiKeyPreview: keyPreview(config),
    apiKey: null,
    authIndex: null,
    baseUrl: config.baseUrl || null,
    proxyUrl: config.proxyUrl || null,
    prefix: null,
    modelCount: config.models.length,
    models: Array.from(models),
    priority: 0,
    headerCount: 0,
    excludedModelCount: 0,
    apiKeyEntryCount: config.keys.length,
    disabled: config.keys.length === 0,
    flags: {},
    selector: { brand: 'proxxEmbeddings', name: config.name, index },
    raw,
  };
}

export function buildProxxGroups(data: ProxxProvidersData): ProviderGroup[] {
  const decisionGroup = (brand: ProxxDecisionBrand): ProviderGroup => {
    const vendor = DECISION_BRAND_VENDOR[brand];
    const config = data.decisions[vendor];
    return {
      id: brand,
      resources: isDecisionVendorConfigured(config) ? [decisionToResource(vendor, config)] : [],
    };
  };
  return [
    decisionGroup('proxxTypesafe'),
    decisionGroup('proxxOpenaiDecisions'),
    {
      id: 'proxxEmbeddings',
      resources: data.embeddings.map((provider, index) => embeddingToResource(provider, index)),
    },
  ];
}

/** The single resource of a decision brand, if configured; "New" opens it for editing. */
export const getProxxSingletonResource = (group: ProviderGroup | null): ProviderResource | null =>
  group && (group.id === 'proxxTypesafe' || group.id === 'proxxOpenaiDecisions')
    ? (group.resources[0] ?? null)
    : null;

/* -------------------------------------------------------------------------- */
/* drafts                                                                     */
/* -------------------------------------------------------------------------- */

export function initialProxxDraft(
  brand: ProxxProviderBrand,
  resource: ProviderResource | null
): ProxxProviderDraft {
  const raw = resource?.raw as ProxxProviderDraft | undefined;
  if (brand === 'proxxEmbeddings') {
    if (raw?.kind === 'embedding') {
      return { kind: 'embedding', config: { ...raw.config, keys: [...raw.config.keys] } };
    }
    return { kind: 'embedding', config: emptyProvider() };
  }
  const vendor = DECISION_BRAND_VENDOR[brand];
  if (raw?.kind === 'decision') {
    return { kind: 'decision', vendor, config: { ...raw.config, keys: [...raw.config.keys] } };
  }
  return {
    kind: 'decision',
    vendor,
    config: { baseUrl: '', proxyUrl: '', defaultBaseUrl: DEFAULT_BASE_URLS[vendor], keys: [] },
  };
}

/** Drops blank model rows the form keeps for typing. */
export function cleanProxxDraft(draft: ProxxProviderDraft): ProxxProviderDraft {
  if (draft.kind === 'decision') return draft;
  return {
    ...draft,
    config: {
      ...draft.config,
      models: draft.config.models.filter((model) => model.name.trim() || model.alias.trim()),
    },
  };
}

export const validateProxxDraft = (draft: ProxxProviderDraft): ValidationIssue | null =>
  draft.kind === 'decision'
    ? validateDecisionVendor(draft.config)
    : validateEmbeddings([cleanProxxDraft(draft).config as EmbeddingProviderConfig]);

/**
 * Adds a key still typed in the new-key input when the form is saved. Returns null when that text
 * is not a usable key (masked or already listed).
 */
export function withPendingKey(
  draft: ProxxProviderDraft,
  pending: string
): ProxxProviderDraft | null {
  if (!pending.trim()) return draft;
  const keys = addKey(draft.config.keys, pending);
  if (!keys) return null;
  return draft.kind === 'decision'
    ? { ...draft, config: { ...draft.config, keys } }
    : { ...draft, config: { ...draft.config, keys } };
}

/** Stable comparison value for dirty tracking (key ids and new raw keys, never masks). */
export const proxxDraftSignature = (draft: ProxxProviderDraft): string => {
  const keys = (list: { id?: string; key?: string }[]) =>
    list.map((entry) => entry.id ?? `new:${entry.key ?? ''}`);
  const clean = cleanProxxDraft(draft);
  const { config } = clean;
  return JSON.stringify({
    baseUrl: config.baseUrl.trim(),
    proxyUrl: config.proxyUrl.trim(),
    keys: keys(config.keys),
    ...(clean.kind === 'embedding'
      ? {
          name: clean.config.name.trim(),
          models: clean.config.models.map((model) => [model.name.trim(), model.alias.trim()]),
        }
      : {}),
  });
};

/**
 * Wraps a draft in the workbench form input. The shared fields are filled for completeness; the
 * proxx save path only reads `proxx`.
 */
export function proxxFormInput(draft: ProxxProviderDraft): ProviderEntryFormInput {
  const clean = cleanProxxDraft(draft);
  return {
    apiKey: '',
    name: clean.kind === 'embedding' ? clean.config.name.trim() : '',
    baseUrl: clean.config.baseUrl.trim(),
    proxyUrl: clean.config.proxyUrl.trim(),
    prefix: '',
    disabled: false,
    models:
      clean.kind === 'embedding'
        ? clean.config.models.map((model) => ({ name: model.name, alias: model.alias }))
        : [],
    headers: [],
    excludedModelsText: '',
    proxx: clean,
  };
}

/* -------------------------------------------------------------------------- */
/* embeddings list edits (the PUT replaces the whole list)                    */
/* -------------------------------------------------------------------------- */

/** Replaces the provider at `index`, or appends when `index` is null. */
export function upsertEmbeddingProvider(
  providers: EmbeddingProviderConfig[],
  provider: EmbeddingProviderConfig,
  index: number | null
): EmbeddingProviderConfig[] {
  if (index === null || index < 0 || index >= providers.length) return [...providers, provider];
  return providers.map((current, i) => (i === index ? provider : current));
}

export const removeEmbeddingProvider = (
  providers: EmbeddingProviderConfig[],
  index: number
): EmbeddingProviderConfig[] => providers.filter((_, i) => i !== index);

/** Clearing a vendor removes its keys and overrides; the route then answers "not configured". */
export const clearedDecisionVendor = (config: DecisionVendorConfig): DecisionVendorConfig => ({
  baseUrl: '',
  proxyUrl: '',
  defaultBaseUrl: config.defaultBaseUrl,
  keys: [],
});
