import { useTranslation } from 'react-i18next';
import { resolvedAlias } from '@/features/passthroughModels/logic';
import type { ProviderResource } from '../types';
import shared from '../sheets/forms/sharedForm.module.scss';
import { PROXX_BRAND_ROUTES, isProxxBrand, type ProxxProviderDraft } from './brands';
import styles from './ProxxProviderForm.module.scss';

/** Read-only view of a decision vendor or embeddings provider (keys masked). */
export function ProxxResourceDetail({ resource }: { resource: ProviderResource }) {
  const { t } = useTranslation();
  const raw = resource.raw as ProxxProviderDraft;
  const config = raw.config;
  const notSet = t('providersPage.status.notSet');

  const baseUrl =
    config.baseUrl ||
    (raw.kind === 'decision'
      ? `${raw.config.defaultBaseUrl} ${t('providersPage.status.defaultSuffix')}`
      : notSet);

  return (
    <div className={shared.form}>
      <div className={shared.detailHeader}>
        <div className={shared.sectionTitle}>{resource.name ?? resource.identifier}</div>
      </div>
      {isProxxBrand(resource.brand) ? (
        <p className={styles.routeLine}>
          <span className={styles.routeChip}>{PROXX_BRAND_ROUTES[resource.brand]}</span>
          <span>{t(`proxx.passthrough.brand_hint.${resource.brand}`)}</span>
        </p>
      ) : null}

      <dl className={shared.dl}>
        <div>
          <dt className={shared.dt}>{t('providersPage.detail.fields.baseUrl')}</dt>
          <dd className={shared.dd}>{baseUrl}</dd>
        </div>
        <div>
          <dt className={shared.dt}>{t('providersPage.detail.fields.proxyUrl')}</dt>
          <dd className={shared.dd}>{config.proxyUrl || notSet}</dd>
        </div>
      </dl>

      <div className={shared.apiKeyEntriesSection}>
        <div className={shared.apiKeyEntriesLabel}>
          {t('proxx.passthrough.keys_section')}: {config.keys.length}
        </div>
        {config.keys.length === 0 ? (
          <p className={shared.sectionDesc}>{t('proxx.passthrough.no_keys')}</p>
        ) : (
          <ul className={styles.keyList}>
            {config.keys.map((key, index) => (
              <li key={key.id ?? index} className={styles.keyRow}>
                <span className={styles.keyIndex}>#{index + 1}</span>
                <span className={styles.keyMasked}>{key.masked}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {raw.kind === 'embedding' ? (
        <div className={shared.apiKeyEntriesSection}>
          <div className={shared.apiKeyEntriesLabel}>
            {t('proxx.passthrough.models_section')}: {raw.config.models.length}
          </div>
          <ul className={styles.keyList}>
            {raw.config.models.map((model, index) => (
              <li key={`${model.name}-${index}`} className={styles.keyRow}>
                <span className={styles.keyMasked}>{model.name}</span>
                <span className={shared.entryBadge}>{resolvedAlias(model)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
