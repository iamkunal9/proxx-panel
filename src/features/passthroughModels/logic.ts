/**
 * Draft editing and validation for the decision/embedding models page. Validation mirrors the
 * backend (internal/api/handlers/management/passthrough_keys_proxx.go) so most errors show before
 * a save; the backend still has the final word.
 */

import { maskKey } from '@/services/api/proxxPassthrough';
import type { DecisionVendorConfig, EmbeddingProviderConfig, PassthroughKey } from '@/types/proxx';

export interface ValidationIssue {
  /** i18n key under proxx.passthrough.errors. */
  key: string;
  params?: Record<string, string | number>;
}

const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.host);
  } catch {
    return false;
  }
};

const isUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return Boolean(url.protocol) && Boolean(url.host);
  } catch {
    return false;
  }
};

/**
 * Adds a raw key to a draft list. Returns null when the value is empty, looks masked, or is
 * already in the list (by raw value or by mask of a stored key).
 */
export function addKey(keys: PassthroughKey[], raw: string): PassthroughKey[] | null {
  const key = raw.trim();
  if (!key || key.includes('...')) return null;
  const masked = maskKey(key);
  if (keys.some((entry) => entry.key === key || (entry.id && entry.masked === masked))) return null;
  return [...keys, { key, masked }];
}

export const removeKey = (keys: PassthroughKey[], index: number): PassthroughKey[] =>
  keys.filter((_, i) => i !== index);

export function validateDecisionVendor(vendor: DecisionVendorConfig): ValidationIssue | null {
  const baseUrl = vendor.baseUrl.trim();
  if (baseUrl && !isHttpUrl(baseUrl)) return { key: 'base_url_invalid' };
  const proxyUrl = vendor.proxyUrl.trim();
  if (proxyUrl && !isUrl(proxyUrl)) return { key: 'proxy_url_invalid' };
  return null;
}

export const resolvedAlias = (model: { name: string; alias: string }): string =>
  model.alias.trim() || model.name.trim();

export function validateEmbeddings(providers: EmbeddingProviderConfig[]): ValidationIssue | null {
  const names = new Set<string>();
  for (const [index, provider] of providers.entries()) {
    const position = index + 1;
    const name = provider.name.trim();
    if (!name) return { key: 'provider_name_required', params: { index: position } };
    if (names.has(name.toLowerCase())) return { key: 'provider_name_duplicate', params: { name } };
    names.add(name.toLowerCase());
    const baseUrl = provider.baseUrl.trim();
    if (!baseUrl) return { key: 'base_url_required', params: { name } };
    if (!isHttpUrl(baseUrl)) return { key: 'base_url_invalid' };
    const proxyUrl = provider.proxyUrl.trim();
    if (proxyUrl && !isUrl(proxyUrl)) return { key: 'proxy_url_invalid' };
    const aliases = new Set<string>();
    for (const model of provider.models) {
      if (!model.name.trim()) return { key: 'model_name_required', params: { name } };
      const alias = resolvedAlias(model);
      if (aliases.has(alias)) return { key: 'alias_duplicate', params: { alias, name } };
      aliases.add(alias);
    }
  }
  return null;
}

export const emptyProvider = (): EmbeddingProviderConfig => ({
  name: '',
  baseUrl: '',
  proxyUrl: '',
  keys: [],
  models: [{ name: '', alias: '' }],
});

/** Client aliases with the providers that serve each, in config order (failover order). */
export function aliasRoutes(providers: EmbeddingProviderConfig[]): Array<{
  alias: string;
  providers: string[];
}> {
  const routes = new Map<string, string[]>();
  for (const provider of providers) {
    for (const model of provider.models) {
      const alias = resolvedAlias(model);
      if (!alias) continue;
      const list = routes.get(alias) ?? [];
      if (provider.name.trim() && !list.includes(provider.name.trim()))
        list.push(provider.name.trim());
      routes.set(alias, list);
    }
  }
  return [...routes.entries()].map(([alias, list]) => ({ alias, providers: list }));
}
