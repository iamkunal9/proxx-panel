import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import i18n from '@/i18n';
import { apiClient } from '@/services/api/client';
import {
  DECISIONS_PATH,
  EMBEDDINGS_PATH,
  normalizeDecisions,
  normalizeEmbeddings,
} from '@/services/api/proxxPassthrough';
import { PROVIDER_BRAND_ORDER, PROVIDER_DESCRIPTORS } from '@/features/providers/descriptors';
import { PROVIDER_LOGOS } from '@/features/providers/brandLogos';
import { buildProviderGroups } from '@/features/providers/useProviderWorkbench';
import {
  readProvidersWorkbenchUiState,
  writeProvidersWorkbenchUiState,
} from '@/features/providers/uiState';
import {
  buildProxxGroups,
  getProxxSingletonResource,
  initialProxxDraft,
  proxxDraftSignature,
  proxxFormInput,
  validateProxxDraft,
  withPendingKey,
  type ProxxProvidersData,
} from '@/features/providers/proxx/adapters';
import {
  PROXX_PROVIDER_BRANDS,
  isProxxBrand,
  providerBrandNameKey,
  type ProxxProviderDraft,
} from '@/features/providers/proxx/brands';
import { removeProxxResource, saveProxxDraft } from '@/features/providers/proxx/useProxxWorkbench';
import { ProxxProviderForm } from '@/features/providers/proxx/ProxxProviderForm';
import { ProxxResourceTable } from '@/features/providers/proxx/ProxxResourceTable';
import type { Config } from '@/types';

const LOCALES = ['en', 'zh-CN', 'zh-TW', 'ru', 'vi', 'ko', 'tr'];

let originalLanguage = 'en';
beforeAll(async () => {
  originalLanguage = i18n.language;
  await i18n.changeLanguage('en');
});
afterAll(async () => {
  await i18n.changeLanguage(originalLanguage);
});

const data = (): ProxxProvidersData => ({
  decisions: normalizeDecisions({
    typesafe: { 'api-keys': [{ id: 'ts1', masked: 'ts-f...7890' }] },
    openai: {},
  }),
  embeddings: normalizeEmbeddings({
    providers: [
      {
        name: 'deepinfra',
        'base-url': 'https://api.deepinfra.com/v1/openai',
        'api-keys': [
          { id: 'di1', masked: 'di-a...1111' },
          { id: 'di2', masked: 'di-b...2222' },
        ],
        models: [
          { name: 'Qwen/Qwen3-Embedding-8B', alias: 'qwen3-embed-8b' },
          { name: 'BAAI/bge-m3' },
        ],
      },
      { name: 'vercel', 'base-url': 'https://ai-gateway.vercel.sh/v1', 'api-keys': [] },
    ],
  }),
});

describe('proxx provider brands: workbench mapping', () => {
  test('brands are registered like upstream brands, after them', () => {
    expect(PROVIDER_BRAND_ORDER.slice(-3)).toEqual([...PROXX_PROVIDER_BRANDS]);
    for (const brand of PROXX_PROVIDER_BRANDS) {
      expect(PROVIDER_DESCRIPTORS[brand].id).toBe(brand);
      expect(PROVIDER_LOGOS[brand].src).toBeTruthy();
      expect(isProxxBrand(brand)).toBe(true);
    }
    expect(isProxxBrand('openaiCompatibility')).toBe(false);
    expect(PROVIDER_DESCRIPTORS.proxxEmbeddings.baseUrlRequired).toBe(true);
    expect(PROVIDER_DESCRIPTORS.proxxTypesafe.baseUrlRequired).toBe(false);
    // The config-based groups ignore them; they come from the proxx routes only.
    const groups = buildProviderGroups({} as Config);
    expect(groups.some((group) => isProxxBrand(group.id))).toBe(false);
  });

  test('maps decisions to one resource per configured vendor and embeddings per provider', () => {
    const groups = buildProxxGroups(data());
    expect(groups.map((group) => group.id)).toEqual([...PROXX_PROVIDER_BRANDS]);
    const [typesafe, openai, embeddings] = groups;

    expect(typesafe.resources).toHaveLength(1);
    const ts = typesafe.resources[0];
    expect(ts.name).toBe('TypeSafe Jev');
    expect(ts.apiKeyPreview).toBe('ts-f...7890');
    expect(ts.apiKeyEntryCount).toBe(1);
    expect(ts.baseUrl).toBeNull();
    expect(ts.disabled).toBe(false);
    expect(ts.selector).toEqual({ brand: 'proxxTypesafe', vendor: 'typesafe' });

    // Nothing configured: no row, "New" creates it.
    expect(openai.resources).toEqual([]);

    expect(embeddings.resources.map((r) => r.name)).toEqual(['deepinfra', 'vercel']);
    const di = embeddings.resources[0];
    expect(di.baseUrl).toBe('https://api.deepinfra.com/v1/openai');
    expect(di.apiKeyEntryCount).toBe(2);
    expect(di.modelCount).toBe(2);
    expect(di.models.sort()).toEqual(['BAAI/bge-m3', 'Qwen/Qwen3-Embedding-8B', 'qwen3-embed-8b']);
    expect(di.selector).toEqual({ brand: 'proxxEmbeddings', name: 'deepinfra', index: 0 });
    // A provider without keys cannot serve: shown like a disabled entry.
    expect(embeddings.resources[1].disabled).toBe(true);
  });

  test('a vendor with only a base URL still shows, so it can be cleared', () => {
    const value = data();
    value.decisions.openai.baseUrl = 'https://proxy.example/v1';
    expect(buildProxxGroups(value)[1].resources[0].baseUrl).toBe('https://proxy.example/v1');
  });

  test('"New" on a configured decision vendor opens the existing one', () => {
    const groups = buildProxxGroups(data());
    expect(getProxxSingletonResource(groups[0])?.id).toBe(groups[0].resources[0].id);
    expect(getProxxSingletonResource(groups[1])).toBeNull();
    expect(getProxxSingletonResource(groups[2])).toBeNull();
    expect(getProxxSingletonResource(null)).toBeNull();
  });

  test('the selected brand survives a reload (uiState accepts proxx brands)', () => {
    const store = new Map<string, string>();
    const original = globalThis.window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
      },
    };
    try {
      writeProvidersWorkbenchUiState({ activeBrand: 'proxxEmbeddings', filtersByBrand: {} });
      expect(readProvidersWorkbenchUiState().activeBrand).toBe('proxxEmbeddings');
    } finally {
      (globalThis as { window?: unknown }).window = original;
    }
  });
});

describe('proxx provider brands: drafts and saving', () => {
  test('drafts start from the resource and drop blank model rows on submit', () => {
    const resource = buildProxxGroups(data())[2].resources[0];
    const draft = initialProxxDraft('proxxEmbeddings', resource);
    expect(draft.kind).toBe('embedding');
    const signature = proxxDraftSignature(draft);
    if (draft.kind !== 'embedding') throw new Error('unexpected');
    const withBlank: ProxxProviderDraft = {
      ...draft,
      config: { ...draft.config, models: [...draft.config.models, { name: ' ', alias: '' }] },
    };
    // A blank row is not a change.
    expect(proxxDraftSignature(withBlank)).toBe(signature);
    const input = proxxFormInput(withBlank);
    expect(input.name).toBe('deepinfra');
    expect(input.proxx?.config.keys).toEqual([
      { id: 'di1', masked: 'di-a...1111' },
      { id: 'di2', masked: 'di-b...2222' },
    ]);
    expect(input.proxx?.kind === 'embedding' && input.proxx.config.models).toHaveLength(2);

    const fresh = initialProxxDraft('proxxOpenaiDecisions', null);
    expect(fresh).toEqual({
      kind: 'decision',
      vendor: 'openai',
      config: {
        baseUrl: '',
        proxyUrl: '',
        defaultBaseUrl: 'https://api.openai.com/v1',
        keys: [],
      },
    });
  });

  test('a key left in the input is added on save; masked or duplicate text is refused', () => {
    const draft = initialProxxDraft('proxxTypesafe', buildProxxGroups(data())[0].resources[0]);
    expect(withPendingKey(draft, '  ')).toBe(draft);
    const next = withPendingKey(draft, 'ts-new-key-1234-5678');
    expect(next?.config.keys).toEqual([
      { id: 'ts1', masked: 'ts-f...7890' },
      { key: 'ts-new-key-1234-5678', masked: 'ts-n...5678' },
    ]);
    expect(proxxDraftSignature(next!)).not.toBe(proxxDraftSignature(draft));
    expect(withPendingKey(draft, 'ts-f...7890')).toBeNull();
  });

  test('validates like the backend', () => {
    const embedding = initialProxxDraft('proxxEmbeddings', null);
    expect(validateProxxDraft(embedding)?.key).toBe('provider_name_required');
    if (embedding.kind !== 'embedding') throw new Error('unexpected');
    embedding.config.name = 'p';
    expect(validateProxxDraft(embedding)?.key).toBe('base_url_required');
    embedding.config.baseUrl = 'https://p.test/v1';
    expect(validateProxxDraft(embedding)).toBeNull();
    const decision = initialProxxDraft('proxxTypesafe', null);
    decision.config.baseUrl = 'api.typesafe.ai';
    expect(validateProxxDraft(decision)?.key).toBe('base_url_invalid');
  });

  test('a decision save writes only that vendor, keeping stored keys by id', async () => {
    const put = spyOn(apiClient, 'put').mockResolvedValue({
      typesafe: {
        'api-keys': [
          { id: 'ts1', masked: 'ts-f...7890' },
          { id: 'ts2', masked: 'ts-n...5678' },
        ],
      },
      openai: {},
    } as never);
    try {
      const value = data();
      const draft = withPendingKey(
        initialProxxDraft('proxxTypesafe', buildProxxGroups(value)[0].resources[0]),
        'ts-new-key-1234-5678'
      )!;
      const next = await saveProxxDraft(
        value,
        { brand: 'proxxTypesafe', vendor: 'typesafe' },
        draft,
        () => {},
        (issue) => issue.key
      );
      expect(put.mock.calls[0][0]).toBe(DECISIONS_PATH);
      expect(put.mock.calls[0][1]).toEqual({
        typesafe: {
          'base-url': '',
          'proxy-url': '',
          'api-keys': [{ id: 'ts1' }, { key: 'ts-new-key-1234-5678' }],
        },
      });
      expect(next.decisions.typesafe.keys.map((key) => key.masked)).toEqual([
        'ts-f...7890',
        'ts-n...5678',
      ]);
      expect(next.embeddings).toBe(value.embeddings);
    } finally {
      put.mockRestore();
    }
  });

  test('an embeddings save replaces the list; other providers keep their key ids', async () => {
    const put = spyOn(apiClient, 'put').mockImplementation(
      async (_path: string, body: unknown) =>
        ({
          providers: (body as { providers: Array<Record<string, unknown>> }).providers.map(
            (provider) => ({ ...provider, 'api-keys': [] })
          ),
        }) as never
    );
    try {
      const value = data();
      const resource = buildProxxGroups(value)[2].resources[1];
      const draft = initialProxxDraft('proxxEmbeddings', resource);
      if (draft.kind !== 'embedding') throw new Error('unexpected');
      draft.config.models = [{ name: 'text-embedding-3-small', alias: '' }];
      await saveProxxDraft(
        value,
        resource.selector as { brand: 'proxxEmbeddings'; name: string; index: number },
        draft,
        () => {},
        (issue) => issue.key
      );
      const body = put.mock.calls[0][1] as { providers: Array<Record<string, unknown>> };
      expect(put.mock.calls[0][0]).toBe(EMBEDDINGS_PATH);
      expect(body.providers.map((p) => p.name)).toEqual(['deepinfra', 'vercel']);
      expect(body.providers[0]['api-keys']).toEqual([{ id: 'di1' }, { id: 'di2' }]);
      expect(body.providers[1].models).toEqual([{ name: 'text-embedding-3-small' }]);
      expect(JSON.stringify(body)).not.toContain('...');

      // A new provider with a taken name is refused before any request.
      put.mockClear();
      const duplicate = initialProxxDraft('proxxEmbeddings', null);
      if (duplicate.kind !== 'embedding') throw new Error('unexpected');
      duplicate.config.name = 'DeepInfra';
      duplicate.config.baseUrl = 'https://x.test/v1';
      await expect(
        saveProxxDraft(
          value,
          null,
          duplicate,
          () => {},
          (issue) => issue.key
        )
      ).rejects.toThrow('provider_name_duplicate');
      expect(put).not.toHaveBeenCalled();
    } finally {
      put.mockRestore();
    }
  });

  test('delete removes an embeddings provider or clears a decision vendor', async () => {
    const put = spyOn(apiClient, 'put').mockResolvedValue({} as never);
    try {
      const value = data();
      await removeProxxResource(
        value,
        { brand: 'proxxEmbeddings', name: 'deepinfra', index: 0 },
        () => {}
      );
      expect(
        (put.mock.calls[0][1] as { providers: Array<{ name: string }> }).providers.map(
          (p) => p.name
        )
      ).toEqual(['vercel']);
      await removeProxxResource(value, { brand: 'proxxTypesafe', vendor: 'typesafe' }, () => {});
      expect(put.mock.calls[1][1]).toEqual({
        typesafe: { 'base-url': '', 'proxy-url': '', 'api-keys': [] },
      });
    } finally {
      put.mockRestore();
    }
  });
});

describe('proxx provider brands: UI', () => {
  test('the table shows names, masked keys, defaults and counts, without a toggle', () => {
    const groups = buildProxxGroups(data());
    const props = { onView: () => {}, onEdit: () => {}, onDelete: () => {} };
    const decisions = renderToStaticMarkup(
      createElement(ProxxResourceTable, { resources: groups[0].resources, ...props })
    );
    expect(decisions).toContain('TypeSafe Jev');
    expect(decisions).toContain('ts-f...7890');
    expect(decisions).toContain('https://api.typesafe.ai (default)');
    expect(decisions).not.toContain('role="switch"');

    const embeddings = renderToStaticMarkup(
      createElement(ProxxResourceTable, { resources: groups[2].resources, ...props })
    );
    expect(embeddings).toContain('deepinfra');
    expect(embeddings).toContain('di-a...1111 · +1');
    expect(embeddings).toContain('Keys / Models');
    expect(embeddings).toContain('No keys');
  });

  test('the sheet form shows stored keys masked and the embeddings model rows', () => {
    const resource = buildProxxGroups(data())[2].resources[0];
    const html = renderToStaticMarkup(
      createElement(ProxxProviderForm, {
        brand: 'proxxEmbeddings',
        resource,
        mode: 'edit',
        mutating: false,
        formId: 'f',
        onSubmit: async () => {},
      })
    );
    expect(html).toContain('POST /v1/embeddings');
    expect(html).toContain('value="deepinfra"');
    expect(html).toContain('di-a...1111');
    expect(html).toContain('value="Qwen/Qwen3-Embedding-8B"');
    expect(html).toContain('value="qwen3-embed-8b"');
    expect(html).toContain('Remove key di-a...1111');

    const decision = renderToStaticMarkup(
      createElement(ProxxProviderForm, {
        brand: 'proxxTypesafe',
        resource: null,
        mode: 'create',
        mutating: false,
        formId: 'f',
        onSubmit: async () => {},
      })
    );
    expect(decision).toContain('POST /v1/systemone');
    expect(decision).toContain('placeholder="https://api.typesafe.ai"');
    expect(decision).not.toContain('Upstream model');
  });

  test('brand names come from the proxx block in every locale', () => {
    expect(providerBrandNameKey('proxxEmbeddings')).toBe(
      'proxx.passthrough.brands.proxxEmbeddings'
    );
    expect(providerBrandNameKey('codex')).toBe('providersPage.providerNames.codex');
    expect(i18n.t(providerBrandNameKey('proxxTypesafe'))).toBe('TypeSafe (Jev)');
    for (const locale of LOCALES) {
      const messages = JSON.parse(readFileSync(`src/i18n/locales/${locale}.json`, 'utf8'));
      for (const brand of PROXX_PROVIDER_BRANDS) {
        expect(messages.proxx.passthrough.brands[brand]).toBeTruthy();
        expect(messages.providersPage.providerNames[brand]).toBeUndefined();
      }
    }
  });

  test('upstream files reach the brands only through marked hooks', () => {
    const hooks: Array<[string, string]> = [
      ['src/features/providers/types.ts', '| ProxxProviderBrand; // proxx'],
      ['src/features/providers/descriptors.ts', '...PROXX_PROVIDER_DESCRIPTORS, // proxx'],
      ['src/features/providers/brandLogos.ts', '...PROXX_PROVIDER_LOGOS, // proxx'],
      ['src/features/providers/sheets/ProviderSheet.tsx', '<ProxxProviderForm'],
      ['src/features/providers/components/ProviderResourcePanel.tsx', '<ProxxResourceTable'],
      ['src/features/providers/components/ProviderCategoryList.tsx', 'providerBrandNameKey'],
    ];
    for (const [file, marker] of hooks) {
      expect(readFileSync(file, 'utf8')).toContain(marker);
    }
  });
});
