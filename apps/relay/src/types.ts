import type { ConnectedAgentInfo, McpToolName, RelayAuditEntry } from "@agentmarks/protocol";

export interface RelayEnv {
  ASSETS?: Fetcher;
  PAIRING_REGISTRY: DurableObjectNamespace;
  DEVICE_SESSION: DurableObjectNamespace;
}

export type SqlValue = ArrayBuffer | string | number | null;

export interface SqlCursorLike<T extends Record<string, SqlValue> = Record<string, SqlValue>> {
  toArray(): T[];
}

export interface SqlStorageLike {
  exec<T extends Record<string, SqlValue> = Record<string, SqlValue>>(
    query: string,
    ...bindings: unknown[]
  ): SqlCursorLike<T>;
}

export interface RegisteredOAuthClient {
  clientId: string;
  clientName: string;
  redirectUris: string[];
  createdAt: number;
}

export interface AuthCodeRecord {
  deviceId: string;
  clientId: string;
  clientName: string;
  redirectUri: string;
  codeChallenge: string;
  scope: string;
  expiresAt: number;
}

export interface AuthorizedAgentTokens {
  agentId: string;
  agentName: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  scope: string;
}

export interface VerifiedAccessToken {
  valid: true;
  agentId: string;
  agentName: string;
  clientId: string;
  scope: string;
}

export interface InvalidAccessToken {
  valid: false;
  reason: "INVALID" | "EXPIRED" | "REVOKED";
}

export type AccessTokenVerification = VerifiedAccessToken | InvalidAccessToken;

export interface DeviceRpcResult {
  ok: true;
  result: unknown;
  durationMs: number;
}

export interface DeviceRpcError {
  ok: false;
  code: string;
  message: string;
  durationMs: number;
  status?: "error" | "blocked";
}

export type DeviceRpcOutcome = DeviceRpcResult | DeviceRpcError;

export interface DeviceSessionStateSnapshot {
  deviceId: string | null;
  connected: boolean;
  connectedAgents: ConnectedAgentInfo[];
  auditLog: RelayAuditEntry[];
}

export interface AuditRecordInput {
  agentId: string;
  agentName: string;
  tool: McpToolName;
  status: "ok" | "error" | "blocked";
  durationMs: number;
}
