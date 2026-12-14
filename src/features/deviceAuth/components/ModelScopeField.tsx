import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { AutocompleteInput } from '@/components/ui/AutocompleteInput';
import { IconPlus, IconX } from '@/components/ui/icons';
import { ProxxSegmented } from '@/components/proxx/ProxxPage';
import ui from '@/components/proxx/ProxxPage.module.scss';
import { addModelEntries } from '@/services/api/proxxDevice';
import styles from '../DeviceAuthPage.module.scss';

export type ModelScope = 'all' | 'some';

interface ModelScopeFieldProps {
  scope: ModelScope;
  models: string[];
  options: string[];
  showError: boolean;
  onScopeChange: (scope: ModelScope) => void;
  onModelsChange: (models: string[]) => void;
}

/** "All models" or an explicit allow-list with a picker (free text and `prefix*` accepted). */
export function ModelScopeField({
  scope,
  models,
  options,
  showError,
  onScopeChange,
  onModelsChange,
}: ModelScopeFieldProps) {
  const { t } = useTranslation();
  const [candidate, setCandidate] = useState('');
  const pickerOptions = useMemo(() => {
    const taken = new Set(models.map((model) => model.toLowerCase()));
    return options.filter((model) => !taken.has(model.toLowerCase()));
  }, [models, options]);

  const add = () => {
    if (!candidate.trim()) return;
    onModelsChange(addModelEntries(models, candidate));
    setCandidate('');
  };

  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>{t('proxx.device.field_models')}</span>
      <ProxxSegmented<ModelScope>
        value={scope}
        options={[
          { value: 'all', label: t('proxx.device.scope_all') },
          { value: 'some', label: t('proxx.device.scope_some') },
        ]}
        onChange={onScopeChange}
        ariaLabel={t('proxx.device.field_models')}
      />
      {scope === 'some' ? (
        <>
          <ul className={styles.chips} aria-label={t('proxx.device.field_models')}>
            {models.length === 0 ? (
              <li className={ui.muted}>{t('proxx.device.no_models')}</li>
            ) : (
              models.map((model) => (
                <li key={model} className={styles.chip}>
                  <span className={ui.mono}>{model}</span>
                  <button
                    type="button"
                    className={ui.iconButton}
                    onClick={() => onModelsChange(models.filter((entry) => entry !== model))}
                    aria-label={t('proxx.device.remove_model', { model })}
                  >
                    <IconX />
                  </button>
                </li>
              ))
            )}
          </ul>
          <div
            className={styles.modelAdd}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.defaultPrevented && candidate.trim()) {
                event.preventDefault();
                add();
              }
            }}
          >
            <AutocompleteInput
              value={candidate}
              onChange={setCandidate}
              options={pickerOptions}
              placeholder={t('proxx.device.add_model_placeholder')}
              wrapperClassName={styles.modelAddInput}
            />
            <Button variant="secondary" size="sm" onClick={add} disabled={!candidate.trim()}>
              <IconPlus size={14} />
              {t('proxx.device.add_model')}
            </Button>
          </div>
          <span className={styles.fieldHint}>{t('proxx.device.models_hint')}</span>
          {showError && models.length === 0 ? (
            <span className={styles.fieldError} role="alert">
              {t('proxx.device.models_required')}
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
