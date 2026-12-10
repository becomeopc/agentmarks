import type {
  ApplyPlanResult,
  ConnectedAgentInfo,
  LocalAuditEntry,
  StoredPlan,
} from "@agentmarks/protocol";

export type ConnectionStatus = "connected" | "connecting" | "disconnected" | "error";

export interface PairingCodeState {
  code: string;
  expiresAt: number;
}

export interface DeviceCredentials {
  deviceId: string;
  deviceSecret: string;
  relayBaseUrl: string;
}

export interface SnapshotNode {
  id: string;
  parentId: string;
  index: number;
  title: string;
  url?: string;
  isFolder: boolean;
}

export interface UndoBatch {
  batchId: string;
  planId: string;
  planTitle: string;
  appliedAt: number;
  appliedOperations: number;
  snapshot: SnapshotNode[];
  createdIds: string[];
  undone: boolean;
}

export interface LastBatchSummary {
  batch_id: string;
  plan_id: string;
  plan_title: string;
  applied_at: number;
  applied_operations: number;
}

export interface FolderSummaryItem {
  id: string;
  parentId: string;
  title: string;
  path: string;
  depth: number;
  bookmarkCount: number;
  isPrivate: boolean;
  inheritedPrivate: boolean;
  isRoot: boolean;
}

export interface ExtensionStats {
  visibleBookmarks: number;
  visibleFolders: number;
  privateFolders: number;
  pendingPlans: number;
}

export interface ExtensionUiState {
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  deviceId: string | null;
  relayBaseUrl: string;
  mcpUrl: string;
  pairingCode: PairingCodeState | null;
  connectedAgents: ConnectedAgentInfo[];
  privateFolderIds: string[];
  folders: FolderSummaryItem[];
  pendingPlans: StoredPlan[];
  recentPlans: StoredPlan[];
  auditLog: LocalAuditEntry[];
  stats: ExtensionStats;
  undoAvailable: boolean;
  lastBatch: LastBatchSummary | null;
}

export type SidePanelRequest =
  | { type: "get_state" }
  | { type: "refresh_pairing_code" }
  | { type: "revoke_agent"; agentId: string }
  | { type: "toggle_private_folder"; folderId: string; isPrivate?: boolean }
  | { type: "approve_plan"; planId: string }
  | { type: "approve_and_apply_plan"; planId: string }
  | { type: "reject_plan"; planId: string }
  | { type: "undo_last_batch"; batchId?: string }
  | { type: "export_html_download" }
  | { type: "set_relay_url"; relayBaseUrl: string }
  | { type: "reconnect" };

export type SidePanelResponse =
  | {
      ok: true;
      state: ExtensionUiState;
      data?: {
        plan?: StoredPlan;
        applyResult?: ApplyPlanResult;
        undoResult?: {
          batch_id: string;
          plan_id: string;
          restored_items: number;
          removed_created_folders: number;
          status: "undone";
        };
        exportHtml?: {
          filename: string;
          bookmark_count: number;
          folder_count: number;
          html: string;
        };
      };
    }
  | {
      ok: false;
      code: string;
      message: string;
      state?: ExtensionUiState;
    };

export interface BackgroundBroadcast {
  type: "state_updated";
  state: ExtensionUiState;
}
