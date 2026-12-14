/**
 * proxx device login API (backend ADR 0009).
 *
 * Another machine runs `curl -fsSL <host>/proxx/login | sh` (or opens /proxx/login) and gets a
 * user code; an admin approves it here and the machine receives a temporary client key that
 * expires on its own, can be limited to some models, and can be revoked.
 *
 * `GET /proxx/device` → `{enabled, default_ttl_hours, max_ttl_hours, requests, tokens, available_models}`
 * `POST /proxx/device/approve` `{user_code, ttl_hours, models?}`, `POST /proxx/device/deny` `{user_code}`
 * `PATCH /proxx/device/tokens/:id` `{models}` (empty = all), `DELETE /proxx/device/tokens/:id`
 * The feature switch is `PUT /config/proxx/device-auth/enabled` with a raw JSON boolean.
 */

import { apiClient } from './client';
import { readBool, readCount, readList, readText } from './proxxShared';
import type { DeviceAuthStatus, DeviceRequest, DeviceToken } from '@/types/proxx';
import { normalizeApiBase } from '@/utils/connection';
import { isRecord } from '@/utils/helpers';

export const DEVICE_AUTH_ENABLED_PATH = '/config/proxx/device-auth/enabled';

/** Lifetimes offered in the approve dialog, in hours. */
export const DEVICE_TTL_CHOICES: readonly number[] = [1, 4, 8, 24, 72, 168, 336, 720];

const readStrings = (value: unknown): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of readList(value)) {
    const text = readText(entry);
    if (text && !seen.has(text.toLowerCase())) {
      seen.add(text.toLowerCase());
      out.push(text);
    }
  }
  return out;
};

function normalizeRequest(raw: unknown): DeviceRequest | null {
  if (!isRecord(raw)) return null;
  const userCode = readText(raw.user_code);
  if (!userCode) return null;
  return {
    userCode,
    name: readText(raw.name),
    clientIp: readText(raw.client_ip),
    userAgent: readText(raw.user_agent),
    createdAt: readText(raw.created_at),
    expiresAt: readText(raw.expires_at),
  };
}

function normalizeToken(raw: unknown): DeviceToken | null {
  if (!isRecord(raw)) return null;
  const id = readText(raw.id);
  if (!id) return null;
  return {
    id,
    name: readText(raw.name),
    usageKey: readText(raw.usage_key),
    models: readStrings(raw.models),
    clientIp: readText(raw.client_ip),
    userAgent: readText(raw.user_agent),
    createdAt: readText(raw.created_at),
    expiresAt: readText(raw.expires_at),
    lastUsedAt: readText(raw.last_used_at) || null,
  };
}

export function normalizeDeviceStatus(raw: unknown): DeviceAuthStatus {
  const data = isRecord(raw) ? raw : {};
  const maxTtlHours = Math.floor(readCount(data.max_ttl_hours)) || 168;
  const defaultTtlHours = Math.min(Math.floor(readCount(data.default_ttl_hours)) || 8, maxTtlHours);
  return {
    enabled: readBool(data.enabled),
    defaultTtlHours,
    maxTtlHours,
    requests: readList(data.requests)
      .map(normalizeRequest)
      .filter((entry): entry is DeviceRequest => entry !== null),
    tokens: readList(data.tokens)
      .map(normalizeToken)
      .filter((entry): entry is DeviceToken => entry !== null),
    availableModels: readStrings(data.available_models),
  };
}

/** Lifetime choices up to the server's maximum, always including its default. */
export function deviceTtlOptions(defaultHours: number, maxHours: number): number[] {
  const options = DEVICE_TTL_CHOICES.filter((hours) => hours <= maxHours);
  if (!options.includes(defaultHours)) options.push(defaultHours);
  return options.sort((a, b) => a - b);
}

/** Splits free text ("a, b c") into model entries and merges them into `current`. */
export function addModelEntries(current: readonly string[], input: string): string[] {
  const next = current.slice();
  const seen = new Set(next.map((model) => model.toLowerCase()));
  for (const part of input.split(/[\s,]+/)) {
    const model = part.trim();
    if (model && !seen.has(model.toLowerCase())) {
      seen.add(model.toLowerCase());
      next.push(model);
    }
  }
  return next;
}

/** Same matching as the backend: case-insensitive, exact or trailing-`*` prefix; empty = all. */
export function deviceModelAllowed(patterns: readonly string[], model: string): boolean {
  if (patterns.length === 0) return true;
  const base = model.trim().toLowerCase();
  return patterns.some((pattern) => {
    const p = pattern.trim().toLowerCase();
    return p.endsWith('*') ? base.startsWith(p.slice(0, -1)) : p === base;
  });
}

/** The command to run on the other machine; sets the exports in the current shell. */
export function deviceLoginCommand(apiBase: string): string {
  return `eval "$(curl -fsSL ${normalizeApiBase(apiBase)}/proxx/login | sh)"`;
}

export const proxxDeviceApi = {
  async getStatus(): Promise<DeviceAuthStatus> {
    return normalizeDeviceStatus(await apiClient.get<unknown>('/proxx/device'));
  },

  async approve(userCode: string, ttlHours: number, models: string[]): Promise<void> {
    const body: Record<string, unknown> = { user_code: userCode, ttl_hours: ttlHours };
    if (models.length > 0) body.models = models;
    await apiClient.post('/proxx/device/approve', body);
  },

  async deny(userCode: string): Promise<void> {
    await apiClient.post('/proxx/device/deny', { user_code: userCode });
  },

  async updateModels(id: string, models: string[]): Promise<void> {
    await apiClient.patch(`/proxx/device/tokens/${encodeURIComponent(id)}`, { models });
  },

  async revoke(id: string): Promise<void> {
    await apiClient.delete(`/proxx/device/tokens/${encodeURIComponent(id)}`);
  },

  async setEnabled(enabled: boolean): Promise<void> {
    await apiClient.put(DEVICE_AUTH_ENABLED_PATH, enabled);
  },
};
