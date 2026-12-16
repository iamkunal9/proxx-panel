/**
 * proxx decision-model and embeddings upstream settings (backend ADRs 0008 and 0011).
 *
 * `GET /proxx/decisions` → `{typesafe, openai}`, each
 *   `{base-url, proxy-url, default-base-url, api-keys: [{id, masked}]}`.
 * `PUT /proxx/decisions` `{typesafe?, openai?}`, each `{base-url, proxy-url, api-keys: [{id} | {key}]}`;
 *   an omitted vendor is left unchanged.
 * `GET /proxx/embeddings` → `{providers: [{name, base-url, proxy-url, api-keys: [{id, masked}],
 *   models: [{name, alias}]}]}`.
 * `PUT /proxx/embeddings` `{providers: [...]}` with `api-keys: [{id} | {key}]` (replaces the list).
 *
 * Keys are never returned raw. A write lists the keys to keep by id and new keys by value; stored
 * keys that are not listed are removed. Both PUTs answer with the new masked view. Needs backend
 * `api_level` 4; older backends answer 404.
 */

import { apiClient } from './client';
import { guardConfigConnection } from './configValue';
import { readList, readText } from './proxxShared';
import type {
  DecisionsConfig,
  DecisionVendorConfig,
  DecisionVendorId,
  EmbeddingModelConfig,
  EmbeddingProviderConfig,
  PassthroughKey,
} from '@/types/proxx';
import { isRecord } from '@/utils/helpers';

export const DECISIONS_PATH = '/proxx/decisions';
export const EMBEDDINGS_PATH = '/proxx/embeddings';

export const DECISION_VENDORS: readonly DecisionVendorId[] = ['typesafe', 'openai'];

export const DEFAULT_BASE_URLS: Record<DecisionVendorId, string> = {
  typesafe: 'https://api.typesafe.ai',
  openai: 'https://api.openai.com/v1',
};

/** Masks a key the way the backend does: first 4 and last 4 characters. */
export const maskKey = (key: string): string =>
  key.length <= 12 ? '*'.repeat(key.length) : `${key.slice(0, 4)}...${key.slice(-4)}`;

function normalizeKeys(value: unknown): PassthroughKey[] {
  const out: PassthroughKey[] = [];
  const seen = new Set<string>();
  for (const entry of readList(value)) {
    if (!isRecord(entry)) continue;
    const id = readText(entry.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, masked: readText(entry.masked) || '****' });
  }
  return out;
}

function normalizeVendor(value: unknown, vendor: DecisionVendorId): DecisionVendorConfig {
  const data = isRecord(value) ? value : {};
  return {
    baseUrl: readText(data['base-url']),
    proxyUrl: readText(data['proxy-url']),
    defaultBaseUrl: readText(data['default-base-url']) || DEFAULT_BASE_URLS[vendor],
    keys: normalizeKeys(data['api-keys']),
  };
}

export function normalizeDecisions(raw: unknown): DecisionsConfig {
  const data = isRecord(raw) ? raw : {};
  return {
    typesafe: normalizeVendor(data.typesafe, 'typesafe'),
    openai: normalizeVendor(data.openai, 'openai'),
  };
}

function normalizeModel(raw: unknown): EmbeddingModelConfig | null {
  if (!isRecord(raw)) return null;
  const name = readText(raw.name);
  return name ? { name, alias: readText(raw.alias) } : null;
}

export function normalizeEmbeddings(raw: unknown): EmbeddingProviderConfig[] {
  const data = isRecord(raw) ? raw : {};
  const out: EmbeddingProviderConfig[] = [];
  for (const entry of readList(data.providers)) {
    if (!isRecord(entry)) continue;
    out.push({
      name: readText(entry.name),
      baseUrl: readText(entry['base-url']),
      proxyUrl: readText(entry['proxy-url']),
      keys: normalizeKeys(entry['api-keys']),
      models: readList(entry.models)
        .map(normalizeModel)
        .filter((model): model is EmbeddingModelConfig => model !== null),
    });
  }
  return out;
}

/** `{id}` keeps a stored key, `{key}` adds a new one. Raw values are only ever sent for new keys. */
export function serializeKeys(keys: PassthroughKey[]): Array<{ id: string } | { key: string }> {
  const out: Array<{ id: string } | { key: string }> = [];
  for (const entry of keys) {
    if (entry.id) out.push({ id: entry.id });
    else if (entry.key?.trim()) out.push({ key: entry.key.trim() });
  }
  return out;
}

export const serializeDecisionVendor = (value: DecisionVendorConfig) => ({
  'base-url': value.baseUrl.trim(),
  'proxy-url': value.proxyUrl.trim(),
  'api-keys': serializeKeys(value.keys),
});

export function serializeDecisions(config: DecisionsConfig) {
  return {
    typesafe: serializeDecisionVendor(config.typesafe),
    openai: serializeDecisionVendor(config.openai),
  };
}

export function serializeEmbeddings(providers: EmbeddingProviderConfig[]) {
  return {
    providers: providers.map((provider) => ({
      name: provider.name.trim(),
      'base-url': provider.baseUrl.trim(),
      'proxy-url': provider.proxyUrl.trim(),
      'api-keys': serializeKeys(provider.keys),
      models: provider.models.map((model) => {
        const name = model.name.trim();
        const alias = model.alias.trim();
        return alias && alias !== name ? { name, alias } : { name };
      }),
    })),
  };
}

export const proxxPassthroughApi = {
  async getDecisions(): Promise<DecisionsConfig> {
    return normalizeDecisions(await apiClient.get(DECISIONS_PATH));
  },

  async saveDecisions(
    config: DecisionsConfig,
    assertSameConnection: () => void = guardConfigConnection()
  ): Promise<DecisionsConfig> {
    const payload = serializeDecisions(config);
    assertSameConnection();
    return normalizeDecisions(await apiClient.put(DECISIONS_PATH, payload));
  },

  /** Writes one vendor; the backend leaves an omitted vendor unchanged. */
  async saveDecisionVendor(
    vendor: DecisionVendorId,
    config: DecisionVendorConfig,
    assertSameConnection: () => void = guardConfigConnection()
  ): Promise<DecisionsConfig> {
    const payload = { [vendor]: serializeDecisionVendor(config) };
    assertSameConnection();
    return normalizeDecisions(await apiClient.put(DECISIONS_PATH, payload));
  },

  async getEmbeddings(): Promise<EmbeddingProviderConfig[]> {
    return normalizeEmbeddings(await apiClient.get(EMBEDDINGS_PATH));
  },

  async saveEmbeddings(
    providers: EmbeddingProviderConfig[],
    assertSameConnection: () => void = guardConfigConnection()
  ): Promise<EmbeddingProviderConfig[]> {
    const payload = serializeEmbeddings(providers);
    assertSameConnection();
    return normalizeEmbeddings(await apiClient.put(EMBEDDINGS_PATH, payload));
  },
};
