import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { IconCopy, IconPencil, IconRefreshCw, IconTrash2 } from '@/components/ui/icons';
import {
  ProxxBadge,
  ProxxError,
  ProxxPage,
  ProxxPageHeader,
  ProxxPanel,
  ProxxUnavailable,
} from '@/components/proxx/ProxxPage';
import ui from '@/components/proxx/ProxxPage.module.scss';
import { IconDevice } from '@/components/proxx/icons';
import { useHeaderRefresh } from '@/hooks/useHeaderRefresh';
import { useInterval } from '@/hooks/useInterval';
import { apiClient } from '@/services/api/client';
import { deviceLoginCommand, deviceTtlOptions, proxxDeviceApi } from '@/services/api/proxxDevice';
import { isProxxUnavailable } from '@/services/api/proxxShared';
import { useAuthStore, useConfigStore, useNotificationStore } from '@/stores';
import type { DeviceAuthStatus, DeviceRequest, DeviceToken } from '@/types/proxx';
import { copyToClipboard } from '@/utils/clipboard';
import { getErrorMessage } from '@/utils/helpers';
import { ApproveModal } from './components/ApproveModal';
import { EditModelsModal } from './components/EditModelsModal';
import { formatAgo, formatRemaining } from './logic';
import styles from './DeviceAuthPage.module.scss';

/** Pending codes live 10 minutes, so poll briskly while the page is open. */
const REFRESH_MS = 5_000;

export function DeviceAuthPage() {
  const { t } = useTranslation();
  const connected = useAuthStore((state) => state.connectionStatus === 'connected');
  const apiBase = useAuthStore((state) => state.apiBase);
  const clearConfigCache = useConfigStore((state) => state.clearCache);
  const showNotification = useNotificationStore((state) => state.showNotification);
  const showConfirmation = useNotificationStore((state) => state.showConfirmation);

  const [status, setStatus] = useState<DeviceAuthStatus | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [approving, setApproving] = useState<DeviceRequest | null>(null);
  const [editing, setEditing] = useState<DeviceToken | null>(null);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    if (!connected) return;
    const requestId = ++requestRef.current;
    const revision = apiClient.getConnectionRevision();
    try {
      const next = await proxxDeviceApi.getStatus();
      if (requestId !== requestRef.current || revision !== apiClient.getConnectionRevision()) {
        return;
      }
      setStatus(next);
      setUnavailable(false);
      setError('');
      setNow(Date.now());
    } catch (loadError) {
      if (requestId !== requestRef.current || revision !== apiClient.getConnectionRevision()) {
        return;
      }
      if (isProxxUnavailable(loadError)) {
        setUnavailable(true);
        setStatus(null);
      } else {
        setError(getErrorMessage(loadError, 'Request failed'));
      }
    }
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
  useHeaderRefresh(load, connected);
  useInterval(() => void load(), unavailable || approving || editing ? null : REFRESH_MS);

  const command = useMemo(() => deviceLoginCommand(apiBase), [apiBase]);
  const ttlOptions = useMemo(
    () => (status ? deviceTtlOptions(status.defaultTtlHours, status.maxTtlHours) : []),
    [status]
  );

  const run = async (action: () => Promise<void>, successKey: string) => {
    setSaving(true);
    try {
      await action();
      showNotification(t(successKey), 'success');
      return true;
    } catch (actionError) {
      showNotification(getErrorMessage(actionError, ''), 'error');
      return false;
    } finally {
      setSaving(false);
      void load();
    }
  };

  const handleToggle = async (enabled: boolean) => {
    setToggling(true);
    try {
      await proxxDeviceApi.setEnabled(enabled);
      clearConfigCache();
      showNotification(
        t(enabled ? 'proxx.device.enabled_on' : 'proxx.device.enabled_off'),
        'success'
      );
    } catch (toggleError) {
      showNotification(getErrorMessage(toggleError, ''), 'error');
    } finally {
      setToggling(false);
      // The backend applies the config change on its file watcher; give it a moment.
      window.setTimeout(() => void load(), 1500);
    }
  };

  const handleCopy = async () => {
    const ok = await copyToClipboard(command);
    showNotification(
      t(ok ? 'proxx.device.copied' : 'proxx.device.copy_failed'),
      ok ? 'success' : 'error'
    );
  };

  const handleDeny = (request: DeviceRequest) => {
    showConfirmation({
      title: t('proxx.device.deny_title'),
      message: t('proxx.device.deny_message', { code: request.userCode }),
      confirmText: t('proxx.device.deny'),
      variant: 'danger',
      onConfirm: async () => {
        await run(() => proxxDeviceApi.deny(request.userCode), 'proxx.device.denied');
      },
    });
  };

  const handleRevoke = (token: DeviceToken) => {
    showConfirmation({
      title: t('proxx.device.revoke_title'),
      message: t('proxx.device.revoke_message', { name: token.name || token.id }),
      confirmText: t('proxx.device.revoke'),
      variant: 'danger',
      onConfirm: async () => {
        await run(() => proxxDeviceApi.revoke(token.id), 'proxx.device.revoked');
      },
    });
  };

  return (
    <ProxxPage>
      <ProxxPageHeader
        icon={<IconDevice />}
        title={t('proxx.device.title')}
        description={t('proxx.device.description')}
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

      {unavailable ? <ProxxUnavailable feature={t('proxx.device.feature')} /> : null}
      {error ? <ProxxError message={error} onRetry={() => void load()} /> : null}

      {status ? (
        <>
          <ProxxPanel
            title={t('proxx.device.setup_title')}
            actions={
              <ToggleSwitch
                checked={status.enabled}
                onChange={(enabled) => void handleToggle(enabled)}
                disabled={toggling}
                label={t('proxx.device.enabled_label')}
              />
            }
          >
            {status.enabled ? (
              <div className={styles.setup}>
                <p className={styles.setupText}>{t('proxx.device.setup_intro')}</p>
                <div className={styles.command}>
                  <code className={ui.mono}>{command}</code>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleCopy()}
                    aria-label={t('proxx.device.copy_command')}
                    title={t('proxx.device.copy_command')}
                  >
                    <IconCopy size={14} />
                  </Button>
                </div>
                <p className={styles.setupHint}>{t('proxx.device.setup_browser_hint')}</p>
              </div>
            ) : (
              <p className={styles.setupText}>{t('proxx.device.disabled_text')}</p>
            )}
          </ProxxPanel>

          <ProxxPanel
            title={t('proxx.device.pending_title')}
            meta={status.requests.length ? String(status.requests.length) : undefined}
            flush
          >
            {status.requests.length === 0 ? (
              <p className={styles.empty}>{t('proxx.device.pending_empty')}</p>
            ) : (
              <ul className={styles.list}>
                {status.requests.map((request) => (
                  <li key={request.userCode} className={styles.row}>
                    <span className={`${ui.mono} ${styles.code}`}>{request.userCode}</span>
                    <div className={styles.rowMain}>
                      <span className={styles.rowTitle}>{request.name || '—'}</span>
                      <span className={styles.rowMeta}>
                        <span className={ui.mono}>{request.clientIp}</span>
                        {' · '}
                        {formatAgo(request.createdAt, now, t)}
                        {request.userAgent ? ` · ${request.userAgent}` : ''}
                      </span>
                    </div>
                    <div className={styles.rowActions}>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleDeny(request)}
                        disabled={saving}
                      >
                        {t('proxx.device.deny')}
                      </Button>
                      <Button size="sm" onClick={() => setApproving(request)} disabled={saving}>
                        {t('proxx.device.approve')}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ProxxPanel>

          <ProxxPanel
            title={t('proxx.device.tokens_title')}
            meta={status.tokens.length ? String(status.tokens.length) : undefined}
            flush
          >
            {status.tokens.length === 0 ? (
              <p className={styles.empty}>{t('proxx.device.tokens_empty')}</p>
            ) : (
              <ul className={styles.list}>
                {status.tokens.map((token) => (
                  <li key={token.id} className={styles.row}>
                    <div className={styles.rowMain}>
                      <span className={styles.rowTitle}>{token.name || token.id}</span>
                      <span className={styles.rowMeta}>
                        {t('proxx.device.expires_in', {
                          time: formatRemaining(token.expiresAt, now, t),
                        })}
                        {' · '}
                        {formatAgo(token.lastUsedAt, now, t)}
                        {' · '}
                        <span className={ui.mono} title={t('proxx.device.usage_key_hint')}>
                          {token.usageKey}
                        </span>
                      </span>
                      <span className={styles.modelChips}>
                        {token.models.length === 0 ? (
                          <ProxxBadge>{t('proxx.device.scope_all')}</ProxxBadge>
                        ) : (
                          token.models.map((model) => (
                            <ProxxBadge key={model} tone="accent">
                              {model}
                            </ProxxBadge>
                          ))
                        )}
                      </span>
                    </div>
                    <div className={styles.rowActions}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditing(token)}
                        aria-label={t('proxx.device.edit_models_title', {
                          name: token.name || token.id,
                        })}
                      >
                        <IconPencil size={14} />
                        {t('proxx.device.models_button')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRevoke(token)}
                        aria-label={
                          t('proxx.device.revoke_title') + ': ' + (token.name || token.id)
                        }
                      >
                        <IconTrash2 size={14} />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ProxxPanel>
        </>
      ) : null}

      <ApproveModal
        request={approving}
        ttlOptions={ttlOptions}
        defaultTtl={status?.defaultTtlHours ?? 8}
        modelOptions={status?.availableModels ?? []}
        saving={saving}
        onClose={() => setApproving(null)}
        onApprove={(ttlHours, models) => {
          const request = approving;
          if (!request) return;
          void run(
            () => proxxDeviceApi.approve(request.userCode, ttlHours, models),
            'proxx.device.approved'
          ).then((ok) => ok && setApproving(null));
        }}
      />
      <EditModelsModal
        token={editing}
        modelOptions={status?.availableModels ?? []}
        saving={saving}
        onClose={() => setEditing(null)}
        onSave={(models) => {
          const token = editing;
          if (!token) return;
          void run(
            () => proxxDeviceApi.updateModels(token.id, models),
            'proxx.device.models_saved'
          ).then((ok) => ok && setEditing(null));
        }}
      />
    </ProxxPage>
  );
}
