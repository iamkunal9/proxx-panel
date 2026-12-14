import { describe, expect, test } from 'bun:test';
import {
  addModelEntries,
  deviceLoginCommand,
  deviceModelAllowed,
  deviceTtlOptions,
  normalizeDeviceStatus,
} from '../src/services/api/proxxDevice';
import { formatAgo, formatHours, formatRemaining } from '../src/features/deviceAuth/logic';

const t = ((key: string, options?: { count?: number; time?: string }) =>
  `${key}:${options?.count ?? options?.time ?? ''}`) as unknown as Parameters<
  typeof formatHours
>[1];

describe('proxx device login API', () => {
  test('normalizes the status payload and drops malformed entries', () => {
    const status = normalizeDeviceStatus({
      enabled: true,
      default_ttl_hours: 8,
      max_ttl_hours: 72,
      requests: [
        {
          user_code: 'KXQP-MTVZ',
          name: 'work laptop',
          client_ip: '1.2.3.4',
          user_agent: 'curl/8',
          created_at: '2026-12-15T10:00:00Z',
          expires_at: '2026-12-15T10:10:00Z',
        },
        { name: 'no code' },
        'junk',
      ],
      tokens: [
        {
          id: 'abc123',
          name: 'laptop',
          usage_key: 'sk-p...ab12#ff00aa',
          models: ['claude-*', 'auto', 'Auto', ''],
          expires_at: '2026-12-15T18:00:00Z',
        },
        { name: 'no id' },
      ],
      available_models: ['auto', 'model-a', 'model-a'],
    });
    expect(status.enabled).toBe(true);
    expect(status.maxTtlHours).toBe(72);
    expect(status.requests).toHaveLength(1);
    expect(status.requests[0]).toMatchObject({ userCode: 'KXQP-MTVZ', clientIp: '1.2.3.4' });
    expect(status.tokens).toHaveLength(1);
    expect(status.tokens[0].models).toEqual(['claude-*', 'auto']);
    expect(status.tokens[0].lastUsedAt).toBeNull();
    expect(status.availableModels).toEqual(['auto', 'model-a']);
  });

  test('falls back to defaults and clamps the default lifetime', () => {
    const status = normalizeDeviceStatus({ default_ttl_hours: 500, max_ttl_hours: 24 });
    expect(status.enabled).toBe(false);
    expect(status.defaultTtlHours).toBe(24);
    expect(normalizeDeviceStatus(null)).toMatchObject({ defaultTtlHours: 8, maxTtlHours: 168 });
  });

  test('lifetime options stay under the maximum and include the default', () => {
    expect(deviceTtlOptions(8, 24)).toEqual([1, 4, 8, 24]);
    expect(deviceTtlOptions(12, 24)).toEqual([1, 4, 8, 12, 24]);
  });

  test('model entries split on commas and spaces without duplicates', () => {
    expect(addModelEntries(['a'], 'b, c  A,,d')).toEqual(['a', 'b', 'c', 'd']);
  });

  test('model matching mirrors the backend', () => {
    expect(deviceModelAllowed([], 'anything')).toBe(true);
    expect(deviceModelAllowed(['claude-*'], 'Claude-Opus-5-5')).toBe(true);
    expect(deviceModelAllowed(['model-a'], 'model-b')).toBe(false);
  });

  test('login command uses the connection base', () => {
    expect(deviceLoginCommand('https://ai.example.com/v8/management/')).toBe(
      'eval "$(curl -fsSL https://ai.example.com/proxx/login | sh)"'
    );
  });
});

describe('proxx device login formatting', () => {
  const now = Date.parse('2026-12-15T10:00:00Z');
  test('lifetimes use days only for whole days', () => {
    expect(formatHours(8, t)).toBe('proxx.device.hours:8');
    expect(formatHours(72, t)).toBe('proxx.device.days:3');
    expect(formatHours(36, t)).toBe('proxx.device.hours:36');
  });
  test('remaining and elapsed labels pick a unit', () => {
    expect(formatRemaining('2026-12-15T10:30:00Z', now, t)).toBe('proxx.device.remaining_min:30');
    expect(formatRemaining('2026-12-15T18:00:00Z', now, t)).toBe('proxx.device.remaining_hours:8');
    expect(formatRemaining('2026-12-20T10:00:00Z', now, t)).toBe('proxx.device.remaining_days:5');
    expect(formatAgo(null, now, t)).toBe('proxx.device.never_used:');
    expect(formatAgo('2026-12-15T09:59:40Z', now, t)).toBe('proxx.device.just_now:');
    expect(formatAgo('2026-12-15T09:45:00Z', now, t)).toBe('proxx.device.ago_min:15');
    expect(formatRemaining('bad', now, t)).toBe('—');
  });
});
