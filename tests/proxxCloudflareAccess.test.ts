import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from 'bun:test';
import axios from 'axios';
import { apiClient } from '@/services/api/client';
import {
  SESSION_PROBE_HEADER,
  SSO_HINT_KEY,
  cloudflareAccessLogoutUrl,
  readAccessEmail,
} from '@/services/api/proxxSession';
import { useAuthStore } from '@/stores/useAuthStore';
import { useConfigStore } from '@/stores/useConfigStore';

const spies: Array<{ mockRestore(): void }> = [];
const originalFetchConfig = useConfigStore.getState().fetchConfig;
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const memory = new Map<string, string>();
const assigned: string[] = [];

beforeAll(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => memory.set(key, value),
      removeItem: (key: string) => memory.delete(key),
    },
  });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      location: {
        host: 'proxx.example.com',
        protocol: 'https:',
        origin: 'https://proxx.example.com',
        pathname: '/management.html',
        assign: (url: string) => assigned.push(url),
      },
      addEventListener: () => {},
    },
  });
});
afterAll(() => {
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
  else Reflect.deleteProperty(globalThis, 'localStorage');
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else Reflect.deleteProperty(globalThis, 'window');
});
beforeEach(() => {
  memory.clear();
  assigned.length = 0;
});
afterEach(() => {
  spies.splice(0).forEach((spy) => spy.mockRestore());
  useConfigStore.setState({ fetchConfig: originalFetchConfig });
  apiClient.setConfig({ apiBase: '', managementKey: '' });
  useAuthStore.setState({
    isAuthenticated: false,
    connectionStatus: 'disconnected',
    apiBase: '',
    managementKey: '',
    ssoEmail: null,
  });
});

describe('Cloudflare Access session probe', () => {
  test('reads only a cloudflare-access session with an email', () => {
    expect(readAccessEmail({ method: 'cloudflare-access', email: ' a@b.c ' })).toBe('a@b.c');
    expect(readAccessEmail({ method: 'key' })).toBeNull();
    expect(readAccessEmail({ method: 'cloudflare-access', email: '' })).toBeNull();
    expect(readAccessEmail('nope')).toBeNull();
  });

  test('logs out of Access only on the same origin', () => {
    expect(cloudflareAccessLogoutUrl('https://proxx.example.com')).toBe(
      'https://proxx.example.com/cdn-cgi/access/logout'
    );
    expect(cloudflareAccessLogoutUrl('https://other.example.com')).toBeNull();
  });

  test('signs in without a key when the backend reports an Access login', async () => {
    const get = spyOn(axios, 'get').mockResolvedValue({
      data: { method: 'cloudflare-access', email: 'kunal@example.com' },
    } as never);
    spies.push(get);
    const fetchConfig = spyOn(useConfigStore.getState(), 'fetchConfig').mockResolvedValue(
      {} as never
    );
    spies.push(fetchConfig);
    useConfigStore.setState({ fetchConfig });

    const ok = await useAuthStore.getState().loginWithCloudflareAccess('https://proxx.example.com');

    expect(ok).toBe(true);
    const [url, options] = get.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(url).toBe('https://proxx.example.com/v8/management/proxx/session');
    expect(options.headers[SESSION_PROBE_HEADER]).toBe('1');
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.managementKey).toBe('');
    expect(state.ssoEmail).toBe('kunal@example.com');
    expect(memory.get(SSO_HINT_KEY)).toBe('1');
    expect(useAuthStore.getState().hasRestorableSession()).toBe(true);

    useAuthStore.getState().logout();
    expect(memory.has(SSO_HINT_KEY)).toBe(false);
    expect(assigned).toEqual(['https://proxx.example.com/cdn-cgi/access/logout']);
  });

  test('falls back to the key form when the probe is rejected', async () => {
    memory.set(SSO_HINT_KEY, '1');
    const get = spyOn(axios, 'get').mockRejectedValue({ response: { status: 401 } });
    spies.push(get);

    const ok = await useAuthStore.getState().loginWithCloudflareAccess('https://proxx.example.com');

    expect(ok).toBe(false);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(memory.has(SSO_HINT_KEY)).toBe(false);
  });
});
