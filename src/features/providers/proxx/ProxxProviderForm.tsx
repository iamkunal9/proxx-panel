import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconPlus, IconX } from '@/components/ui/icons';
import { Collapsible } from '@/components/ui/Collapsible';
import { FieldLabel } from '@/components/ui/FieldLabel';
import type { EmbeddingModelConfig, PassthroughKey } from '@/types/proxx';
import type { ProviderEntryFormInput, ProviderResource } from '../types';
import shared from '../sheets/forms/sharedForm.module.scss';
import {
  initialProxxDraft,
  proxxDraftSignature,
  proxxFormInput,
  validateProxxDraft,
  withPendingKey,
} from './adapters';
import { PROXX_BRAND_ROUTES, type ProxxProviderBrand, type ProxxProviderDraft } from './brands';
import { ProxxKeyListEditor } from './ProxxKeyListEditor';
import styles from './ProxxProviderForm.module.scss';

interface ProxxProviderFormProps {
  brand: ProxxProviderBrand;
  resource: ProviderResource | null;
  /** Same contract as the upstream forms; the draft already reflects the mode via `resource`. */
  mode: 'create' | 'edit';
  mutating: boolean;
  formId: string;
  onSubmit: (input: ProviderEntryFormInput) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}

const EMBEDDINGS_BASE_URL_PLACEHOLDER = 'https://api.deepinfra.com/v1/openai';

/** Sheet form of the decision-model and embeddings brands, in the shared provider form style. */
export function ProxxProviderForm({
  brand,
  resource,
  mutating,
  formId,
  onSubmit,
  onDirtyChange,
}: ProxxProviderFormProps) {
  const { t } = useTranslation();
  const fid = useId();
  const [initial] = useState(() => initialProxxDraft(brand, resource));
  const [draft, setDraft] = useState<ProxxProviderDraft>(initial);
  const [pendingKey, setPendingKey] = useState('');
  const [error, setError] = useState<string | null>(null);

  const initialSignature = useMemo(() => proxxDraftSignature(initial), [initial]);
  const dirty = proxxDraftSignature(draft) !== initialSignature || Boolean(pendingKey.trim());

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const isEmbedding = draft.kind === 'embedding';
  const config = draft.config;

  const patch = (next: Partial<ProxxProviderDraft['config']>) => {
    setError(null);
    setDraft((current) =>
      current.kind === 'decision'
        ? { ...current, config: { ...current.config, ...next } }
        : { ...current, config: { ...current.config, ...next } }
    );
  };

  const models: EmbeddingModelConfig[] =
    draft.kind === 'embedding'
      ? draft.config.models.length
        ? draft.config.models
        : [{ name: '', alias: '' }]
      : [];
  const setModels = (next: EmbeddingModelConfig[]) => {
    setError(null);
    setDraft((current) =>
      current.kind === 'embedding'
        ? { ...current, config: { ...current.config, models: next } }
        : current
    );
  };
  const configuredModels = models.filter((model) => model.name.trim()).length;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const complete = withPendingKey(draft, pendingKey);
    if (!complete) {
      setError(t('proxx.passthrough.key_invalid'));
      return;
    }
    const issue = validateProxxDraft(complete);
    if (issue) {
      setError(t(`proxx.passthrough.errors.${issue.key}`, issue.params));
      return;
    }
    try {
      setError(null);
      await onSubmit(proxxFormInput(complete));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const baseUrlPlaceholder =
    draft.kind === 'decision' ? draft.config.defaultBaseUrl : EMBEDDINGS_BASE_URL_PLACEHOLDER;

  return (
    <form id={formId} className={shared.form} onSubmit={handleSubmit} noValidate>
      <div className={shared.section}>
        <p className={styles.routeLine}>
          <span className={styles.routeChip}>{PROXX_BRAND_ROUTES[brand]}</span>
          <span>{t(`proxx.passthrough.brand_hint.${brand}`)}</span>
        </p>

        {draft.kind === 'embedding' ? (
          <div className={shared.field}>
            <FieldLabel
              className={shared.labelLine}
              labelClassName={shared.label}
              htmlFor={`${fid}-name`}
              label={t('providersPage.form.name')}
              hint={t('proxx.passthrough.provider_name_hint')}
            />
            <input
              id={`${fid}-name`}
              className={shared.input}
              value={draft.config.name}
              onChange={(e) => patch({ name: e.target.value })}
              placeholder="deepinfra"
              aria-required
              disabled={mutating}
            />
          </div>
        ) : null}

        <div className={shared.field}>
          <FieldLabel
            className={shared.labelLine}
            labelClassName={shared.label}
            htmlFor={`${fid}-baseUrl`}
            label={t('providersPage.form.baseUrl')}
            hint={
              isEmbedding
                ? t('proxx.passthrough.embeddings_base_url_hint')
                : t('proxx.passthrough.base_url_default_hint')
            }
          />
          <input
            id={`${fid}-baseUrl`}
            className={shared.input}
            value={config.baseUrl}
            onChange={(e) => patch({ baseUrl: e.target.value })}
            placeholder={baseUrlPlaceholder}
            aria-required={isEmbedding || undefined}
            disabled={mutating}
          />
        </div>

        <div className={shared.field}>
          <FieldLabel
            className={shared.labelLine}
            labelClassName={shared.label}
            htmlFor={`${fid}-proxy`}
            label={t('providersPage.form.proxyUrl')}
            hint={t('proxx.passthrough.proxy_url_hint')}
          />
          <input
            id={`${fid}-proxy`}
            className={shared.input}
            value={config.proxyUrl}
            onChange={(e) => patch({ proxyUrl: e.target.value })}
            placeholder="socks5://127.0.0.1:1080"
            disabled={mutating}
          />
        </div>
      </div>

      <Collapsible
        label={t('proxx.passthrough.keys_section')}
        hint={`${config.keys.length}`}
        defaultOpen
      >
        <ProxxKeyListEditor
          id={`${fid}-newKey`}
          keys={config.keys}
          pending={pendingKey}
          disabled={mutating}
          onChange={(keys: PassthroughKey[]) => patch({ keys })}
          onPendingChange={(value) => {
            setError(null);
            setPendingKey(value);
          }}
        />
      </Collapsible>

      {draft.kind === 'embedding' ? (
        <Collapsible
          label={t('proxx.passthrough.models_section')}
          hint={`${configuredModels}`}
          defaultOpen
        >
          <div className={shared.entriesList}>
            <p className={shared.sectionDesc}>{t('proxx.passthrough.models_hint')}</p>
            {models.map((model, index) => (
              <div key={index} className={shared.modelEntry}>
                <div className={shared.modelAliasRow}>
                  <input
                    className={shared.input}
                    placeholder={t('proxx.passthrough.model_name_placeholder')}
                    aria-label={t('proxx.passthrough.model_name_label', { index: index + 1 })}
                    value={model.name}
                    onChange={(e) =>
                      setModels(
                        models.map((it, i) => (i === index ? { ...it, name: e.target.value } : it))
                      )
                    }
                    disabled={mutating}
                  />
                  <input
                    className={shared.input}
                    placeholder={t('proxx.passthrough.model_alias_placeholder')}
                    aria-label={t('proxx.passthrough.model_alias_label', { index: index + 1 })}
                    value={model.alias}
                    onChange={(e) =>
                      setModels(
                        models.map((it, i) => (i === index ? { ...it, alias: e.target.value } : it))
                      )
                    }
                    disabled={mutating}
                  />
                  <div className={shared.modelEntryActions}>
                    <button
                      type="button"
                      className={shared.removeBtn}
                      aria-label={t('proxx.passthrough.remove_model', {
                        name: model.name || index + 1,
                      })}
                      disabled={mutating}
                      onClick={() => setModels(models.filter((_, i) => i !== index))}
                    >
                      <IconX size={12} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            <button
              type="button"
              className={shared.addBtn}
              disabled={mutating}
              onClick={() => setModels([...models, { name: '', alias: '' }])}
            >
              <IconPlus size={12} />
              <span>{t('providersPage.form.addModel')}</span>
            </button>
          </div>
        </Collapsible>
      ) : null}

      {error ? (
        <div className={shared.errorBox} role="alert">
          {error}
        </div>
      ) : null}
    </form>
  );
}
