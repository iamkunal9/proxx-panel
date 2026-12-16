/**
 * proxx: adds the decision-model and embeddings brands to the AI providers workbench.
 *
 * Wraps the upstream `useProviderWorkbench()` result: the proxx groups are appended to the
 * snapshot, and every mutation for a proxx brand is routed to `/proxx/decisions` or
 * `/proxx/embeddings` (hot-applied by the backend). Other brands pass straight through. Against a
 * backend without these routes (404/501) the brands are simply not added.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/services/api/client';
import { guardConfigConnection } from '@/services/api/configValue';
import { proxxPassthroughApi } from '@/services/api/proxxPassthrough';
import { isProxxUnavailable } from '@/services/api/proxxShared';
import { validateEmbeddings, type ValidationIssue } from '@/features/passthroughModels/logic';
import { getErrorMessage } from '@/utils/helpers';
import type { ProviderBrand, ProviderEntryFormInput, ProviderResource } from '../types';
import type { UseProviderWorkbenchResult } from '../useProviderWorkbench';
import {
  buildProxxGroups,
  clearedDecisionVendor,
  removeEmbeddingProvider,
  upsertEmbeddingProvider,
  type ProxxProvidersData,
} from './adapters';
import { isProxxBrand, type ProxxProviderDraft, type ProxxResourceSelector } from './brands';

type LoadStatus = 'idle' | 'ready' | 'unavailable' | 'error';

/**
 * Saves one decision vendor or embeddings provider and returns the new data from the backend's
 * masked answer. An embeddings save replaces the whole list, so the full list is validated first.
 */
export async function saveProxxDraft(
  data: ProxxProvidersData,
  selector: ProxxResourceSelector | null,
  draft: ProxxProviderDraft,
  assertSameConnection: () => void,
  describeIssue: (issue: ValidationIssue) => string
): Promise<ProxxProvidersData> {
  if (draft.kind === 'decision') {
    const decisions = await proxxPassthroughApi.saveDecisionVendor(
      draft.vendor,
      draft.config,
      assertSameConnection
    );
    return { ...data, decisions };
  }
  const index = selector?.brand === 'proxxEmbeddings' ? selector.index : null;
  const next = upsertEmbeddingProvider(data.embeddings, draft.config, index);
  const issue = validateEmbeddings(next);
  if (issue) throw new Error(describeIssue(issue));
  const embeddings = await proxxPassthroughApi.saveEmbeddings(next, assertSameConnection);
  return { ...data, embeddings };
}

/** Deletes an embeddings provider, or clears a decision vendor's keys and overrides. */
export async function removeProxxResource(
  data: ProxxProvidersData,
  selector: ProxxResourceSelector,
  assertSameConnection: () => void
): Promise<ProxxProvidersData> {
  if (selector.brand === 'proxxEmbeddings') {
    const embeddings = await proxxPassthroughApi.saveEmbeddings(
      removeEmbeddingProvider(data.embeddings, selector.index),
      assertSameConnection
    );
    return { ...data, embeddings };
  }
  const decisions = await proxxPassthroughApi.saveDecisionVendor(
    selector.vendor,
    clearedDecisionVendor(data.decisions[selector.vendor]),
    assertSameConnection
  );
  return { ...data, decisions };
}

export function useProxxWorkbench(
  base: UseProviderWorkbenchResult,
  enabled = true
): UseProviderWorkbenchResult {
  const { t } = useTranslation();
  const [data, setData] = useState<ProxxProvidersData | null>(null);
  const [status, setStatus] = useState<LoadStatus>('idle');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [mutating, setMutating] = useState(false);
  const requestRef = useRef(0);
  const guardRef = useRef<() => void>(() => {});

  const active = enabled && base.connected;

  const load = useCallback(async () => {
    if (!active) return;
    const requestId = ++requestRef.current;
    const revision = apiClient.getConnectionRevision();
    const guard = guardConfigConnection();
    setFetching(true);
    const [decisions, embeddings] = await Promise.allSettled([
      proxxPassthroughApi.getDecisions(),
      proxxPassthroughApi.getEmbeddings(),
    ]);
    if (requestId !== requestRef.current || revision !== apiClient.getConnectionRevision()) return;
    setFetching(false);
    if (decisions.status === 'rejected' || embeddings.status === 'rejected') {
      const failure: unknown =
        decisions.status === 'rejected'
          ? decisions.reason
          : embeddings.status === 'rejected'
            ? embeddings.reason
            : null;
      if (isProxxUnavailable(failure)) {
        setStatus('unavailable');
        setData(null);
        setLoadError(null);
      } else {
        setStatus('error');
        setLoadError(getErrorMessage(failure, 'Failed to load decision/embedding providers'));
      }
      return;
    }
    guardRef.current = guard;
    setData({ decisions: decisions.value, embeddings: embeddings.value });
    setStatus('ready');
    setLoadError(null);
  }, [active]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(
    () => () => {
      requestRef.current += 1;
    },
    []
  );

  const baseRefetch = base.refetch;
  const refetch = useCallback(async () => {
    await Promise.all([baseRefetch(), load()]);
  }, [baseRefetch, load]);

  const save = useCallback(
    async (selector: ProxxResourceSelector | null, draft: ProxxProviderDraft | null) => {
      if (!data) throw new Error(t('proxx.unavailable.title'));
      if (!draft) throw new Error('Missing proxx provider draft');
      setMutating(true);
      try {
        const next = await saveProxxDraft(data, selector, draft, guardRef.current, (issue) =>
          t(`proxx.passthrough.errors.${issue.key}`, issue.params)
        );
        setData(next);
      } finally {
        setMutating(false);
      }
    },
    [data, t]
  );

  const remove = useCallback(
    async (selector: ProxxResourceSelector) => {
      if (!data) return;
      setMutating(true);
      try {
        setData(await removeProxxResource(data, selector, guardRef.current));
      } finally {
        setMutating(false);
      }
    },
    [data]
  );

  const {
    createProvider: baseCreate,
    updateProvider: baseUpdate,
    deleteProvider: baseDelete,
    toggleDisabled: baseToggle,
  } = base;

  const createProvider = useCallback(
    (brand: ProviderBrand, input: ProviderEntryFormInput) =>
      isProxxBrand(brand) ? save(null, input.proxx ?? null) : baseCreate(brand, input),
    [baseCreate, save]
  );

  const updateProvider = useCallback(
    (resource: ProviderResource, input: ProviderEntryFormInput) =>
      isProxxBrand(resource.brand)
        ? save(resource.selector as ProxxResourceSelector, input.proxx ?? null)
        : baseUpdate(resource, input),
    [baseUpdate, save]
  );

  const deleteProvider = useCallback(
    (resource: ProviderResource) =>
      isProxxBrand(resource.brand)
        ? remove(resource.selector as ProxxResourceSelector)
        : baseDelete(resource),
    [baseDelete, remove]
  );

  // Decision and embedding upstreams have no disabled state; the proxx table shows no toggle.
  const toggleDisabled = useCallback(
    async (resource: ProviderResource, disabled: boolean) => {
      if (isProxxBrand(resource.brand)) return;
      await baseToggle(resource, disabled);
    },
    [baseToggle]
  );

  // Hold the first render until the proxx routes answered, so brands do not pop into the rail.
  const settling = active && status === 'idle';

  const snapshot = useMemo(() => {
    if (!base.snapshot || settling) return null;
    if (!data || status === 'unavailable') return base.snapshot;
    return { ...base.snapshot, groups: [...base.snapshot.groups, ...buildProxxGroups(data)] };
  }, [base.snapshot, data, settling, status]);

  return {
    ...base,
    isPending: base.isPending || settling,
    isFetching: base.isFetching || fetching,
    errorMessage: base.errorMessage ?? loadError,
    snapshot,
    refetch,
    createProvider,
    updateProvider,
    deleteProvider,
    toggleDisabled,
    mutating: base.mutating || mutating,
  };
}
