import {
  type ApplyPlanResult,
  isAllowedBookmarkUrl,
  isBulkMoveRequest,
  type LocalAuditEntry,
  type McpToolName,
  type PlanOperation,
  type PlanPreviewItem,
  type StoredPlan,
} from "@agentmarks/protocol";
import type {
  FolderSummaryItem,
  LastBatchSummary,
  SnapshotNode,
  UndoBatch,
} from "../shared/types.ts";
import { type EngineStateStore, MAX_STORED_PLANS, MAX_UNDO_BATCHES } from "./storage.ts";

export interface BookmarkNode {
  id: string;
  parentId?: string;
  index?: number;
  title: string;
  url?: string;
  dateAdded?: number;
  children?: BookmarkNode[];
}

export interface BookmarksAdapter {
  getTree(): Promise<BookmarkNode[]>;
  get(id: string): Promise<BookmarkNode | null>;
  getChildren(id: string): Promise<BookmarkNode[]>;
  create(details: {
    parentId?: string;
    index?: number;
    title: string;
    url?: string;
  }): Promise<BookmarkNode>;
  update(id: string, changes: { title?: string; url?: string }): Promise<BookmarkNode>;
  move(id: string, destination: { parentId?: string; index?: number }): Promise<BookmarkNode>;
  remove(id: string): Promise<void>;
  removeTree(id: string): Promise<void>;
}

export class EngineError extends Error {
  readonly code: string;
  readonly auditStatus: "error" | "blocked";

  constructor(code: string, message: string, auditStatus: "error" | "blocked" = "error") {
    super(message);
    this.name = "EngineError";
    this.code = code;
    this.auditStatus = auditStatus;
  }
}

export interface FolderTreeNode {
  id: string;
  title: string;
  parent_id: string | null;
  path: string;
  bookmark_count: number;
  total_bookmark_count: number;
  children: FolderTreeNode[];
}

export interface FlatBookmarkItem {
  id: string;
  title: string;
  url: string;
  parent_id: string;
  folder_path: string;
  date_added: number | null;
}

export interface UndoBatchResult {
  batch_id: string;
  plan_id: string;
  restored_items: number;
  removed_created_folders: number;
  status: "undone";
}

export interface ExportHtmlResult {
  filename: string;
  bookmark_count: number;
  folder_count: number;
  html: string;
}

interface IndexedNode {
  node: BookmarkNode;
  parentId: string | null;
  path: string;
  depth: number;
  isFolder: boolean;
  isPrivate: boolean;
  containsPrivate: boolean;
  isProtectedRoot: boolean;
}

interface TreeIndex {
  roots: BookmarkNode[];
  byId: Map<string, IndexedNode>;
  visibleBookmarks: FlatBookmarkItem[];
  visibleFolderCount: number;
  privateFolderCount: number;
}

const HARD_PROTECTED_ROOT_IDS = new Set(["0", "1", "2"]);

function isFolderNode(node: BookmarkNode): boolean {
  return node.url === undefined;
}

function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function normalizeUrlForDuplicates(
  rawUrl: string,
  options: { ignoreQuery: boolean; ignoreHash: boolean },
): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const protocol = parsed.protocol.toLowerCase();
    const hostname = parsed.hostname.toLowerCase();
    let port = parsed.port;
    if ((protocol === "http:" && port === "80") || (protocol === "https:" && port === "443")) {
      port = "";
    }
    const host = port ? `${hostname}:${port}` : hostname;

    let pathname = parsed.pathname || "";
    pathname = pathname.replace(/\/+$/, "");

    let search = "";
    if (!options.ignoreQuery && parsed.search && parsed.search !== "?") {
      search = parsed.search;
    }

    let hash = "";
    if (!options.ignoreHash && parsed.hash && parsed.hash !== "#") {
      hash = parsed.hash;
    }

    return `${protocol}//${host}${pathname}${search}${hash}`;
  } catch {
    return rawUrl.trim().replace(/\/+$/, "").toLowerCase();
  }
}

export function createChromeBookmarksAdapter(): BookmarksAdapter {
  return {
    async getTree(): Promise<BookmarkNode[]> {
      return await chrome.bookmarks.getTree();
    },
    async get(id: string): Promise<BookmarkNode | null> {
      try {
        const nodes = await chrome.bookmarks.get(id);
        return nodes[0] ?? null;
      } catch {
        return null;
      }
    },
    async getChildren(id: string): Promise<BookmarkNode[]> {
      return await chrome.bookmarks.getChildren(id);
    },
    async create(details): Promise<BookmarkNode> {
      return await chrome.bookmarks.create({
        parentId: details.parentId,
        index: details.index,
        title: details.title,
        url: details.url,
      });
    },
    async update(id, changes): Promise<BookmarkNode> {
      return await chrome.bookmarks.update(id, changes);
    },
    async move(id, destination): Promise<BookmarkNode> {
      return await chrome.bookmarks.move(id, destination);
    },
    async remove(id): Promise<void> {
      await chrome.bookmarks.remove(id);
    },
    async removeTree(id): Promise<void> {
      await chrome.bookmarks.removeTree(id);
    },
  };
}

export class BookmarksEngine {
  private readonly adapter: BookmarksAdapter;
  private readonly store: EngineStateStore;
  private readonly now: () => number;
  private readonly applyingPlanIds = new Set<string>();

  constructor(
    adapter: BookmarksAdapter,
    store: EngineStateStore,
    options?: { now?: () => number },
  ) {
    this.adapter = adapter;
    this.store = store;
    this.now = options?.now ?? (() => Date.now());
  }

  private async buildIndex(): Promise<TreeIndex> {
    const [tree, privateIds] = await Promise.all([
      this.adapter.getTree(),
      this.store.getPrivateFolderIds(),
    ]);
    const privateSet = new Set(privateIds);
    const byId = new Map<string, IndexedNode>();
    const visibleBookmarks: FlatBookmarkItem[] = [];
    let visibleFolderCount = 0;
    let privateFolderCount = 0;

    const walk = (
      node: BookmarkNode,
      parentId: string | null,
      parentPath: string,
      depth: number,
      ancestorPrivate: boolean,
    ): boolean => {
      const isFolder = isFolderNode(node);
      const isRootZero = node.id === "0" || parentId === null;
      const isProtectedRoot =
        HARD_PROTECTED_ROOT_IDS.has(node.id) || parentId === "0" || isRootZero;
      const isDirectlyPrivate = isFolder && !isRootZero && privateSet.has(node.id);
      const isPrivate = ancestorPrivate || isDirectlyPrivate;

      const label = node.title?.trim() || (isRootZero ? "" : "Untitled");
      const path = isRootZero ? "" : parentPath ? `${parentPath} / ${label}` : label;

      const indexed: IndexedNode = {
        node,
        parentId,
        path,
        depth,
        isFolder,
        isPrivate,
        containsPrivate: isPrivate,
        isProtectedRoot,
      };
      byId.set(node.id, indexed);

      if (!isRootZero) {
        if (isFolder) {
          if (isPrivate) {
            if (isDirectlyPrivate) {
              privateFolderCount += 1;
            }
          } else {
            visibleFolderCount += 1;
          }
        } else if (!isPrivate && node.url) {
          visibleBookmarks.push({
            id: node.id,
            title: node.title,
            url: node.url,
            parent_id: parentId ?? "",
            folder_path: parentPath,
            date_added: typeof node.dateAdded === "number" ? node.dateAdded : null,
          });
        }
      }

      let hasPrivateChild = false;
      if (node.children) {
        for (const child of node.children) {
          if (walk(child, node.id, path, depth + 1, isPrivate)) {
            hasPrivateChild = true;
          }
        }
      }
      indexed.containsPrivate = isPrivate || hasPrivateChild;
      return indexed.containsPrivate;
    };

    for (const root of tree) {
      walk(root, root.parentId ?? null, "", 0, false);
    }

    return {
      roots: tree,
      byId,
      visibleBookmarks,
      visibleFolderCount,
      privateFolderCount,
    };
  }

  private assertNotPrivate(entry: IndexedNode | undefined): asserts entry is IndexedNode {
    if (!entry) {
      throw new EngineError("NOT_FOUND", "Bookmark or folder was not found.");
    }
    if (entry.isPrivate) {
      // Never leak the title or path of a private folder.
      throw new EngineError(
        "PRIVATE_FOLDER_HIDDEN",
        "Target folder or item is marked private and hidden from agents.",
        "blocked",
      );
    }
  }

  private isDescendant(
    index: TreeIndex,
    potentialDescendantId: string,
    ancestorId: string,
  ): boolean {
    let cursor = index.byId.get(potentialDescendantId);
    while (cursor && cursor.parentId) {
      if (cursor.parentId === ancestorId) return true;
      cursor = index.byId.get(cursor.parentId);
    }
    return false;
  }

  private resolveDefaultParentId(index: TreeIndex): string {
    for (const candidate of ["1", "2"]) {
      const entry = index.byId.get(candidate);
      if (entry && entry.isFolder && !entry.isPrivate) {
        return candidate;
      }
    }
    const rootZero = index.byId.get("0");
    const children = rootZero?.node.children ?? [];
    for (const child of children) {
      const entry = index.byId.get(child.id);
      if (entry && entry.isFolder && !entry.isPrivate) {
        return child.id;
      }
    }
    throw new EngineError(
      "PRIVATE_FOLDER_HIDDEN",
      "No visible destination bookmark folder is available.",
      "blocked",
    );
  }

  private resolveWriteParent(index: TreeIndex, parentIdRaw: unknown): IndexedNode {
    const parentId =
      typeof parentIdRaw === "string" && parentIdRaw.trim().length > 0
        ? parentIdRaw.trim()
        : this.resolveDefaultParentId(index);

    if (parentId === "0") {
      throw new EngineError(
        "PROTECTED_FOLDER",
        "Cannot create or move items directly under Chrome's root node.",
        "blocked",
      );
    }

    const parent = index.byId.get(parentId);
    this.assertNotPrivate(parent);
    if (!parent.isFolder) {
      throw new EngineError("INVALID_ARGUMENT", `Parent "${parentId}" is not a folder.`);
    }
    return parent;
  }

  private async logAudit(
    agentName: string,
    tool: McpToolName,
    status: "ok" | "error" | "blocked",
    summary: string,
  ): Promise<void> {
    const entry: LocalAuditEntry = {
      id: generateId("aud"),
      timestamp: this.now(),
      agentName,
      tool,
      status,
      summary,
    };
    await this.store.appendAuditEntry(entry);
  }

  private getActiveUndoBatch(batches: UndoBatch[]): UndoBatch | null {
    return batches.find((b) => !b.undone) ?? null;
  }

  private toLastBatchSummary(batch: UndoBatch | null): LastBatchSummary | null {
    if (!batch) return null;
    return {
      batch_id: batch.batchId,
      plan_id: batch.planId,
      plan_title: batch.planTitle,
      applied_at: batch.appliedAt,
      applied_operations: batch.appliedOperations,
    };
  }

  async executeTool(
    tool: McpToolName,
    args: Record<string, unknown> = {},
    agentName = "AI Agent",
  ): Promise<unknown> {
    try {
      switch (tool) {
        case "bookmarks_status": {
          const result = await this.bookmarksStatus();
          await this.logAudit(
            agentName,
            tool,
            "ok",
            `Checked status (${result.visible_bookmarks} bookmarks, ${result.visible_folders} folders)`,
          );
          return result;
        }
        case "list_folders": {
          const result = await this.listFolders(args);
          await this.logAudit(
            agentName,
            tool,
            "ok",
            `Listed ${result.total_folders} visible folder${result.total_folders === 1 ? "" : "s"}`,
          );
          return result;
        }
        case "list_bookmarks": {
          const result = await this.listBookmarks(args);
          await this.logAudit(
            agentName,
            tool,
            "ok",
            `Listed ${result.bookmarks.length} of ${result.total} bookmark${result.total === 1 ? "" : "s"}`,
          );
          return result;
        }
        case "search_bookmarks": {
          const result = await this.searchBookmarks(args);
          await this.logAudit(
            agentName,
            tool,
            "ok",
            `Searched "${result.query}" (${result.total} match${result.total === 1 ? "" : "es"})`,
          );
          return result;
        }
        case "find_duplicates": {
          const result = await this.findDuplicates(args);
          await this.logAudit(
            agentName,
            tool,
            "ok",
            `Scanned duplicates (${result.total_groups} group${result.total_groups === 1 ? "" : "s"})`,
          );
          return result;
        }
        case "create_bookmark": {
          const result = await this.createBookmark(args);
          await this.logAudit(
            agentName,
            tool,
            "ok",
            `Created bookmark "${result.title}" in ${result.folder_path}`,
          );
          return result;
        }
        case "create_folder": {
          const result = await this.createFolder(args);
          await this.logAudit(agentName, tool, "ok", `Created folder "${result.title}"`);
          return result;
        }
        case "update_bookmark": {
          const result = await this.updateBookmark(args);
          await this.logAudit(agentName, tool, "ok", `Updated "${result.title}"`);
          return result;
        }
        case "move_bookmarks": {
          const result = await this.moveBookmarks(args);
          await this.logAudit(
            agentName,
            tool,
            "ok",
            `Moved "${result.title}" to ${result.folder_path}`,
          );
          return result;
        }
        case "propose_plan": {
          const result = await this.proposePlan(args, agentName);
          await this.logAudit(
            agentName,
            tool,
            "ok",
            `Proposed plan "${result.title}" (${result.preview.length} ops, awaiting approval)`,
          );
          return result;
        }
        case "apply_plan": {
          const result = await this.applyPlan(args, agentName);
          await this.logAudit(
            agentName,
            tool,
            "ok",
            `Applied plan ${result.plan_id} (${result.applied_operations} ops)`,
          );
          return result;
        }
        case "undo_last_batch": {
          const result = await this.undoLastBatch(args);
          await this.logAudit(
            agentName,
            tool,
            "ok",
            `Undid batch ${result.batch_id} (restored ${result.restored_items} items)`,
          );
          return result;
        }
        case "export_html": {
          const result = await this.exportHtml();
          await this.logAudit(
            agentName,
            tool,
            "ok",
            `Exported ${result.bookmark_count} bookmarks as HTML`,
          );
          return result;
        }
        default: {
          throw new EngineError("UNKNOWN_TOOL", `Unsupported tool: ${String(tool)}`);
        }
      }
    } catch (err) {
      if (err instanceof EngineError) {
        await this.logAudit(agentName, tool, err.auditStatus, err.message);
        throw err;
      }
      const message = err instanceof Error ? err.message : "Unexpected bookmark engine error";
      await this.logAudit(agentName, tool, "error", message);
      throw new EngineError("INTERNAL_ERROR", message, "error");
    }
  }

  // 1. bookmarks_status
  async bookmarksStatus() {
    const [index, plans, batches] = await Promise.all([
      this.buildIndex(),
      this.store.getPlans(),
      this.store.getUndoBatches(),
    ]);
    const pendingPlans = plans.filter((p) => p.status === "pending").length;
    const activeBatch = this.getActiveUndoBatch(batches);

    return {
      online: true,
      visible_bookmarks: index.visibleBookmarks.length,
      visible_folders: index.visibleFolderCount,
      private_folders: index.privateFolderCount,
      pending_plans: pendingPlans,
      undo_available: activeBatch !== null,
      last_batch: this.toLastBatchSummary(activeBatch),
    };
  }

  // 2. list_folders
  async listFolders(args: Record<string, unknown>) {
    const index = await this.buildIndex();
    const parentId =
      typeof args.parent_id === "string" && args.parent_id.trim() ? args.parent_id.trim() : null;

    let totalFolders = 0;

    const buildFolderNode = (node: BookmarkNode): FolderTreeNode | null => {
      const entry = index.byId.get(node.id);
      if (!entry || !entry.isFolder || entry.isPrivate) return null;

      let directBookmarks = 0;
      let nestedBookmarks = 0;
      const childFolders: FolderTreeNode[] = [];

      for (const child of node.children ?? []) {
        const childEntry = index.byId.get(child.id);
        if (!childEntry || childEntry.isPrivate) continue;
        if (childEntry.isFolder) {
          const built = buildFolderNode(child);
          if (built) {
            childFolders.push(built);
            nestedBookmarks += built.total_bookmark_count;
          }
        } else {
          directBookmarks += 1;
        }
      }

      totalFolders += 1;
      return {
        id: node.id,
        title: node.title,
        parent_id: entry.parentId,
        path: entry.path,
        bookmark_count: directBookmarks,
        total_bookmark_count: directBookmarks + nestedBookmarks,
        children: childFolders,
      };
    };

    if (parentId) {
      if (parentId === "0") {
        const rootZero = index.byId.get("0");
        const folders: FolderTreeNode[] = [];
        for (const child of rootZero?.node.children ?? []) {
          const built = buildFolderNode(child);
          if (built) folders.push(built);
        }
        return { folders, total_folders: totalFolders };
      }

      const target = index.byId.get(parentId);
      this.assertNotPrivate(target);
      if (!target.isFolder) {
        throw new EngineError("INVALID_ARGUMENT", `Node "${parentId}" is not a folder.`);
      }
      const subtree = buildFolderNode(target.node);
      return {
        folders: subtree ? [subtree] : [],
        total_folders: totalFolders,
      };
    }

    const rootZero =
      index.byId.get("0") ?? (index.roots[0] ? index.byId.get(index.roots[0].id) : undefined);
    const folders: FolderTreeNode[] = [];
    for (const child of rootZero?.node.children ?? []) {
      const built = buildFolderNode(child);
      if (built) folders.push(built);
    }

    return {
      folders,
      total_folders: totalFolders,
    };
  }

  // 3. list_bookmarks
  async listBookmarks(args: Record<string, unknown>) {
    const index = await this.buildIndex();
    const folderId =
      typeof args.folder_id === "string" && args.folder_id.trim() ? args.folder_id.trim() : null;
    const recursive = typeof args.recursive === "boolean" ? args.recursive : true;
    const rawLimit =
      typeof args.limit === "number" && Number.isFinite(args.limit) ? Math.floor(args.limit) : 200;
    const limit = Math.max(1, Math.min(500, rawLimit));
    const rawOffset =
      typeof args.offset === "number" && Number.isFinite(args.offset) ? Math.floor(args.offset) : 0;
    const offset = Math.max(0, rawOffset);

    let items: FlatBookmarkItem[] = [];

    if (!folderId || folderId === "0") {
      items = index.visibleBookmarks;
    } else {
      const folderEntry = index.byId.get(folderId);
      this.assertNotPrivate(folderEntry);
      if (!folderEntry.isFolder) {
        throw new EngineError("INVALID_ARGUMENT", `Node "${folderId}" is not a folder.`);
      }

      const collect = (node: BookmarkNode, currentPath: string, depth: number): void => {
        for (const child of node.children ?? []) {
          const childEntry = index.byId.get(child.id);
          if (!childEntry || childEntry.isPrivate) continue;
          if (childEntry.isFolder) {
            if (recursive) {
              collect(child, childEntry.path, depth + 1);
            }
          } else if (child.url) {
            items.push({
              id: child.id,
              title: child.title,
              url: child.url,
              parent_id: node.id,
              folder_path: currentPath,
              date_added: typeof child.dateAdded === "number" ? child.dateAdded : null,
            });
          }
        }
      };

      collect(folderEntry.node, folderEntry.path, 0);
    }

    const total = items.length;
    const page = items.slice(offset, offset + limit);

    return {
      bookmarks: page,
      total,
      limit,
      offset,
      has_more: offset + page.length < total,
    };
  }

  // 4. search_bookmarks
  async searchBookmarks(args: Record<string, unknown>) {
    const query = typeof args.query === "string" ? args.query.trim() : "";
    if (!query) {
      throw new EngineError("INVALID_ARGUMENT", "Search query must be a non-empty string.");
    }
    const rawLimit =
      typeof args.limit === "number" && Number.isFinite(args.limit) ? Math.floor(args.limit) : 50;
    const limit = Math.max(1, Math.min(200, rawLimit));

    const index = await this.buildIndex();
    const needle = query.toLowerCase();

    const matches = index.visibleBookmarks.filter(
      (b) =>
        b.title.toLowerCase().includes(needle) ||
        b.url.toLowerCase().includes(needle) ||
        b.folder_path.toLowerCase().includes(needle),
    );

    return {
      query,
      total: matches.length,
      bookmarks: matches.slice(0, limit),
    };
  }

  // 5. find_duplicates
  async findDuplicates(args: Record<string, unknown>) {
    const ignoreQuery = typeof args.ignore_query === "boolean" ? args.ignore_query : false;
    const ignoreHash = typeof args.ignore_hash === "boolean" ? args.ignore_hash : true;

    const index = await this.buildIndex();
    const groups = new Map<string, FlatBookmarkItem[]>();

    for (const bookmark of index.visibleBookmarks) {
      const normalized = normalizeUrlForDuplicates(bookmark.url, { ignoreQuery, ignoreHash });
      const list = groups.get(normalized);
      if (list) {
        list.push(bookmark);
      } else {
        groups.set(normalized, [bookmark]);
      }
    }

    const duplicateGroups = Array.from(groups.entries())
      .filter(([, list]) => list.length > 1)
      .map(([normalizedUrl, list]) => ({
        normalized_url: normalizedUrl,
        count: list.length,
        bookmarks: list,
      }))
      .sort((a, b) => b.count - a.count || a.normalized_url.localeCompare(b.normalized_url));

    const totalExtraBookmarks = duplicateGroups.reduce((sum, g) => sum + (g.count - 1), 0);

    return {
      duplicate_groups: duplicateGroups,
      total_groups: duplicateGroups.length,
      total_extra_bookmarks: totalExtraBookmarks,
    };
  }

  // 6. create_bookmark
  async createBookmark(args: Record<string, unknown>) {
    const title = typeof args.title === "string" ? args.title.trim() : "";
    const url = typeof args.url === "string" ? args.url.trim() : "";
    if (!title) {
      throw new EngineError("INVALID_ARGUMENT", "Bookmark title is required.");
    }
    if (!url || !isAllowedBookmarkUrl(url)) {
      throw new EngineError(
        "INVALID_URL",
        "Bookmark URL must be a valid http:// or https:// address.",
      );
    }

    const index = await this.buildIndex();
    const parent = this.resolveWriteParent(index, args.parent_id);
    const position =
      typeof args.index === "number" && Number.isInteger(args.index) && args.index >= 0
        ? args.index
        : undefined;

    const created = await this.adapter.create({
      parentId: parent.node.id,
      index: position,
      title,
      url,
    });

    return {
      id: created.id,
      title: created.title,
      url: created.url ?? url,
      parent_id: created.parentId ?? parent.node.id,
      folder_path: parent.path,
      index: created.index ?? position ?? 0,
    };
  }

  // 7. create_folder
  async createFolder(args: Record<string, unknown>) {
    const title = typeof args.title === "string" ? args.title.trim() : "";
    if (!title) {
      throw new EngineError("INVALID_ARGUMENT", "Folder title is required.");
    }

    const index = await this.buildIndex();
    const parent = this.resolveWriteParent(index, args.parent_id);
    const position =
      typeof args.index === "number" && Number.isInteger(args.index) && args.index >= 0
        ? args.index
        : undefined;

    const created = await this.adapter.create({
      parentId: parent.node.id,
      index: position,
      title,
    });

    return {
      id: created.id,
      title: created.title,
      parent_id: created.parentId ?? parent.node.id,
      folder_path: parent.path ? `${parent.path} / ${created.title}` : created.title,
      index: created.index ?? position ?? 0,
    };
  }

  // 8. update_bookmark
  async updateBookmark(args: Record<string, unknown>) {
    const id = typeof args.id === "string" ? args.id.trim() : "";
    const title = typeof args.title === "string" ? args.title.trim() : undefined;
    const url = typeof args.url === "string" ? args.url.trim() : undefined;

    if (!id) {
      throw new EngineError("INVALID_ARGUMENT", "Bookmark or folder id is required.");
    }
    if (title === undefined && url === undefined) {
      throw new EngineError("INVALID_ARGUMENT", "Provide at least one of title or url to update.");
    }
    if (title !== undefined && title.length === 0) {
      throw new EngineError("INVALID_ARGUMENT", "Title cannot be empty.");
    }

    const index = await this.buildIndex();
    const entry = index.byId.get(id);
    this.assertNotPrivate(entry);

    if (entry.isProtectedRoot) {
      throw new EngineError(
        "PROTECTED_FOLDER",
        "Chrome root bookmark folders cannot be modified.",
        "blocked",
      );
    }

    const changes: { title?: string; url?: string } = {};
    if (title !== undefined) {
      changes.title = title;
    }
    if (url !== undefined) {
      if (entry.isFolder) {
        throw new EngineError("INVALID_ARGUMENT", "Cannot set a URL on a bookmark folder.");
      }
      if (!isAllowedBookmarkUrl(url)) {
        throw new EngineError(
          "INVALID_URL",
          "Bookmark URL must be a valid http:// or https:// address.",
        );
      }
      changes.url = url;
    }

    const updated = await this.adapter.update(id, changes);
    return {
      id: updated.id,
      title: updated.title,
      url: updated.url ?? null,
      parent_id: updated.parentId ?? entry.parentId ?? "",
    };
  }

  // 9. move_bookmarks
  async moveBookmarks(args: Record<string, unknown>) {
    const ids = Array.isArray(args.ids)
      ? args.ids.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      : [];

    if (ids.length === 0) {
      throw new EngineError("INVALID_ARGUMENT", "ids must contain at least one bookmark ID.");
    }

    // HARD RULE: Bulk moves (>1 item) MUST go through propose_plan + user confirmation.
    if (isBulkMoveRequest(args) || ids.length > 1) {
      throw new EngineError(
        "BULK_REQUIRES_PLAN",
        "Bulk moves (>1 item) require propose_plan + user confirmation in Chrome.",
        "blocked",
      );
    }

    const destinationParentId =
      typeof args.destination_parent_id === "string" ? args.destination_parent_id.trim() : "";
    if (!destinationParentId) {
      throw new EngineError("INVALID_ARGUMENT", "destination_parent_id is required.");
    }

    const index = await this.buildIndex();
    const itemId = ids[0]!;
    const item = index.byId.get(itemId);
    this.assertNotPrivate(item);

    if (item.isProtectedRoot) {
      throw new EngineError(
        "PROTECTED_FOLDER",
        "Chrome root bookmark folders cannot be moved.",
        "blocked",
      );
    }

    const destination = this.resolveWriteParent(index, destinationParentId);

    if (
      item.isFolder &&
      (destination.node.id === item.node.id ||
        this.isDescendant(index, destination.node.id, item.node.id))
    ) {
      throw new EngineError(
        "INVALID_MOVE",
        "Cannot move a folder into itself or one of its subfolders.",
      );
    }

    const position =
      typeof args.index === "number" && Number.isInteger(args.index) && args.index >= 0
        ? args.index
        : undefined;

    const moved = await this.adapter.move(itemId, {
      parentId: destination.node.id,
      index: position,
    });

    return {
      id: moved.id,
      title: moved.title,
      parent_id: moved.parentId ?? destination.node.id,
      folder_path: destination.path,
      index: moved.index ?? position ?? 0,
    };
  }

  // 10. propose_plan
  async proposePlan(args: Record<string, unknown>, agentName: string) {
    const title = typeof args.title === "string" ? args.title.trim() : "";
    if (!title) {
      throw new EngineError("INVALID_ARGUMENT", "Plan title is required.");
    }
    const rawSummary = typeof args.summary === "string" ? args.summary.trim() : "";
    const rawOps = args.operations;
    if (!Array.isArray(rawOps) || rawOps.length === 0) {
      throw new EngineError("INVALID_ARGUMENT", "Plan must include at least one operation.");
    }
    if (rawOps.length > 500) {
      throw new EngineError("INVALID_ARGUMENT", "Plan cannot exceed 500 operations.");
    }

    const index = await this.buildIndex();
    const tempFolders = new Map<string, { title: string; path: string }>();
    const operations: PlanOperation[] = [];
    const preview: PlanPreviewItem[] = [];
    const counts = {
      createFolder: 0,
      move: 0,
      update: 0,
      delete: 0,
      mergeFolders: 0,
    };

    const resolveFolderTarget = (
      targetId: string | undefined,
    ): { path: string; isTemp: boolean; realEntry?: IndexedNode } => {
      if (!targetId) {
        const defaultId = this.resolveDefaultParentId(index);
        const defaultEntry = index.byId.get(defaultId)!;
        return { path: defaultEntry.path, isTemp: false, realEntry: defaultEntry };
      }
      if (targetId === "0") {
        throw new EngineError(
          "PROTECTED_FOLDER",
          "Cannot target Chrome's root node (0).",
          "blocked",
        );
      }
      const temp = tempFolders.get(targetId);
      if (temp) {
        return { path: temp.path, isTemp: true };
      }
      const real = index.byId.get(targetId);
      this.assertNotPrivate(real);
      if (!real.isFolder) {
        throw new EngineError("INVALID_ARGUMENT", `Destination "${targetId}" is not a folder.`);
      }
      return { path: real.path, isTemp: false, realEntry: real };
    };

    for (let i = 0; i < rawOps.length; i += 1) {
      const raw = rawOps[i] as Record<string, unknown> | null;
      if (!raw || typeof raw !== "object" || typeof raw.type !== "string") {
        throw new EngineError("INVALID_ARGUMENT", `Operation #${i + 1} is malformed.`);
      }
      const reason =
        typeof raw.reason === "string" && raw.reason.trim() ? raw.reason.trim() : undefined;

      switch (raw.type) {
        case "create_folder": {
          const folderTitle = typeof raw.title === "string" ? raw.title.trim() : "";
          if (!folderTitle) {
            throw new EngineError(
              "INVALID_ARGUMENT",
              `create_folder op #${i + 1} requires a title.`,
            );
          }
          const parentId =
            typeof raw.parent_id === "string" && raw.parent_id.trim()
              ? raw.parent_id.trim()
              : undefined;
          const tempId =
            typeof raw.temp_id === "string" && raw.temp_id.trim() ? raw.temp_id.trim() : undefined;

          if (tempId && (tempFolders.has(tempId) || index.byId.has(tempId))) {
            throw new EngineError(
              "INVALID_ARGUMENT",
              `Duplicate or conflicting temp_id "${tempId}".`,
            );
          }

          const parentTarget = resolveFolderTarget(parentId);
          const fullPath = parentTarget.path
            ? `${parentTarget.path} / ${folderTitle}`
            : folderTitle;
          if (tempId) {
            tempFolders.set(tempId, { title: folderTitle, path: fullPath });
          }

          operations.push({
            type: "create_folder",
            title: folderTitle,
            ...(parentId ? { parent_id: parentId } : {}),
            ...(tempId ? { temp_id: tempId } : {}),
            ...(reason ? { reason } : {}),
          });
          counts.createFolder += 1;
          preview.push({
            index: i,
            type: "create_folder",
            label: folderTitle,
            before: parentTarget.path,
            after: fullPath,
            destructive: false,
            reason,
          });
          break;
        }

        case "move": {
          const id = typeof raw.id === "string" ? raw.id.trim() : "";
          const destinationParentId =
            typeof raw.destination_parent_id === "string" ? raw.destination_parent_id.trim() : "";
          if (!id || !destinationParentId) {
            throw new EngineError(
              "INVALID_ARGUMENT",
              `move op #${i + 1} requires id and destination_parent_id.`,
            );
          }

          const target = index.byId.get(id);
          this.assertNotPrivate(target);
          if (target.isFolder && target.containsPrivate) {
            throw new EngineError(
              "PRIVATE_FOLDER_HIDDEN",
              "Target folder contains private content and cannot be deleted by agents.",
              "blocked",
            );
          }
          if (target.isProtectedRoot) {
            throw new EngineError(
              "PROTECTED_FOLDER",
              "Chrome root bookmark folders cannot be moved.",
              "blocked",
            );
          }

          const destTarget = resolveFolderTarget(destinationParentId);
          if (
            target.isFolder &&
            destTarget.realEntry &&
            (destTarget.realEntry.node.id === target.node.id ||
              this.isDescendant(index, destTarget.realEntry.node.id, target.node.id))
          ) {
            throw new EngineError(
              "INVALID_MOVE",
              `Cannot move folder "${target.node.title}" into itself or a subfolder.`,
            );
          }

          const currentParentPath =
            (target.parentId ? index.byId.get(target.parentId)?.path : "") || "Root";

          operations.push({
            type: "move",
            id,
            destination_parent_id: destinationParentId,
            ...(reason ? { reason } : {}),
          });
          counts.move += 1;
          preview.push({
            index: i,
            type: "move",
            label: target.node.title || target.node.url || id,
            before: currentParentPath,
            after: destTarget.path,
            destructive: false,
            reason,
          });
          break;
        }

        case "update": {
          const id = typeof raw.id === "string" ? raw.id.trim() : "";
          const newTitle = typeof raw.title === "string" ? raw.title.trim() : undefined;
          const newUrl = typeof raw.url === "string" ? raw.url.trim() : undefined;

          if (!id || (newTitle === undefined && newUrl === undefined)) {
            throw new EngineError(
              "INVALID_ARGUMENT",
              `update op #${i + 1} requires id and title or url.`,
            );
          }
          if (newTitle !== undefined && newTitle.length === 0) {
            throw new EngineError("INVALID_ARGUMENT", `update op #${i + 1} title cannot be empty.`);
          }

          const target = index.byId.get(id);
          this.assertNotPrivate(target);
          if (target.isFolder && target.containsPrivate) {
            throw new EngineError(
              "PRIVATE_FOLDER_HIDDEN",
              "Target folder contains private content and cannot be deleted by agents.",
              "blocked",
            );
          }
          if (target.isProtectedRoot) {
            throw new EngineError(
              "PROTECTED_FOLDER",
              "Chrome root bookmark folders cannot be renamed.",
              "blocked",
            );
          }
          if (newUrl !== undefined) {
            if (target.isFolder) {
              throw new EngineError("INVALID_ARGUMENT", `Cannot set URL on folder "${id}".`);
            }
            if (!isAllowedBookmarkUrl(newUrl)) {
              throw new EngineError(
                "INVALID_URL",
                `update op #${i + 1} has an invalid URL (only http:// and https:// allowed).`,
              );
            }
          }

          const beforeParts: string[] = [];
          const afterParts: string[] = [];
          if (newTitle !== undefined) {
            beforeParts.push(target.node.title);
            afterParts.push(newTitle);
          }
          if (newUrl !== undefined) {
            beforeParts.push(target.node.url ?? "");
            afterParts.push(newUrl);
          }

          operations.push({
            type: "update",
            id,
            ...(newTitle !== undefined ? { title: newTitle } : {}),
            ...(newUrl !== undefined ? { url: newUrl } : {}),
            ...(reason ? { reason } : {}),
          });
          counts.update += 1;
          preview.push({
            index: i,
            type: "update",
            label: target.node.title || id,
            before: beforeParts.join(" · "),
            after: afterParts.join(" · "),
            destructive: false,
            reason,
          });
          break;
        }

        case "delete": {
          const id = typeof raw.id === "string" ? raw.id.trim() : "";
          if (!id) {
            throw new EngineError("INVALID_ARGUMENT", `delete op #${i + 1} requires id.`);
          }

          const target = index.byId.get(id);
          this.assertNotPrivate(target);
          if (target.isProtectedRoot) {
            throw new EngineError(
              "PROTECTED_FOLDER",
              "Chrome root bookmark folders cannot be deleted.",
              "blocked",
            );
          }
          if (target.isFolder && target.containsPrivate) {
            throw new EngineError(
              "PRIVATE_FOLDER_HIDDEN",
              "Target folder contains private content and cannot be deleted by agents.",
              "blocked",
            );
          }

          const parentPath = target.parentId ? (index.byId.get(target.parentId)?.path ?? "") : "";
          const beforeText = target.isFolder
            ? `Folder: ${target.path}`
            : parentPath
              ? `${parentPath} / ${target.node.title}`
              : target.node.title;

          operations.push({
            type: "delete",
            id,
            ...(reason ? { reason } : {}),
          });
          counts.delete += 1;
          preview.push({
            index: i,
            type: "delete",
            label: target.node.title || target.node.url || id,
            before: beforeText,
            after: "Deleted",
            destructive: true,
            reason,
          });
          break;
        }

        case "merge_folders": {
          const sourceFolderId =
            typeof raw.source_folder_id === "string" ? raw.source_folder_id.trim() : "";
          const destinationParentId =
            typeof raw.destination_parent_id === "string" ? raw.destination_parent_id.trim() : "";
          if (!sourceFolderId || !destinationParentId) {
            throw new EngineError(
              "INVALID_ARGUMENT",
              `merge_folders op #${i + 1} requires source_folder_id and destination_parent_id.`,
            );
          }
          if (sourceFolderId === destinationParentId) {
            throw new EngineError("INVALID_MOVE", "Cannot merge a folder into itself.");
          }

          const source = index.byId.get(sourceFolderId);
          this.assertNotPrivate(source);
          if (!source.isFolder) {
            throw new EngineError(
              "INVALID_ARGUMENT",
              `merge_folders source "${sourceFolderId}" is not a folder.`,
            );
          }
          if (source.containsPrivate) {
            throw new EngineError(
              "PRIVATE_FOLDER_HIDDEN",
              "Source folder contains private content and cannot be merged or removed by agents.",
              "blocked",
            );
          }
          if (source.isProtectedRoot) {
            throw new EngineError(
              "PROTECTED_FOLDER",
              "Chrome root bookmark folders cannot be merged away.",
              "blocked",
            );
          }

          const destTarget = resolveFolderTarget(destinationParentId);
          if (
            destTarget.realEntry &&
            this.isDescendant(index, destTarget.realEntry.node.id, source.node.id)
          ) {
            throw new EngineError(
              "INVALID_MOVE",
              "Cannot merge a folder into one of its own subfolders.",
            );
          }

          const childCount = (source.node.children ?? []).filter(
            (child) => !index.byId.get(child.id)?.isPrivate,
          ).length;

          operations.push({
            type: "merge_folders",
            source_folder_id: sourceFolderId,
            destination_parent_id: destinationParentId,
            ...(reason ? { reason } : {}),
          });
          counts.mergeFolders += 1;
          preview.push({
            index: i,
            type: "merge_folders",
            label: `Merge "${source.node.title}"`,
            before: `${source.path} (${childCount} item${childCount === 1 ? "" : "s"})`,
            after: destTarget.path,
            destructive: true,
            reason,
          });
          break;
        }

        default: {
          throw new EngineError(
            "INVALID_ARGUMENT",
            `Unsupported plan operation type: ${String(raw.type)}`,
          );
        }
      }
    }

    const summary =
      rawSummary || `${operations.length} planned operation${operations.length === 1 ? "" : "s"}`;

    const plan: StoredPlan = {
      planId: generateId("plan"),
      title,
      summary,
      agentName,
      createdAt: this.now(),
      status: "pending",
      operations,
      preview,
      counts,
    };

    const existingPlans = await this.store.getPlans();
    await this.store.savePlans([plan, ...existingPlans].slice(0, MAX_STORED_PLANS));

    return {
      plan_id: plan.planId,
      status: "awaiting_user_confirmation" as const,
      title: plan.title,
      summary: plan.summary,
      counts: plan.counts,
      preview: plan.preview,
    };
  }

  // 11. apply_plan
  async applyPlan(args: Record<string, unknown>, _agentName?: string): Promise<ApplyPlanResult> {
    const planId = typeof args.plan_id === "string" ? args.plan_id.trim() : "";
    if (!planId) {
      throw new EngineError("INVALID_ARGUMENT", "plan_id is required.");
    }

    const plans = await this.store.getPlans();
    const planIdx = plans.findIndex((p) => p.planId === planId);
    const plan = planIdx >= 0 ? plans[planIdx] : undefined;
    if (!plan) {
      throw new EngineError("PLAN_NOT_FOUND", `Plan "${planId}" was not found.`);
    }

    // Idempotent return if already applied
    if (plan.status === "applied" && plan.appliedResult) {
      return plan.appliedResult;
    }

    if (plan.status === "rejected") {
      throw new EngineError(
        "PLAN_REJECTED",
        "This plan was rejected by the user in the AgentMarks Chrome Side Panel.",
        "blocked",
      );
    }

    // HARD SECURITY GATE: Only execute when explicitly approved by the human in Chrome.
    if (plan.status !== "approved") {
      throw new EngineError(
        "PLAN_NOT_APPROVED",
        "This plan has not been approved by the user in the AgentMarks Chrome Side Panel yet. Ask the user to review and approve it in Chrome.",
        "blocked",
      );
    }

    if (this.applyingPlanIds.has(planId)) {
      throw new EngineError(
        "PLAN_ALREADY_APPLYING",
        "This plan is currently being applied.",
        "blocked",
      );
    }
    this.applyingPlanIds.add(planId);

    try {
      // Re-verify privacy & capture full visible pre-execution snapshot
      const index = await this.buildIndex();
      this.revalidatePlanPrivacy(plan.operations, index);
      const snapshot = this.captureVisibleSnapshot(index);

      const tempIdToRealId = new Map<string, string>();
      const createdIds: string[] = [];

      let createdFolders = 0;
      let moved = 0;
      let updated = 0;
      let deleted = 0;
      let mergedFolders = 0;

      const resolveRuntimeDestId = (rawId: string | undefined): string => {
        if (!rawId) {
          return this.resolveDefaultParentId(index);
        }
        return tempIdToRealId.get(rawId) ?? rawId;
      };

      for (const op of plan.operations) {
        switch (op.type) {
          case "create_folder": {
            const parentId = resolveRuntimeDestId(op.parent_id);
            const created = await this.adapter.create({
              parentId,
              title: op.title,
            });
            createdIds.push(created.id);
            if (op.temp_id) {
              tempIdToRealId.set(op.temp_id, created.id);
            }
            createdFolders += 1;
            break;
          }
          case "move": {
            const destId = resolveRuntimeDestId(op.destination_parent_id);
            await this.adapter.move(op.id, { parentId: destId });
            moved += 1;
            break;
          }
          case "update": {
            const changes: { title?: string; url?: string } = {};
            if (op.title !== undefined) changes.title = op.title;
            if (op.url !== undefined) changes.url = op.url;
            await this.adapter.update(op.id, changes);
            updated += 1;
            break;
          }
          case "merge_folders": {
            const sourceEntry = index.byId.get(op.source_folder_id);
            if (sourceEntry?.isPrivate || sourceEntry?.containsPrivate) {
              throw new EngineError(
                "PRIVATE_FOLDER_HIDDEN",
                "Cannot merge a folder containing private content.",
                "blocked",
              );
            }
            const destId = resolveRuntimeDestId(op.destination_parent_id);
            const children = await this.adapter.getChildren(op.source_folder_id);
            for (const child of children) {
              const childIndexed = index.byId.get(child.id);
              if (childIndexed?.isPrivate || childIndexed?.containsPrivate) {
                throw new EngineError(
                  "PRIVATE_FOLDER_HIDDEN",
                  "Cannot merge a folder containing private content.",
                  "blocked",
                );
              }
              await this.adapter.move(child.id, { parentId: destId });
            }
            const remaining = await this.adapter.getChildren(op.source_folder_id);
            if (remaining.length === 0) {
              await this.adapter.remove(op.source_folder_id);
            }
            mergedFolders += 1;
            break;
          }
          case "delete": {
            const targetEntry = index.byId.get(op.id);
            if (targetEntry?.isPrivate || targetEntry?.containsPrivate) {
              throw new EngineError(
                "PRIVATE_FOLDER_HIDDEN",
                "Cannot delete a folder containing private content.",
                "blocked",
              );
            }
            const liveNode = await this.adapter.get(op.id);
            if (!liveNode) break;
            if (isFolderNode(liveNode)) {
              await this.adapter.removeTree(op.id);
            } else {
              await this.adapter.remove(op.id);
            }
            deleted += 1;
            break;
          }
        }
      }

      const batchId = generateId("batch");
      const appliedOperations = createdFolders + moved + updated + deleted + mergedFolders;
      const result: ApplyPlanResult = {
        batch_id: batchId,
        plan_id: plan.planId,
        applied_operations: appliedOperations,
        created_folders: createdFolders,
        moved,
        updated,
        deleted,
        merged_folders: mergedFolders,
        undo_available: true,
      };

      const undoBatch: UndoBatch = {
        batchId,
        planId: plan.planId,
        planTitle: plan.title,
        appliedAt: this.now(),
        appliedOperations,
        snapshot,
        createdIds,
        undone: false,
      };

      const existingBatches = await this.store.getUndoBatches();
      await this.store.saveUndoBatches([undoBatch, ...existingBatches].slice(0, MAX_UNDO_BATCHES));

      const updatedPlans = [...plans];
      updatedPlans[planIdx] = {
        ...plan,
        status: "applied",
        appliedBatchId: batchId,
        appliedResult: result,
      };
      await this.store.savePlans(updatedPlans);

      return result;
    } finally {
      this.applyingPlanIds.delete(planId);
    }
  }

  private revalidatePlanPrivacy(operations: PlanOperation[], index: TreeIndex): void {
    const tempIds = new Set<string>();
    const checkExisting = (id: string | undefined, disallowPrivateDescendant = false): void => {
      if (!id || tempIds.has(id)) return;
      const entry = index.byId.get(id);
      if (entry?.isPrivate || (disallowPrivateDescendant && entry?.containsPrivate)) {
        throw new EngineError(
          "PRIVATE_FOLDER_HIDDEN",
          "Cannot apply plan because a referenced folder is marked private or contains private content.",
          "blocked",
        );
      }
    };

    for (const op of operations) {
      switch (op.type) {
        case "create_folder":
          checkExisting(op.parent_id);
          if (op.temp_id) tempIds.add(op.temp_id);
          break;
        case "move":
          checkExisting(op.id);
          checkExisting(op.destination_parent_id);
          break;
        case "update":
          checkExisting(op.id);
          break;
        case "delete":
          checkExisting(op.id, true);
          break;
        case "merge_folders":
          checkExisting(op.source_folder_id, true);
          checkExisting(op.destination_parent_id);
          break;
      }
    }
  }

  private captureVisibleSnapshot(index: TreeIndex): SnapshotNode[] {
    const snapshot: SnapshotNode[] = [];

    const walk = (node: BookmarkNode): void => {
      const entry = index.byId.get(node.id);
      if (!entry || entry.isPrivate) return;

      if (node.id !== "0" && entry.parentId !== null) {
        snapshot.push({
          id: node.id,
          parentId: entry.parentId,
          index: node.index ?? 0,
          title: node.title,
          url: node.url,
          isFolder: entry.isFolder,
        });
      }

      if (node.children) {
        const sortedChildren = [...node.children].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
        for (const child of sortedChildren) {
          walk(child);
        }
      }
    };

    for (const root of index.roots) {
      walk(root);
    }

    return snapshot;
  }

  // 12. undo_last_batch
  async undoLastBatch(args: Record<string, unknown> = {}): Promise<UndoBatchResult> {
    const requestedBatchId =
      typeof args.batch_id === "string" && args.batch_id.trim() ? args.batch_id.trim() : null;

    const batches = await this.store.getUndoBatches();
    const targetIdx = batches.findIndex((b) => !b.undone);
    const batch = targetIdx >= 0 ? batches[targetIdx] : undefined;
    if (!batch) {
      throw new EngineError("NO_UNDO_BATCH", "There is no recent batch available to undo.");
    }
    if (requestedBatchId && batch.batchId !== requestedBatchId) {
      throw new EngineError(
        "BATCH_MISMATCH",
        `Latest undoable batch is "${batch.batchId}", not "${requestedBatchId}".`,
      );
    }

    const currentIndex = await this.buildIndex();
    const idMap = new Map<string, string>([["0", "0"]]);
    let restoredItems = 0;

    // Step 1: Map snapshot nodes that still exist in Chrome.
    for (const snap of batch.snapshot) {
      if (currentIndex.byId.has(snap.id)) {
        idMap.set(snap.id, snap.id);
      }
    }

    // Step 2: Recreate missing folders in topological (parent-before-child) order.
    const snapshotFolders = batch.snapshot.filter((n) => n.isFolder);
    for (const snap of snapshotFolders) {
      if (idMap.has(snap.id)) continue;
      if (snap.parentId === "0" || HARD_PROTECTED_ROOT_IDS.has(snap.id)) continue;
      const liveParentId = idMap.get(snap.parentId) ?? snap.parentId;
      if (currentIndex.byId.get(liveParentId)?.isPrivate) continue;
      const recreated = await this.adapter.create({
        parentId: liveParentId,
        title: snap.title,
      });
      idMap.set(snap.id, recreated.id);
      restoredItems += 1;
    }

    // Step 3: Recreate missing bookmarks.
    const snapshotBookmarks = batch.snapshot.filter((n) => !n.isFolder);
    for (const snap of snapshotBookmarks) {
      if (idMap.has(snap.id)) continue;
      const liveParentId = idMap.get(snap.parentId) ?? snap.parentId;
      if (currentIndex.byId.get(liveParentId)?.isPrivate) continue;
      const recreated = await this.adapter.create({
        parentId: liveParentId,
        title: snap.title,
        url: snap.url,
      });
      idMap.set(snap.id, recreated.id);
      restoredItems += 1;
    }

    // Step 4: Move relocated items back to original parents and restore modified titles/URLs.
    // Respect any folders marked private after the batch was applied.
    const refreshedIndex = await this.buildIndex();
    for (const snap of batch.snapshot) {
      if (snap.parentId === "0" || HARD_PROTECTED_ROOT_IDS.has(snap.id)) continue;
      const liveId = idMap.get(snap.id);
      if (!liveId) continue;

      const liveEntry = refreshedIndex.byId.get(liveId);
      const targetParentId = idMap.get(snap.parentId) ?? snap.parentId;
      const targetParentEntry = refreshedIndex.byId.get(targetParentId);
      if (!liveEntry || liveEntry.isPrivate || targetParentEntry?.isPrivate) continue;

      if (liveEntry.parentId !== targetParentId) {
        await this.adapter.move(liveId, { parentId: targetParentId });
        restoredItems += 1;
      }

      const titleChanged = liveEntry.node.title !== snap.title;
      const urlChanged = !snap.isFolder && liveEntry.node.url !== snap.url;
      if (titleChanged || urlChanged) {
        const changes: { title?: string; url?: string } = {};
        if (titleChanged) changes.title = snap.title;
        if (urlChanged && snap.url) changes.url = snap.url;
        await this.adapter.update(liveId, changes);
        restoredItems += 1;
      }
    }

    // Step 5: Remove folders created during the batch (reverse order so nested folders remove cleanly).
    const snapshotLiveIds = new Set(idMap.values());
    let removedCreatedFolders = 0;
    for (const createdId of [...batch.createdIds].reverse()) {
      if (snapshotLiveIds.has(createdId)) continue;
      const createdEntry = refreshedIndex.byId.get(createdId);
      if (createdEntry?.isPrivate || createdEntry?.containsPrivate) continue;
      const live = await this.adapter.get(createdId);
      if (!live) continue;
      const children = await this.adapter.getChildren(createdId);
      if (children.length === 0) {
        await this.adapter.remove(createdId);
        removedCreatedFolders += 1;
      }
    }

    // Step 6: Restore sibling order within each parent folder (excluding private folders/items).
    const byParent = new Map<string, SnapshotNode[]>();
    for (const snap of batch.snapshot) {
      if (snap.parentId === "0" || HARD_PROTECTED_ROOT_IDS.has(snap.id)) continue;
      const list = byParent.get(snap.parentId);
      if (list) {
        list.push(snap);
      } else {
        byParent.set(snap.parentId, [snap]);
      }
    }

    const finalIndex = await this.buildIndex();
    for (const [origParentId, children] of byParent.entries()) {
      const liveParentId = idMap.get(origParentId) ?? origParentId;
      if (finalIndex.byId.get(liveParentId)?.isPrivate) continue;
      const sorted = [...children].sort((a, b) => a.index - b.index);
      const liveChildren = await this.adapter.getChildren(liveParentId);
      const maxIndex = Math.max(0, liveChildren.length - 1);

      for (const snap of sorted) {
        const liveId = idMap.get(snap.id);
        if (!liveId) continue;
        if (finalIndex.byId.get(liveId)?.isPrivate) continue;
        const clampedIndex = Math.max(0, Math.min(snap.index, maxIndex));
        await this.adapter.move(liveId, { parentId: liveParentId, index: clampedIndex });
      }
    }

    const nextBatches = [...batches];
    nextBatches[targetIdx] = { ...batch, undone: true };
    await this.store.saveUndoBatches(nextBatches);

    return {
      batch_id: batch.batchId,
      plan_id: batch.planId,
      restored_items: restoredItems,
      removed_created_folders: removedCreatedFolders,
      status: "undone",
    };
  }

  // 13. export_html
  async exportHtml(): Promise<ExportHtmlResult> {
    const index = await this.buildIndex();
    const lines: string[] = [
      "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
      "<!-- This is an automatically generated file.",
      "     It will be read and overwritten.",
      "     DO NOT EDIT! -->",
      '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
      "<TITLE>Bookmarks</TITLE>",
      "<H1>Bookmarks</H1>",
      "<DL><p>",
    ];

    let bookmarkCount = 0;
    let folderCount = 0;

    const toUnixSec = (ms?: number): string => {
      const val = typeof ms === "number" && Number.isFinite(ms) ? ms : this.now();
      return String(Math.floor(val / 1000));
    };

    const renderChildren = (nodes: BookmarkNode[], indent: string): void => {
      for (const node of nodes) {
        const entry = index.byId.get(node.id);
        if (!entry || entry.isPrivate) continue;

        const addDate = toUnixSec(node.dateAdded);
        const safeTitle = escapeHtml(node.title || "Untitled");

        if (entry.isFolder) {
          folderCount += 1;
          const toolbarAttr = node.id === "1" ? ' PERSONAL_TOOLBAR_FOLDER="true"' : "";
          lines.push(
            `${indent}<DT><H3 ADD_DATE="${addDate}" LAST_MODIFIED="${addDate}"${toolbarAttr}>${safeTitle}</H3>`,
          );
          lines.push(`${indent}<DL><p>`);
          renderChildren(node.children ?? [], `${indent}    `);
          lines.push(`${indent}</DL><p>`);
        } else if (node.url) {
          bookmarkCount += 1;
          const safeUrl = escapeHtml(node.url);
          lines.push(`${indent}<DT><A HREF="${safeUrl}" ADD_DATE="${addDate}">${safeTitle}</A>`);
        }
      }
    };

    const rootZero =
      index.byId.get("0") ?? (index.roots[0] ? index.byId.get(index.roots[0].id) : undefined);
    renderChildren(rootZero?.node.children ?? [], "    ");
    lines.push("</DL><p>");

    const dateStamp = new Date(this.now()).toISOString().slice(0, 10);

    return {
      filename: `agentmarks-bookmarks-${dateStamp}.html`,
      bookmark_count: bookmarkCount,
      folder_count: folderCount,
      html: `${lines.join("\n")}\n`,
    };
  }

  // --- Side Panel UI helper methods ---

  async approvePlan(planId: string): Promise<StoredPlan> {
    const plans = await this.store.getPlans();
    const idx = plans.findIndex((p) => p.planId === planId);
    const plan = idx >= 0 ? plans[idx] : undefined;
    if (!plan) {
      throw new EngineError("PLAN_NOT_FOUND", `Plan "${planId}" was not found.`);
    }
    if (plan.status === "applied") return plan;
    if (plan.status === "rejected") {
      throw new EngineError("PLAN_REJECTED", "Rejected plans cannot be approved.");
    }

    const updated: StoredPlan = { ...plan, status: "approved" };
    const next = [...plans];
    next[idx] = updated;
    await this.store.savePlans(next);
    return updated;
  }

  async rejectPlan(planId: string): Promise<StoredPlan> {
    const plans = await this.store.getPlans();
    const idx = plans.findIndex((p) => p.planId === planId);
    const plan = idx >= 0 ? plans[idx] : undefined;
    if (!plan) {
      throw new EngineError("PLAN_NOT_FOUND", `Plan "${planId}" was not found.`);
    }
    if (plan.status === "applied") {
      throw new EngineError("PLAN_ALREADY_APPLIED", "Applied plans cannot be rejected.");
    }

    const updated: StoredPlan = { ...plan, status: "rejected" };
    const next = [...plans];
    next[idx] = updated;
    await this.store.savePlans(next);
    await this.logAudit("You (Chrome)", "propose_plan", "blocked", `Rejected plan "${plan.title}"`);
    return updated;
  }

  async approveAndApplyPlan(
    planId: string,
  ): Promise<{ plan: StoredPlan; result: ApplyPlanResult }> {
    await this.approvePlan(planId);
    const result = await this.applyPlan({ plan_id: planId }, "You (Chrome)");
    await this.logAudit(
      "You (Chrome)",
      "apply_plan",
      "ok",
      `Approved & applied plan ${planId} (${result.applied_operations} ops)`,
    );
    const plans = await this.store.getPlans();
    const updatedPlan = plans.find((p) => p.planId === planId)!;
    return { plan: updatedPlan, result };
  }

  async togglePrivateFolder(folderId: string, forcePrivate?: boolean): Promise<string[]> {
    if (folderId === "0") {
      throw new EngineError("PROTECTED_FOLDER", "Root node cannot be toggled.");
    }
    const current = new Set(await this.store.getPrivateFolderIds());
    const nextPrivate = forcePrivate !== undefined ? forcePrivate : !current.has(folderId);
    if (nextPrivate) {
      current.add(folderId);
    } else {
      current.delete(folderId);
    }
    const nextList = Array.from(current);
    await this.store.setPrivateFolderIds(nextList);
    return nextList;
  }

  async listAllFoldersForPrivacyUi(): Promise<FolderSummaryItem[]> {
    const [tree, privateIds] = await Promise.all([
      this.adapter.getTree(),
      this.store.getPrivateFolderIds(),
    ]);
    const privateSet = new Set(privateIds);
    const result: FolderSummaryItem[] = [];

    const countBookmarks = (node: BookmarkNode): number => {
      let total = 0;
      for (const child of node.children ?? []) {
        if (isFolderNode(child)) {
          total += countBookmarks(child);
        } else {
          total += 1;
        }
      }
      return total;
    };

    const walk = (
      node: BookmarkNode,
      parentId: string,
      parentPath: string,
      depth: number,
      ancestorPrivate: boolean,
    ): void => {
      if (!isFolderNode(node)) return;
      const isDirectPrivate = privateSet.has(node.id);
      const isEffectivePrivate = ancestorPrivate || isDirectPrivate;
      const label = node.title?.trim() || "Untitled";
      const path = parentPath ? `${parentPath} / ${label}` : label;

      result.push({
        id: node.id,
        parentId,
        title: label,
        path,
        depth,
        bookmarkCount: countBookmarks(node),
        isPrivate: isDirectPrivate,
        inheritedPrivate: ancestorPrivate && !isDirectPrivate,
        isRoot: parentId === "0" || HARD_PROTECTED_ROOT_IDS.has(node.id),
      });

      for (const child of node.children ?? []) {
        if (isFolderNode(child)) {
          walk(child, node.id, path, depth + 1, isEffectivePrivate);
        }
      }
    };

    const rootZero = tree.find((r) => r.id === "0") ?? tree[0];
    if (rootZero) {
      for (const child of rootZero.children ?? []) {
        walk(child, rootZero.id, "", 0, false);
      }
    }

    return result;
  }

  async getUiSnapshotData() {
    const [status, folders, plans, auditLog, privateFolderIds] = await Promise.all([
      this.bookmarksStatus(),
      this.listAllFoldersForPrivacyUi(),
      this.store.getPlans(),
      this.store.getAuditLog(),
      this.store.getPrivateFolderIds(),
    ]);

    const pendingPlans = plans.filter((p) => p.status === "pending" || p.status === "approved");
    const recentPlans = plans
      .filter((p) => p.status === "applied" || p.status === "rejected")
      .slice(0, 10);

    return {
      folders,
      privateFolderIds,
      pendingPlans,
      recentPlans,
      auditLog,
      stats: {
        visibleBookmarks: status.visible_bookmarks,
        visibleFolders: status.visible_folders,
        privateFolders: status.private_folders,
        pendingPlans: status.pending_plans,
      },
      undoAvailable: status.undo_available,
      lastBatch: status.last_batch,
    };
  }
}
