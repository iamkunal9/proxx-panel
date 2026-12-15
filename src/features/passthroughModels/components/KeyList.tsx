import { useId, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { IconPlus, IconTrash2 } from '@/components/ui/icons';
import { ProxxBadge } from '@/components/proxx/ProxxPage';
import ui from '@/components/proxx/ProxxPage.module.scss';
import type { PassthroughKey } from '@/types/proxx';
import { addKey, removeKey } from '../logic';
import styles from '../PassthroughModelsPage.module.scss';

interface KeyListProps {
  /** Accessible name of the list, e.g. "OpenAI API keys". */
  label: string;
  keys: PassthroughKey[];
  disabled?: boolean;
  onChange: (keys: PassthroughKey[]) => void;
}

/** Masked upstream keys with remove buttons and an input to add a new key. */
export function KeyList({ label, keys, disabled = false, onChange }: KeyListProps) {
  const { t } = useTranslation();
  const inputId = useId();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  const submit = () => {
    const next = addKey(keys, draft);
    if (!next) {
      setError(draft.trim() ? t('proxx.passthrough.key_invalid') : '');
      return;
    }
    onChange(next);
    setDraft('');
    setError('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
    }
  };

  return (
    <div className={styles.keys}>
      <span className={styles.fieldLabel} id={`${inputId}-label`}>
        {label}
      </span>
      {keys.length === 0 ? (
        <p className={styles.keysEmpty}>{t('proxx.passthrough.no_keys')}</p>
      ) : (
        <ul className={styles.keyList} aria-labelledby={`${inputId}-label`}>
          {keys.map((entry, index) => (
            <li key={entry.id ?? `new-${index}`} className={styles.keyRow}>
              <span className={`${ui.mono} ${styles.keyMasked}`}>{entry.masked}</span>
              {entry.id ? null : (
                <ProxxBadge tone="accent">{t('proxx.passthrough.key_new')}</ProxxBadge>
              )}
              <Button
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => onChange(removeKey(keys, index))}
                aria-label={t('proxx.passthrough.remove_key', { key: entry.masked })}
                title={t('proxx.passthrough.remove_key', { key: entry.masked })}
              >
                <IconTrash2 size={14} />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.keyAdd}>
        <input
          id={inputId}
          className="input"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={draft}
          disabled={disabled}
          placeholder={t('proxx.passthrough.key_placeholder')}
          aria-label={t('proxx.passthrough.add_key_label', { list: label })}
          aria-invalid={Boolean(error)}
          onChange={(event) => {
            setDraft(event.target.value);
            setError('');
          }}
          onKeyDown={handleKeyDown}
        />
        <Button variant="secondary" size="sm" disabled={disabled || !draft.trim()} onClick={submit}>
          <IconPlus size={14} />
          {t('proxx.passthrough.add_key')}
        </Button>
      </div>
      {error ? (
        <p className={styles.fieldError} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
