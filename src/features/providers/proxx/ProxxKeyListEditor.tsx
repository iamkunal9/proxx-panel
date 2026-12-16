import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { IconEye, IconEyeOff, IconPlus, IconX } from '@/components/ui/icons';
import type { PassthroughKey } from '@/types/proxx';
import { addKey, removeKey } from '@/features/passthroughModels/logic';
import shared from '../sheets/forms/sharedForm.module.scss';
import styles from './ProxxProviderForm.module.scss';

interface ProxxKeyListEditorProps {
  id: string;
  keys: PassthroughKey[];
  /** Text in the new-key input; the form adds it on save so a pasted key is never lost. */
  pending: string;
  disabled?: boolean;
  onChange: (keys: PassthroughKey[]) => void;
  onPendingChange: (value: string) => void;
}

/**
 * Upstream keys of a decision vendor or embeddings provider. Stored keys are only ever shown
 * masked and are kept by id; a new key is held in the draft until the save sends it once.
 */
export function ProxxKeyListEditor({
  id,
  keys,
  pending,
  disabled = false,
  onChange,
  onPendingChange,
}: ProxxKeyListEditorProps) {
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);

  const submit = () => {
    const next = addKey(keys, pending);
    if (!next) {
      setError(pending.trim() ? t('proxx.passthrough.key_invalid') : '');
      return;
    }
    onChange(next);
    onPendingChange('');
    setError('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      // Enter adds the key instead of submitting the sheet form.
      event.preventDefault();
      submit();
    }
  };

  return (
    <div className={shared.entriesList}>
      {keys.length === 0 ? (
        <p className={shared.sectionDesc}>{t('proxx.passthrough.no_keys')}</p>
      ) : (
        <ul className={styles.keyList}>
          {keys.map((entry, index) => (
            <li key={entry.id ?? `new-${index}`} className={styles.keyRow}>
              <span className={styles.keyIndex}>#{index + 1}</span>
              <span className={styles.keyMasked}>{entry.masked}</span>
              {entry.id ? null : (
                <span className={`${shared.entryBadge} ${styles.newBadge}`}>
                  {t('proxx.passthrough.key_new')}
                </span>
              )}
              <button
                type="button"
                className={shared.removeBtn}
                disabled={disabled}
                onClick={() => onChange(removeKey(keys, index))}
                aria-label={t('proxx.passthrough.remove_key', { key: entry.masked })}
                title={t('proxx.passthrough.remove_key', { key: entry.masked })}
              >
                <IconX size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.keyAdd}>
        <div className={shared.passwordField}>
          <input
            id={id}
            className={shared.passwordInput}
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            data-1p-ignore="true"
            data-lpignore="true"
            data-bwignore="true"
            spellCheck={false}
            value={pending}
            disabled={disabled}
            placeholder={t('proxx.passthrough.key_placeholder')}
            aria-invalid={Boolean(error)}
            onChange={(event) => {
              onPendingChange(event.target.value);
              setError('');
            }}
            onKeyDown={handleKeyDown}
          />
          <button
            type="button"
            className={shared.passwordToggle}
            onClick={() => setVisible((value) => !value)}
            disabled={disabled}
            aria-label={
              visible ? t('providersPage.form.hideApiKey') : t('providersPage.form.showApiKey')
            }
            title={
              visible ? t('providersPage.form.hideApiKey') : t('providersPage.form.showApiKey')
            }
          >
            {visible ? <IconEyeOff size={16} /> : <IconEye size={16} />}
          </button>
        </div>
        <button
          type="button"
          className={shared.addBtn}
          disabled={disabled || !pending.trim()}
          onClick={submit}
        >
          <IconPlus size={12} />
          <span>{t('proxx.passthrough.add_key')}</span>
        </button>
      </div>
      {error ? (
        <p className={styles.fieldError} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
