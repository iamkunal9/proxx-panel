import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import i18n from '@/i18n';
import { apiClient } from '@/services/api/client';
import {
  DECISIONS_PATH,
  EMBEDDINGS_PATH,
  maskKey,
  normalizeDecisions,
  normalizeEmbeddings,
  proxxPassthroughApi,
  serializeDecisions,
  serializeEmbeddings,
} from '@/services/api/proxxPassthrough';
import { isProxxUnavailable } from '@/services/api/proxxShared';
import { KeyList } from '@/features/passthroughModels/components/KeyList';
import {
  addKey,
  aliasRoutes,
  emptyProvider,
  removeKey,
  validateDecisionVendor,
  validateEmbeddings,
} from '@/features/passthroughModels/logic';
import type { EmbeddingProviderConfig } from '@/types/proxx';

const LOCALES = ['en', 'zh-CN', 'zh-TW', 'ru', 'vi', 'ko', 'tr'];

let originalLanguage = 'en';
beforeAll(async () => {
  originalLanguage = i18n.language;
  await i18n.changeLanguage('en');
});
afterAll(async () => {
  await i18n.changeLanguage(originalLanguage);
});

const RAW_EMBEDDINGS = {
  providers: [
    {
      name: 'deepinfra',
      'base-url': 'https://api.deepinfra.com/v1/openai',
      'proxy-url': '',
      'api-keys': [
        { id: 'aaa111', masked: 'di-k...1111' },
        { id: 'aaa111', masked: 'dup' },
        { masked: 'no id' },
      ],
      models: [{ name: 'Qwen/Qwen3-Embedding-8B', alias: 'qwen3-embed-8b' }, { alias: 'no name' }],
    },
    'junk',
  ],
};

describe('proxx passthrough keys API', () => {
  test('normalizes decisions with defaults and masked keys only', () => {
    const decisions = normalizeDecisions({
      typesafe: { 'api-keys': [{ id: 'k1', masked: 'ts-k...zzzz' }] },
      openai: { 'base-url': 'https://example.test/v1', 'default-base-url': 'https://x' },
    });
    expect(decisions.typesafe.defaultBaseUrl).toBe('https://api.typesafe.ai');
    expect(decisions.typesafe.keys).toEqual([{ id: 'k1', masked: 'ts-k...zzzz' }]);
    expect(decisions.openai.baseUrl).toBe('https://example.test/v1');
    expect(decisions.openai.keys).toEqual([]);
    expect(normalizeDecisions(null).openai.defaultBaseUrl).toBe('https://api.openai.com/v1');
  });

  test('normalizes embeddings and drops malformed entries', () => {
    const providers = normalizeEmbeddings(RAW_EMBEDDINGS);
    expect(providers).toHaveLength(1);
    expect(providers[0].keys).toEqual([{ id: 'aaa111', masked: 'di-k...1111' }]);
    expect(providers[0].models).toEqual([
      { name: 'Qwen/Qwen3-Embedding-8B', alias: 'qwen3-embed-8b' },
    ]);
  });

  test('serializes stored keys by id and new keys by value, never the mask', () => {
    const providers = normalizeEmbeddings(RAW_EMBEDDINGS);
    const withNew = addKey(providers[0].keys, '  new-key-1234-5678  ');
    expect(withNew).not.toBeNull();
    providers[0].keys = withNew!;
    providers[0].models.push({ name: 'BAAI/bge-m3', alias: 'BAAI/bge-m3' });
    const body = serializeEmbeddings(providers);
    expect(body.providers[0]['api-keys']).toEqual([{ id: 'aaa111' }, { key: 'new-key-1234-5678' }]);
    expect(body.providers[0].models).toEqual([
      { name: 'Qwen/Qwen3-Embedding-8B', alias: 'qwen3-embed-8b' },
      { name: 'BAAI/bge-m3' },
    ]);
    expect(JSON.stringify(body)).not.toContain('...');

    const decisions = normalizeDecisions({
      openai: { 'api-keys': [{ id: 'o1', masked: 'sk-o...9999' }] },
    });
    decisions.openai.keys = removeKey(decisions.openai.keys, 0);
    expect(serializeDecisions(decisions).openai['api-keys']).toEqual([]);
  });

  test('addKey rejects empty, masked and duplicate keys', () => {
    const stored = [{ id: 'x', masked: maskKey('stored-key-abcd-efgh') }];
    expect(addKey(stored, '   ')).toBeNull();
    expect(addKey(stored, 'sk-a...wxyz')).toBeNull();
    expect(addKey(stored, 'stored-key-abcd-efgh')).toBeNull();
    const next = addKey(stored, 'fresh-key-0000-1111');
    expect(next?.[1]).toEqual({ key: 'fresh-key-0000-1111', masked: 'fres...1111' });
    expect(addKey(next!, 'fresh-key-0000-1111')).toBeNull();
    expect(maskKey('short')).toBe('*****');
  });

  test('saves through apiClient.put and returns the masked view', async () => {
    const put = spyOn(apiClient, 'put').mockResolvedValue(RAW_EMBEDDINGS as never);
    try {
      const saved = await proxxPassthroughApi.saveEmbeddings(
        normalizeEmbeddings(RAW_EMBEDDINGS),
        () => {}
      );
      expect(put.mock.calls[0][0]).toBe(EMBEDDINGS_PATH);
      expect(saved[0].keys[0].masked).toBe('di-k...1111');
    } finally {
      put.mockRestore();
    }
    const get = spyOn(apiClient, 'get').mockRejectedValue({ status: 404 } as never);
    try {
      let caught: unknown;
      await proxxPassthroughApi.getDecisions().catch((error) => {
        caught = error;
      });
      expect(get.mock.calls[0][0]).toBe(DECISIONS_PATH);
      expect(isProxxUnavailable(caught)).toBe(true);
    } finally {
      get.mockRestore();
    }
  });

  test('a changed connection blocks the save before the request', async () => {
    const put = spyOn(apiClient, 'put').mockResolvedValue({} as never);
    try {
      const guard = () => {
        throw new DOMException('changed', 'AbortError');
      };
      await expect(
        proxxPassthroughApi.saveDecisions(normalizeDecisions({}), guard)
      ).rejects.toThrow('changed');
      expect(put).not.toHaveBeenCalled();
    } finally {
      put.mockRestore();
    }
  });
});

describe('passthrough page logic', () => {
  const provider = (patch: Partial<EmbeddingProviderConfig>): EmbeddingProviderConfig => ({
    ...emptyProvider(),
    name: 'p',
    baseUrl: 'https://p.test/v1',
    models: [{ name: 'm', alias: '' }],
    ...patch,
  });

  test('validates embeddings like the backend', () => {
    expect(validateEmbeddings([provider({})])).toBeNull();
    expect(validateEmbeddings([provider({ name: ' ' })])?.key).toBe('provider_name_required');
    expect(validateEmbeddings([provider({}), provider({ name: 'P' })])?.key).toBe(
      'provider_name_duplicate'
    );
    expect(validateEmbeddings([provider({ baseUrl: '' })])?.key).toBe('base_url_required');
    expect(validateEmbeddings([provider({ baseUrl: 'ftp://x' })])?.key).toBe('base_url_invalid');
    expect(validateEmbeddings([provider({ proxyUrl: 'nope' })])?.key).toBe('proxy_url_invalid');
    expect(validateEmbeddings([provider({ models: [{ name: '', alias: 'a' }] })])?.key).toBe(
      'model_name_required'
    );
    // An empty alias resolves to the name, so this is a duplicate.
    expect(
      validateEmbeddings([
        provider({
          models: [
            { name: 'a', alias: '' },
            { name: 'b', alias: 'a' },
          ],
        }),
      ])?.key
    ).toBe('alias_duplicate');
  });

  test('validates decision vendors', () => {
    const vendor = { baseUrl: '', proxyUrl: '', defaultBaseUrl: '', keys: [] };
    expect(validateDecisionVendor(vendor)).toBeNull();
    expect(validateDecisionVendor({ ...vendor, baseUrl: 'api.openai.com' })?.key).toBe(
      'base_url_invalid'
    );
  });

  test('lists alias routes in failover order', () => {
    expect(
      aliasRoutes([
        provider({ name: 'first', models: [{ name: 'Qwen/Q', alias: 'qwen' }] }),
        provider({
          name: 'second',
          models: [
            { name: 'q8b', alias: 'qwen' },
            { name: 'bge', alias: '' },
          ],
        }),
      ])
    ).toEqual([
      { alias: 'qwen', providers: ['first', 'second'] },
      { alias: 'bge', providers: ['second'] },
    ]);
  });

  test('KeyList renders masked keys and marks new ones', () => {
    const html = renderToStaticMarkup(
      createElement(KeyList, {
        label: 'OpenAI API keys',
        keys: [
          { id: 'a', masked: 'sk-a...wxyz' },
          { key: 'new-key-1234-5678', masked: 'new-...5678' },
        ],
        onChange: () => {},
      })
    );
    expect(html).toContain('sk-a...wxyz');
    expect(html).toContain('new-...5678');
    expect(html).not.toContain('new-key-1234-5678');
    expect(html).toContain('Remove key sk-a...wxyz');
    expect(html).toContain('>new<');
  });

  test('section lives on the AI providers page, old route redirects, every locale wired up', () => {
    const routes = readFileSync('src/router/MainRoutes.tsx', 'utf8');
    expect(routes).toContain(
      '{ path: \'/decision-embedding-models\', element: <Navigate to="/ai-providers" replace /> }'
    );
    const providers = readFileSync('src/features/providers/ProvidersWorkbenchPage.tsx', 'utf8');
    expect(providers).toContain('<PassthroughModelsPage embedded />');
    const layout = readFileSync('src/components/layout/MainLayout.tsx', 'utf8');
    expect(layout).not.toContain('/decision-embedding-models');
    const en = JSON.parse(readFileSync('src/i18n/locales/en.json', 'utf8')).proxx.passthrough;
    for (const locale of LOCALES) {
      const messages = JSON.parse(readFileSync(`src/i18n/locales/${locale}.json`, 'utf8')).proxx;
      expect(messages.nav.passthrough_models).toBeUndefined();
      expect(Object.keys(messages.passthrough).sort()).toEqual(Object.keys(en).sort());
      expect(Object.keys(messages.passthrough.errors).sort()).toEqual(
        Object.keys(en.errors).sort()
      );
    }
  });
});
