import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { IconPlus, IconRefreshCw, IconTrash2 } from '@/components/ui/icons';
import {
  ProxxBadge,
  ProxxError,
  ProxxPage,
  ProxxPageHeader,
  ProxxPanel,
  ProxxUnavailable,
} from '@/components/proxx/ProxxPage';
import ui from '@/components/proxx/ProxxPage.module.scss';
import { IconVector } from '@/components/proxx/icons';
import { useHeaderRefresh } from '@/hooks/useHeaderRefresh';
import { apiClient } from '@/services/api/client';
import { guardConfigConnection } from '@/services/api/configValue';
import {
  DECISION_VENDORS,
  proxxPassthroughApi,
  serializeDecisions,
  serializeEmbeddings,
} from '@/services/api/proxxPassthrough';
import { isProxxUnavailable } from '@/services/api/proxxShared';
import { useAuthStore, useConfigStore, useNotificationStore } from '@/stores';
import type {
  DecisionsConfig,
  DecisionVendorId,
  EmbeddingModelConfig,
  EmbeddingProviderConfig,
} from '@/types/proxx';
import { getErrorMessage } from '@/utils/helpers';
import { KeyList } from './components/KeyList';
import {
  aliasRoutes,
  emptyProvider,
  validateDecisionVendor,
  validateEmbeddings,
  type ValidationIssue,
} from './logic';
import styles from './PassthroughModelsPage.module.scss';

type LoadState = 'loading' | 'ready' | 'unavailable' | 'error';

const VENDOR_ROUTES: Record<DecisionVendorId, string> = {
  typesafe: '/v1/systemone',
  openai: '/v1/decisions',
};

/**
 * Decision-model keys and embedding providers. Rendered as a section at the bottom of the AI
 * providers page (`embedded`), so every upstream key lives on one page; the old standalone route
 * redirects there.
 */
export function PassthroughModelsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { t } = useTranslation();
  const connected = useAuthStore((state) => state.connectionStatus === 'connected');
  const apiBase = useAuthStore((state) => state.apiBase);
  const clearConfigCache = useConfigStore((state) => state.clearCache);
  const showNotification = useNotificationStore((state) => state.showNotification);

  const [decisions, setDecisions] = useState<DecisionsConfig | null>(null);
  const [decisionsDraft, setDecisionsDraft] = useState<DecisionsConfig | null>(null);
  const [providers, setProviders] = useState<EmbeddingProviderConfig[]>([]);
  const [providersDraft, setProvidersDraft] = useState<EmbeddingProviderConfig[]>([]);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [error, setError] = useState('');
  const [savingDecisions, setSavingDecisions] = useState(false);
  const [savingEmbeddings, setSavingEmbeddings] = useState(false);
  const requestRef = useRef(0);
  const guardRef = useRef<() => void>(() => {});

  const load = useCallback(async () => {
    if (!connected) return;
    const requestId = ++requestRef.current;
    const guard = guardConfigConnection();
    const revision = apiClient.getConnectionRevision();
    const [decisionsResult, embeddingsResult] = await Promise.allSettled([
      proxxPassthroughApi.getDecisions(),
      proxxPassthroughApi.getEmbeddings(),
    ]);
    if (requestId !== requestRef.current || revision !== apiClient.getConnectionRevision()) return;
    const failure = [decisionsResult, embeddingsResult].find(
      (result): result is PromiseRejectedResult => result.status === 'rejected'
    );
    if (failure) {
      if (isProxxUnavailable(failure.reason)) {
        setLoadState('unavailable');
      } else {
        setLoadState('error');
        setError(getErrorMessage(failure.reason, 'Request failed'));
      }
      return;
    }
    if (decisionsResult.status !== 'fulfilled' || embeddingsResult.status !== 'fulfilled') return;
    guardRef.current = guard;
    setDecisions(decisionsResult.value);
    setDecisionsDraft(decisionsResult.value);
    setProviders(embeddingsResult.value);
    setProvidersDraft(embeddingsResult.value);
    setLoadState('ready');
    setError('');
  }, [connected]);

  useEffect(() => {
    void load();
  }, [load, apiBase]);

  useEffect(
    () => () => {
      requestRef.current += 1;
    },
    []
  );

  // Embedded, the AI providers page owns the header refresh button.
  useHeaderRefresh(load, connected && !embedded);

  const decisionsDirty = useMemo(
    () =>
      decisions !== null &&
      decisionsDraft !== null &&
      JSON.stringify(serializeDecisions(decisions)) !==
        JSON.stringify(serializeDecisions(decisionsDraft)),
    [decisions, decisionsDraft]
  );
  const embeddingsDirty = useMemo(
    () =>
      JSON.stringify(serializeEmbeddings(providers)) !==
      JSON.stringify(serializeEmbeddings(providersDraft)),
    [providers, providersDraft]
  );

  const issueText = (issue: ValidationIssue | null): string =>
    issue ? t(`proxx.passthrough.errors.${issue.key}`, issue.params) : '';

  const decisionsIssue = useMemo(() => {
    if (!decisionsDraft) return null;
    for (const vendor of DECISION_VENDORS) {
      const issue = validateDecisionVendor(decisionsDraft[vendor]);
      if (issue) return issue;
    }
    return null;
  }, [decisionsDraft]);
  const embeddingsIssue = useMemo(() => validateEmbeddings(providersDraft), [providersDraft]);
  const routes = useMemo(() => aliasRoutes(providers), [providers]);

  const saveDecisions = async () => {
    if (!decisionsDraft || decisionsIssue) return;
    setSavingDecisions(true);
    try {
      const saved = await proxxPassthroughApi.saveDecisions(decisionsDraft, guardRef.current);
      clearConfigCache();
      setDecisions(saved);
      setDecisionsDraft(saved);
      showNotification(t('proxx.passthrough.saved'), 'success');
    } catch (saveError) {
      showNotification(
        `${t('proxx.passthrough.save_failed')}: ${getErrorMessage(saveError, '')}`,
        'error'
      );
    } finally {
      setSavingDecisions(false);
    }
  };

  const saveEmbeddings = async () => {
    if (embeddingsIssue) return;
    setSavingEmbeddings(true);
    try {
      const saved = await proxxPassthroughApi.saveEmbeddings(providersDraft, guardRef.current);
      clearConfigCache();
      setProviders(saved);
      setProvidersDraft(saved);
      showNotification(t('proxx.passthrough.saved'), 'success');
    } catch (saveError) {
      showNotification(
        `${t('proxx.passthrough.save_failed')}: ${getErrorMessage(saveError, '')}`,
        'error'
      );
    } finally {
      setSavingEmbeddings(false);
    }
  };

  const updateVendor = (vendor: DecisionVendorId, patch: Partial<DecisionsConfig['openai']>) =>
    setDecisionsDraft((current) =>
      current ? { ...current, [vendor]: { ...current[vendor], ...patch } } : current
    );

  const updateProvider = (index: number, patch: Partial<EmbeddingProviderConfig>) =>
    setProvidersDraft((current) =>
      current.map((provider, i) => (i === index ? { ...provider, ...patch } : provider))
    );

  const updateModel = (index: number, modelIndex: number, patch: Partial<EmbeddingModelConfig>) =>
    setProvidersDraft((current) =>
      current.map((provider, i) =>
        i === index
          ? {
              ...provider,
              models: provider.models.map((model, j) =>
                j === modelIndex ? { ...model, ...patch } : model
              ),
            }
          : provider
      )
    );

  const busy = loadState !== 'ready';

  // A non-proxx backend has no such keys: the providers page just shows nothing extra.
  if (embedded && loadState === 'unavailable') return null;

  const header = (
    <ProxxPageHeader
      icon={<IconVector />}
      title={t('proxx.passthrough.title')}
      description={t('proxx.passthrough.description')}
      actions={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void load()}
          aria-label={t('proxx.common.refresh')}
          title={t('proxx.common.refresh')}
        >
          <IconRefreshCw size={14} />
        </Button>
      }
    />
  );

  const body = (
    <>
      {loadState === 'unavailable' ? (
        <ProxxUnavailable feature={t('proxx.passthrough.feature')} />
      ) : null}
      {loadState === 'error' ? <ProxxError message={error} onRetry={() => void load()} /> : null}

      {loadState === 'unavailable' ? null : (
        <>
          <ProxxPanel title={t('proxx.passthrough.help_title')}>
            <ul className={styles.help}>
              <li>
                <code className={ui.mono}>POST /v1/systemone</code>
                <span>{t('proxx.passthrough.help_systemone')}</span>
              </li>
              <li>
                <code className={ui.mono}>POST /v1/decisions</code>
                <span>{t('proxx.passthrough.help_decisions')}</span>
              </li>
              <li>
                <code className={ui.mono}>POST /v1/embeddings</code>
                <span>{t('proxx.passthrough.help_embeddings')}</span>
              </li>
            </ul>
            <p className={styles.helpNote}>{t('proxx.passthrough.help_no_fallback')}</p>
          </ProxxPanel>

          <ProxxPanel
            title={t('proxx.passthrough.decisions_title')}
            meta={t('proxx.passthrough.decisions_meta')}
            actions={
              <Button
                size="sm"
                onClick={() => void saveDecisions()}
                loading={savingDecisions}
                disabled={busy || !decisionsDirty || Boolean(decisionsIssue) || savingDecisions}
              >
                {t('proxx.passthrough.save_decisions')}
              </Button>
            }
          >
            {decisionsIssue ? (
              <p className={styles.fieldError} role="alert">
                {issueText(decisionsIssue)}
              </p>
            ) : null}
            <div className={styles.vendors}>
              {DECISION_VENDORS.map((vendor) => {
                const value = decisionsDraft?.[vendor];
                const name = t(`proxx.passthrough.vendor.${vendor}`);
                return (
                  <section key={vendor} className={styles.card} aria-label={name}>
                    <header className={styles.cardHeader}>
                      <span className={styles.cardTitle}>{name}</span>
                      <code className={`${ui.mono} ${styles.route}`}>{VENDOR_ROUTES[vendor]}</code>
                    </header>
                    <div className={styles.fields}>
                      <Input
                        label={t('proxx.passthrough.base_url')}
                        value={value?.baseUrl ?? ''}
                        placeholder={value?.defaultBaseUrl ?? ''}
                        disabled={busy}
                        onChange={(event) => updateVendor(vendor, { baseUrl: event.target.value })}
                        hint={t('proxx.passthrough.base_url_default_hint')}
                      />
                      <Input
                        label={t('proxx.passthrough.proxy_url')}
                        value={value?.proxyUrl ?? ''}
                        placeholder="socks5://host:port"
                        disabled={busy}
                        onChange={(event) => updateVendor(vendor, { proxyUrl: event.target.value })}
                        hint={t('proxx.passthrough.proxy_url_hint')}
                      />
                    </div>
                    <KeyList
                      label={t('proxx.passthrough.keys_for', { name })}
                      keys={value?.keys ?? []}
                      disabled={busy}
                      onChange={(keys) => updateVendor(vendor, { keys })}
                    />
                  </section>
                );
              })}
            </div>
          </ProxxPanel>

          <ProxxPanel
            title={t('proxx.passthrough.embeddings_title')}
            meta={t('proxx.passthrough.embeddings_meta', { count: providers.length })}
            actions={
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => setProvidersDraft((current) => [...current, emptyProvider()])}
                >
                  <IconPlus size={14} />
                  {t('proxx.passthrough.add_provider')}
                </Button>
                <Button
                  size="sm"
                  onClick={() => void saveEmbeddings()}
                  loading={savingEmbeddings}
                  disabled={
                    busy || !embeddingsDirty || Boolean(embeddingsIssue) || savingEmbeddings
                  }
                >
                  {t('proxx.passthrough.save_embeddings')}
                </Button>
              </>
            }
          >
            {embeddingsIssue && embeddingsDirty ? (
              <p className={styles.fieldError} role="alert">
                {issueText(embeddingsIssue)}
              </p>
            ) : null}
            {routes.length > 0 ? (
              <div className={styles.routes}>
                <span className={styles.fieldLabel}>{t('proxx.passthrough.routes')}</span>
                <ul>
                  {routes.map((route) => (
                    <li key={route.alias}>
                      <code className={ui.mono}>{route.alias}</code>
                      <span className={styles.routeArrow} aria-hidden="true">
                        →
                      </span>
                      <span className={styles.routeProviders}>{route.providers.join(' → ')}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {loadState === 'ready' && providersDraft.length === 0 ? (
              <div className={styles.empty}>
                <p>{t('proxx.passthrough.embeddings_empty')}</p>
                <Button
                  size="sm"
                  onClick={() => setProvidersDraft((current) => [...current, emptyProvider()])}
                >
                  <IconPlus size={14} />
                  {t('proxx.passthrough.add_provider')}
                </Button>
              </div>
            ) : null}
            <div className={styles.providers}>
              {providersDraft.map((provider, index) => {
                const label = provider.name.trim() || t('proxx.passthrough.new_provider');
                return (
                  <section key={index} className={styles.card} aria-label={label}>
                    <header className={styles.cardHeader}>
                      <span className={styles.cardTitle}>{label}</span>
                      <span className={styles.cardMeta}>
                        <ProxxBadge>
                          {t('proxx.passthrough.key_count', { count: provider.keys.length })}
                        </ProxxBadge>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            setProvidersDraft((current) => current.filter((_, i) => i !== index))
                          }
                          aria-label={t('proxx.passthrough.remove_provider', { name: label })}
                          title={t('proxx.passthrough.remove_provider', { name: label })}
                        >
                          <IconTrash2 size={14} />
                        </Button>
                      </span>
                    </header>
                    <div className={styles.fields}>
                      <Input
                        label={t('proxx.passthrough.provider_name')}
                        value={provider.name}
                        placeholder="deepinfra"
                        disabled={busy}
                        onChange={(event) => updateProvider(index, { name: event.target.value })}
                        hint={t('proxx.passthrough.provider_name_hint')}
                      />
                      <Input
                        label={t('proxx.passthrough.base_url')}
                        value={provider.baseUrl}
                        placeholder="https://api.deepinfra.com/v1/openai"
                        disabled={busy}
                        onChange={(event) => updateProvider(index, { baseUrl: event.target.value })}
                        hint={t('proxx.passthrough.embeddings_base_url_hint')}
                      />
                      <Input
                        label={t('proxx.passthrough.proxy_url')}
                        value={provider.proxyUrl}
                        placeholder="socks5://host:port"
                        disabled={busy}
                        onChange={(event) =>
                          updateProvider(index, { proxyUrl: event.target.value })
                        }
                        hint={t('proxx.passthrough.proxy_url_hint')}
                      />
                    </div>
                    <KeyList
                      label={t('proxx.passthrough.keys_for', { name: label })}
                      keys={provider.keys}
                      disabled={busy}
                      onChange={(keys) => updateProvider(index, { keys })}
                    />
                    <div className={styles.models}>
                      <span className={styles.fieldLabel}>{t('proxx.passthrough.models')}</span>
                      {provider.models.map((model, modelIndex) => (
                        <div key={modelIndex} className={styles.modelRow}>
                          <input
                            className={`input ${ui.mono}`}
                            value={model.name}
                            placeholder="Qwen/Qwen3-Embedding-8B"
                            disabled={busy}
                            aria-label={t('proxx.passthrough.model_name_label', {
                              index: modelIndex + 1,
                            })}
                            onChange={(event) =>
                              updateModel(index, modelIndex, { name: event.target.value })
                            }
                          />
                          <input
                            className={`input ${ui.mono}`}
                            value={model.alias}
                            placeholder={model.name.trim() || 'qwen3-embed-8b'}
                            disabled={busy}
                            aria-label={t('proxx.passthrough.model_alias_label', {
                              index: modelIndex + 1,
                            })}
                            onChange={(event) =>
                              updateModel(index, modelIndex, { alias: event.target.value })
                            }
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              updateProvider(index, {
                                models: provider.models.filter((_, j) => j !== modelIndex),
                              })
                            }
                            aria-label={t('proxx.passthrough.remove_model', {
                              name: model.name || modelIndex + 1,
                            })}
                            title={t('proxx.passthrough.remove_model', {
                              name: model.name || modelIndex + 1,
                            })}
                          >
                            <IconTrash2 size={14} />
                          </Button>
                        </div>
                      ))}
                      <p className={styles.modelsHint}>{t('proxx.passthrough.models_hint')}</p>
                      <div>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            updateProvider(index, {
                              models: [...provider.models, { name: '', alias: '' }],
                            })
                          }
                        >
                          <IconPlus size={14} />
                          {t('proxx.passthrough.add_model')}
                        </Button>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          </ProxxPanel>
        </>
      )}
    </>
  );

  if (embedded) {
    return (
      <section className={styles.embedded} aria-label={t('proxx.passthrough.title')}>
        {header}
        {body}
      </section>
    );
  }

  return (
    <ProxxPage>
      {header}
      {body}
    </ProxxPage>
  );
}
