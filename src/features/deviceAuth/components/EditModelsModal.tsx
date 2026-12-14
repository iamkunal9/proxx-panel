import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import type { DeviceToken } from '@/types/proxx';
import { ModelScopeField, type ModelScope } from './ModelScopeField';
import styles from '../DeviceAuthPage.module.scss';

interface EditModelsModalProps {
  token: DeviceToken | null;
  modelOptions: string[];
  saving: boolean;
  onClose: () => void;
  onSave: (models: string[]) => void;
}

export function EditModelsModal({
  token,
  modelOptions,
  saving,
  onClose,
  onSave,
}: EditModelsModalProps) {
  const { t } = useTranslation();
  const formId = useId();
  const [scope, setScope] = useState<ModelScope>('all');
  const [models, setModels] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!token) return;
    setScope(token.models.length ? 'some' : 'all');
    setModels(token.models.slice());
    setSubmitted(false);
  }, [token]);

  const handleSubmit = (event?: FormEvent) => {
    event?.preventDefault();
    setSubmitted(true);
    if (scope === 'some' && models.length === 0) return;
    onSave(scope === 'some' ? models : []);
  };

  return (
    <Modal
      open={token !== null}
      onClose={onClose}
      closeDisabled={saving}
      width={560}
      title={t('proxx.device.edit_models_title', { name: token?.name || token?.id || '' })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            {t('proxx.common.save')}
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.editor} onSubmit={handleSubmit}>
        <ModelScopeField
          scope={scope}
          models={models}
          options={modelOptions}
          showError={submitted}
          onScopeChange={setScope}
          onModelsChange={setModels}
        />
      </form>
    </Modal>
  );
}
