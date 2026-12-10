import type { McpToolName } from "./tools.ts";

export interface ConnectedAgentInfo {
  agentId: string;
  agentName: string;
  clientId: string;
  createdAt: number;
  lastUsedAt: number | null;
}

export interface RelayAuditEntry {
  id: string;
  timestamp: number;
  agentId: string;
  agentName: string;
  tool: McpToolName;
  status: "ok" | "error" | "blocked";
  durationMs: number;
}

export interface LocalAuditEntry {
  id: string;
  timestamp: number;
  agentName: string;
  tool: McpToolName;
  status: "ok" | "error" | "blocked";
  summary: string;
}

export type PlanOperation =
  | {
      type: "create_folder";
      title: string;
      parent_id?: string;
      temp_id?: string;
      reason?: string;
    }
  | {
      type: "move";
      id: string;
      destination_parent_id: string;
      reason?: string;
    }
  | {
      type: "update";
      id: string;
      title?: string;
      url?: string;
      reason?: string;
    }
  | {
      type: "delete";
      id: string;
      reason?: string;
    }
  | {
      type: "merge_folders";
      source_folder_id: string;
      destination_parent_id: string;
      reason?: string;
    };

export interface PlanPreviewItem {
  index: number;
  type: PlanOperation["type"];
  label: string;
  before?: string;
  after?: string;
  destructive: boolean;
  reason?: string;
}

export type PlanStatus = "pending" | "approved" | "rejected" | "applied";

export interface StoredPlan {
  planId: string;
  title: string;
  summary: string;
  agentName: string;
  createdAt: number;
  status: PlanStatus;
  operations: PlanOperation[];
  preview: PlanPreviewItem[];
  counts: {
    createFolder: number;
    move: number;
    update: number;
    delete: number;
    mergeFolders: number;
  };
  appliedBatchId?: string;
  appliedResult?: ApplyPlanResult;
}

export interface ApplyPlanResult {
  batch_id: string;
  plan_id: string;
  applied_operations: number;
  created_folders: number;
  moved: number;
  updated: number;
  deleted: number;
  merged_folders: number;
  undo_available: boolean;
}

// Extension -> Relay WebSocket messages
export type ExtensionToRelayMessage =
  | {
      type: "hello";
      deviceId: string;
      deviceSecret: string;
      extensionVersion: string;
    }
  | {
      type: "ping";
      ts: number;
    }
  | {
      type: "request_pairing_code";
    }
  | {
      type: "revoke_agent";
      agentId: string;
    }
  | {
      type: "rpc_response";
      requestId: string;
      ok: true;
      result: unknown;
    }
  | {
      type: "rpc_response";
      requestId: string;
      ok: false;
      error: {
        code: string;
        message: string;
      };
    };

// Relay -> Extension WebSocket messages
export type RelayToExtensionMessage =
  | {
      type: "hello_ack";
      deviceId: string;
      connectedAgents: ConnectedAgentInfo[];
      pairingCode?: {
        code: string;
        expiresAt: number;
      } | null;
    }
  | {
      type: "pong";
      ts: number;
    }
  | {
      type: "pairing_code";
      code: string;
      expiresAt: number;
    }
  | {
      type: "agents_updated";
      connectedAgents: ConnectedAgentInfo[];
    }
  | {
      type: "rpc_request";
      requestId: string;
      tool: McpToolName;
      args: Record<string, unknown>;
      agentId: string;
      agentName: string;
    }
  | {
      type: "error";
      code: string;
      message: string;
    };
