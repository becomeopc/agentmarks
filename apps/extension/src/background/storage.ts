import {
  AGENTMARKS_PUBLIC_BASE_URL,
  type ConnectedAgentInfo,
  type LocalAuditEntry,
  type StoredPlan,
} from "@agentmarks/protocol";
import type {
  ConnectionStatus,
  DeviceCredentials,
  PairingCodeState,
  UndoBatch,
} from "../shared/types.ts";

export const MAX_STORED_PLANS = 50;
export const MAX_AUDIT_ENTRIES = 200;
export const MAX_UNDO_BATCHES = 10;

export interface EngineStateStore {
  getPrivateFolderIds(): Promise<string[]>;
  setPrivateFolderIds(ids: string[]): Promise<void>;
  getPlans(): Promise<StoredPlan[]>;
  savePlans(plans: StoredPlan[]): Promise<void>;
  getAuditLog(): Promise<LocalAuditEntry[]>;
  appendAuditEntry(entry: LocalAuditEntry): Promise<void>;
  getUndoBatches(): Promise<UndoBatch[]>;
  saveUndoBatches(batches: UndoBatch[]): Promise<void>;
}

export interface RuntimeSessionState {
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  pairingCode: PairingCodeState | null;
  connectedAgents: ConnectedAgentInfo[];
}

export interface ExtensionStateStore extends EngineStateStore {
  getRelayBaseUrl(): Promise<string>;
  setRelayBaseUrl(url: string): Promise<void>;
  getDeviceCredentials(relayBaseUrl: string): Promise<DeviceCredentials | null>;
  setDeviceCredentials(creds: DeviceCredentials): Promise<void>;
  clearDeviceCredentials(relayBaseUrl?: string): Promise<void>;
  getSessionState(): Promise<RuntimeSessionState>;
  patchSessionState(patch: Partial<RuntimeSessionState>): Promise<RuntimeSessionState>;
}

const LOCAL_KEYS = {
  relayBaseUrl: "agentmarks:relayBaseUrl",
  deviceCredentialsByRelay: "agentmarks:deviceCredentialsByRelay",
  privateFolderIds: "agentmarks:privateFolderIds",
  plans: "agentmarks:plans",
  auditLog: "agentmarks:auditLog",
  undoBatches: "agentmarks:undoBatches",
} as const;

const SESSION_KEY = "agentmarks:sessionState";

const DEFAULT_SESSION_STATE: RuntimeSessionState = {
  connectionStatus: "disconnected",
  connectionError: null,
  pairingCode: null,
  connectedAgents: [],
};

export function normalizeRelayBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return AGENTMARKS_PUBLIC_BASE_URL;
  return trimmed;
}

export class ChromeStateStore implements ExtensionStateStore {
  private getSessionArea(): chrome.storage.StorageArea {
    return chrome.storage.session ?? chrome.storage.local;
  }

  async getRelayBaseUrl(): Promise<string> {
    const result = await chrome.storage.local.get(LOCAL_KEYS.relayBaseUrl);
    const saved = result[LOCAL_KEYS.relayBaseUrl];
    if (typeof saved === "string" && saved.trim().length > 0) {
      return normalizeRelayBaseUrl(saved);
    }
    return AGENTMARKS_PUBLIC_BASE_URL;
  }

  async setRelayBaseUrl(url: string): Promise<void> {
    await chrome.storage.local.set({
      [LOCAL_KEYS.relayBaseUrl]: normalizeRelayBaseUrl(url),
    });
  }

  async getDeviceCredentials(relayBaseUrl: string): Promise<DeviceCredentials | null> {
    const normalized = normalizeRelayBaseUrl(relayBaseUrl);
    const result = await chrome.storage.local.get(LOCAL_KEYS.deviceCredentialsByRelay);
    const map = result[LOCAL_KEYS.deviceCredentialsByRelay] as
      | Record<string, DeviceCredentials>
      | undefined;
    const creds = map?.[normalized];
    if (creds && creds.deviceId && creds.deviceSecret) {
      return creds;
    }
    return null;
  }

  async setDeviceCredentials(creds: DeviceCredentials): Promise<void> {
    const normalized = normalizeRelayBaseUrl(creds.relayBaseUrl);
    const result = await chrome.storage.local.get(LOCAL_KEYS.deviceCredentialsByRelay);
    const map =
      (result[LOCAL_KEYS.deviceCredentialsByRelay] as
        | Record<string, DeviceCredentials>
        | undefined) ?? {};
    map[normalized] = { ...creds, relayBaseUrl: normalized };
    await chrome.storage.local.set({
      [LOCAL_KEYS.deviceCredentialsByRelay]: map,
    });
  }

  async clearDeviceCredentials(relayBaseUrl?: string): Promise<void> {
    if (!relayBaseUrl) {
      await chrome.storage.local.remove(LOCAL_KEYS.deviceCredentialsByRelay);
      return;
    }
    const normalized = normalizeRelayBaseUrl(relayBaseUrl);
    const result = await chrome.storage.local.get(LOCAL_KEYS.deviceCredentialsByRelay);
    const map =
      (result[LOCAL_KEYS.deviceCredentialsByRelay] as
        | Record<string, DeviceCredentials>
        | undefined) ?? {};
    delete map[normalized];
    await chrome.storage.local.set({
      [LOCAL_KEYS.deviceCredentialsByRelay]: map,
    });
  }

  async getPrivateFolderIds(): Promise<string[]> {
    const result = await chrome.storage.local.get(LOCAL_KEYS.privateFolderIds);
    const ids = result[LOCAL_KEYS.privateFolderIds];
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
  }

  async setPrivateFolderIds(ids: string[]): Promise<void> {
    const unique = Array.from(new Set(ids));
    await chrome.storage.local.set({ [LOCAL_KEYS.privateFolderIds]: unique });
  }

  async getPlans(): Promise<StoredPlan[]> {
    const result = await chrome.storage.local.get(LOCAL_KEYS.plans);
    const plans = result[LOCAL_KEYS.plans];
    return Array.isArray(plans) ? (plans as StoredPlan[]) : [];
  }

  async savePlans(plans: StoredPlan[]): Promise<void> {
    await chrome.storage.local.set({
      [LOCAL_KEYS.plans]: plans.slice(0, MAX_STORED_PLANS),
    });
  }

  async getAuditLog(): Promise<LocalAuditEntry[]> {
    const result = await chrome.storage.local.get(LOCAL_KEYS.auditLog);
    const entries = result[LOCAL_KEYS.auditLog];
    return Array.isArray(entries) ? (entries as LocalAuditEntry[]) : [];
  }

  async appendAuditEntry(entry: LocalAuditEntry): Promise<void> {
    const existing = await this.getAuditLog();
    const next = [entry, ...existing].slice(0, MAX_AUDIT_ENTRIES);
    await chrome.storage.local.set({ [LOCAL_KEYS.auditLog]: next });
  }

  async getUndoBatches(): Promise<UndoBatch[]> {
    const result = await chrome.storage.local.get(LOCAL_KEYS.undoBatches);
    const batches = result[LOCAL_KEYS.undoBatches];
    return Array.isArray(batches) ? (batches as UndoBatch[]) : [];
  }

  async saveUndoBatches(batches: UndoBatch[]): Promise<void> {
    await chrome.storage.local.set({
      [LOCAL_KEYS.undoBatches]: batches.slice(0, MAX_UNDO_BATCHES),
    });
  }

  async getSessionState(): Promise<RuntimeSessionState> {
    const area = this.getSessionArea();
    const result = await area.get(SESSION_KEY);
    const raw = result[SESSION_KEY] as Partial<RuntimeSessionState> | undefined;
    return {
      ...DEFAULT_SESSION_STATE,
      ...(raw ?? {}),
      connectedAgents: Array.isArray(raw?.connectedAgents) ? raw.connectedAgents : [],
    };
  }

  async patchSessionState(patch: Partial<RuntimeSessionState>): Promise<RuntimeSessionState> {
    const current = await this.getSessionState();
    const next: RuntimeSessionState = {
      ...current,
      ...patch,
    };
    const area = this.getSessionArea();
    await area.set({ [SESSION_KEY]: next });
    return next;
  }
}
