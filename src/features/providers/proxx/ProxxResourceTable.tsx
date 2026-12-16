import { useTranslation } from 'react-i18next';
import {
  IconAlertTriangle,
  IconCheckCircle2,
  IconEye,
  IconPencil,
  IconTrash2,
} from '@/components/ui/icons';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import type { ProviderResource } from '../types';
import styles from '../components/ProviderResourceTable.module.scss';
import type { ProxxProviderDraft } from './brands';

interface ProxxResourceTableProps {
  resources: ProviderResource[];
  selectedId?: string | null;
  disableMutations?: boolean;
  onView: (resource: ProviderResource) => void;
  onEdit: (resource: ProviderResource) => void;
  onDelete: (resource: ProviderResource) => void;
}

const columnWidths = ['150px', '190px', '90px', '120px', '96px', '128px'];

/** Default base URL of a decision vendor when none is configured. */
const defaultBaseUrl = (resource: ProviderResource): string | null => {
  const raw = resource.raw as ProxxProviderDraft;
  return raw.kind === 'decision' ? raw.config.defaultBaseUrl : null;
};

/**
 * The resource table of the decision-model and embeddings brands. Same look as the upstream
 * provider table (its stylesheet is reused); no enable toggle and no usage bars, because these
 * upstreams have neither.
 */
export function ProxxResourceTable({
  resources,
  selectedId,
  disableMutations,
  onView,
  onEdit,
  onDelete,
}: ProxxResourceTableProps) {
  const { t } = useTranslation();
  const listsModels = resources.some((resource) => resource.brand === 'proxxEmbeddings');

  const renderMetric = (key: string, label: string, value: number) => (
    <span key={key} className={styles.metric}>
      <span className={styles.metricLabel}>{label}</span>
      <span className={styles.metricValue}>{value}</span>
    </span>
  );

  const renderBaseUrl = (r: ProviderResource) => {
    if (r.baseUrl) return <span className={styles.baseUrl}>{r.baseUrl}</span>;
    const fallback = defaultBaseUrl(r);
    return (
      <span className={styles.baseUrl}>
        {fallback
          ? `${fallback} ${t('providersPage.status.defaultSuffix')}`
          : t('providersPage.status.notSet')}
      </span>
    );
  };

  return (
    <Table
      className={styles.providerTable}
      cols={columnWidths.map((w, i) => (
        <col key={i} style={{ width: w }} />
      ))}
    >
      <TableHeader>
        <TableRow>
          <TableHead>{t('providersPage.form.name')}</TableHead>
          <TableHead>{t('providersPage.table.baseUrl')}</TableHead>
          <TableHead>{t('providersPage.form.proxyUrl')}</TableHead>
          <TableHead>
            {listsModels
              ? t('proxx.passthrough.col_keys_models')
              : t('providersPage.table.metrics.keys')}
          </TableHead>
          <TableHead>{t('providersPage.table.status')}</TableHead>
          <TableHead alignRight className={styles.actionsHead}>
            {t('providersPage.table.actions')}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {resources.map((resource) => {
          const isEmbedding = resource.brand === 'proxxEmbeddings';
          const extraKeys =
            resource.apiKeyEntryCount > 1 ? ` · +${resource.apiKeyEntryCount - 1}` : '';
          return (
            <TableRow key={resource.id} selected={resource.id === selectedId}>
              <TableCell>
                <div className={styles.primaryCell}>
                  <span className={styles.primaryName}>{resource.name ?? resource.identifier}</span>
                  <span className={styles.primarySub}>
                    {resource.apiKeyPreview
                      ? resource.apiKeyPreview + extraKeys
                      : t('proxx.passthrough.no_keys')}
                  </span>
                </div>
              </TableCell>
              <TableCell>{renderBaseUrl(resource)}</TableCell>
              <TableCell>
                <span className={styles.baseUrl}>
                  {resource.proxyUrl ?? t('providersPage.status.none')}
                </span>
              </TableCell>
              <TableCell>
                <div className={styles.metricsCell}>
                  {renderMetric(
                    'keys',
                    t('providersPage.table.metrics.keys'),
                    resource.apiKeyEntryCount
                  )}
                  {isEmbedding
                    ? renderMetric(
                        'models',
                        t('providersPage.table.metrics.models'),
                        resource.modelCount
                      )
                    : null}
                </div>
              </TableCell>
              <TableCell>
                <div className={styles.statusCell}>
                  {resource.disabled ? (
                    <span className={`${styles.statusBadge} ${styles.statusDisabled}`}>
                      <IconAlertTriangle size={14} />
                      {t('proxx.passthrough.status_no_keys')}
                    </span>
                  ) : (
                    <span className={`${styles.statusBadge} ${styles.statusActive}`}>
                      <IconCheckCircle2 size={14} />
                      {t('providersPage.status.active')}
                    </span>
                  )}
                </div>
              </TableCell>
              <TableCell
                alignRight
                className={[
                  styles.actionsCell,
                  resource.id === selectedId ? styles.actionsCellSelected : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    aria-label={t('providersPage.actions.view')}
                    title={t('providersPage.actions.view')}
                    onClick={(e) => {
                      e.stopPropagation();
                      onView(resource);
                    }}
                  >
                    <IconEye size={16} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    aria-label={t('providersPage.actions.edit')}
                    title={t('providersPage.actions.edit')}
                    disabled={disableMutations}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit(resource);
                    }}
                  >
                    <IconPencil size={16} />
                  </button>
                  <button
                    type="button"
                    className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                    aria-label={t('providersPage.actions.delete')}
                    title={t('providersPage.actions.delete')}
                    disabled={disableMutations}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(resource);
                    }}
                  >
                    <IconTrash2 size={16} />
                  </button>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
