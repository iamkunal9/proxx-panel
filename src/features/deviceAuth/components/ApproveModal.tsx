import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import ui from '@/components/proxx/ProxxPage.module.scss';
import type { DeviceRequest } from '@/types/proxx';
import { formatHours } from '../logic';
import { ModelScopeField, type ModelScope } from './ModelScopeField';
import styles from '../DeviceAuthPage.module.scss';

interface ApproveModalProps {
  request: DeviceRequest | null;
  ttlOptions: number[];
  defaultTtl: number;
  modelOptions: string[];
  saving: boolean;
  onClose: () => void;
  onApprove: (ttlHours: number, models: string[]) => void;
}

export function ApproveModal({
  request,
  ttlOptions,
  defaultTtl,
  modelOptions,
  saving,
  onClose,
  onApprove,
}: ApproveModalProps) {
  const { t } = useTranslation();
  const formId = useId();
  const [ttl, setTtl] = useState(defaultTtl);
  const [scope, setScope] = useState<ModelScope>('all');
  const [models, setModels] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!request) return;
    setTtl(defaultTtl);
    setScope('all');
    setModels([]);
    setSubmitted(false);
  }, [request, defaultTtl]);

  const handleSubmit = (event?: FormEvent) => {
    event?.preventDefault();
    setSubmitted(true);
    if (scope === 'some' && models.length === 0) return;
    onApprove(ttl, scope === 'some' ? models : []);
  };

  return (
    <Modal
      open={request !== null}
      onClose={onClose}
      closeDisabled={saving}
      width={560}
      title={t('proxx.device.approve_title')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            {t('proxx.device.approve')}
          </Button>
        </>
      }
    >
      {request ? (
        <form id={formId} className={styles.editor} onSubmit={handleSubmit}>
          <p className={styles.warn}>{t('proxx.device.approve_warning')}</p>
          <dl className={styles.facts}>
            <dt>{t('proxx.device.col_code')}</dt>
            <dd className={`${ui.mono} ${styles.code}`}>{request.userCode}</dd>
            <dt>{t('proxx.device.col_name')}</dt>
            <dd>{request.name || '—'}</dd>
            <dt>{t('proxx.device.col_ip')}</dt>
            <dd className={ui.mono}>{request.clientIp || '—'}</dd>
            <dt>{t('proxx.device.col_client')}</dt>
            <dd className={styles.wrap}>{request.userAgent || '—'}</dd>
          </dl>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>{t('proxx.device.field_ttl')}</span>
            <Select
              value={String(ttl)}
              options={ttlOptions.map((hours) => ({
                value: String(hours),
                label: formatHours(hours, t),
              }))}
              onChange={(value) => setTtl(Number(value))}
              ariaLabel={t('proxx.device.field_ttl')}
              fullWidth
            />
          </div>
          <ModelScopeField
            scope={scope}
            models={models}
            options={modelOptions}
            showError={submitted}
            onScopeChange={setScope}
            onModelsChange={setModels}
          />
        </form>
      ) : null}
    </Modal>
  );
}
