import { describe, expect, test } from "bun:test";
import type { LocalAuditEntry, StoredPlan } from "@agentmarks/protocol";
import {
  type BookmarkNode,
  type BookmarksAdapter,
  BookmarksEngine,
  EngineError,
} from "../src/background/bookmarks-engine.ts";
import type { EngineStateStore } from "../src/background/storage.ts";
import type { UndoBatch } from "../src/shared/types.ts";

class InMemoryStateStore implements EngineStateStore {
  privateFolderIds: string[] = [];
  plans: StoredPlan[] = [];
  auditLog: LocalAuditEntry[] = [];
  undoBatches: UndoBatch[] = [];

  async getPrivateFolderIds(): Promise<string[]> {
    return [...this.privateFolderIds];
  }
  async setPrivateFolderIds(ids: string[]): Promise<void> {
    this.privateFolderIds = Array.from(new Set(ids));
  }
  async getPlans(): Promise<StoredPlan[]> {
    return structuredClone(this.plans);
  }
  async savePlans(plans: StoredPlan[]): Promise<void> {
    this.plans = structuredClone(plans);
  }
  async getAuditLog(): Promise<LocalAuditEntry[]> {
    return structuredClone(this.auditLog);
  }
  async appendAuditEntry(entry: LocalAuditEntry): Promise<void> {
    this.auditLog.unshift(structuredClone(entry));
  }
  async getUndoBatches(): Promise<UndoBatch[]> {
    return structuredClone(this.undoBatches);
  }
  async saveUndoBatches(batches: UndoBatch[]): Promise<void> {
    this.undoBatches = structuredClone(batches);
  }
}

class MockChromeBookmarksAdapter implements BookmarksAdapter {
  private nodes = new Map<string, BookmarkNode>();
  private childrenMap = new Map<string, string[]>();
  private nextId = 100;

  constructor(initialTree: BookmarkNode[]) {
    const ingest = (node: BookmarkNode, parentId?: string) => {
      const copy: BookmarkNode = {
        id: node.id,
        parentId: parentId ?? node.parentId,
        title: node.title,
        ...(node.url !== undefined ? { url: node.url } : {}),
        dateAdded: node.dateAdded ?? 1700000000000,
      };
      this.nodes.set(node.id, copy);
      if (node.url === undefined) {
        const childIds: string[] = [];
        for (const child of node.children ?? []) {
          childIds.push(child.id);
          ingest(child, node.id);
        }
        this.childrenMap.set(node.id, childIds);
      }
    };
    for (const root of initialTree) {
      ingest(root, root.parentId);
    }
  }

  private buildSubtree(id: string, index: number): BookmarkNode {
    const base = this.nodes.get(id)!;
    const node: BookmarkNode = { ...base, index };
    if (base.url === undefined) {
      const childIds = this.childrenMap.get(id) ?? [];
      node.children = childIds.map((cid, idx) => this.buildSubtree(cid, idx));
    }
    return node;
  }

  async getTree(): Promise<BookmarkNode[]> {
    return [this.buildSubtree("0", 0)];
  }

  async get(id: string): Promise<BookmarkNode | null> {
    const base = this.nodes.get(id);
    if (!base) return null;
    const siblings = base.parentId ? (this.childrenMap.get(base.parentId) ?? []) : [];
    return { ...base, index: Math.max(0, siblings.indexOf(id)) };
  }

  async getChildren(id: string): Promise<BookmarkNode[]> {
    const childIds = this.childrenMap.get(id) ?? [];
    return childIds.map((cid, idx) => ({ ...this.nodes.get(cid)!, index: idx }));
  }

  async create(details: {
    parentId?: string;
    index?: number;
    title: string;
    url?: string;
  }): Promise<BookmarkNode> {
    const parentId = details.parentId ?? "1";
    const siblings = this.childrenMap.get(parentId);
    if (!siblings) {
      throw new Error(`Parent folder ${parentId} not found`);
    }
    const id = String(++this.nextId);
    const node: BookmarkNode = {
      id,
      parentId,
      title: details.title,
      ...(details.url !== undefined ? { url: details.url } : {}),
      dateAdded: 1700000500000,
    };
    this.nodes.set(id, node);
    if (details.url === undefined) {
      this.childrenMap.set(id, []);
    }
    const insertAt =
      details.index !== undefined
        ? Math.max(0, Math.min(details.index, siblings.length))
        : siblings.length;
    siblings.splice(insertAt, 0, id);
    return { ...node, index: insertAt };
  }

  async update(id: string, changes: { title?: string; url?: string }): Promise<BookmarkNode> {
    const node = this.nodes.get(id);
    if (!node) throw new Error(`Node ${id} not found`);
    if (changes.title !== undefined) node.title = changes.title;
    if (changes.url !== undefined) node.url = changes.url;
    return (await this.get(id))!;
  }

  async move(
    id: string,
    destination: { parentId?: string; index?: number },
  ): Promise<BookmarkNode> {
    const node = this.nodes.get(id);
    if (!node || !node.parentId) throw new Error(`Node ${id} not found`);
    const oldParentId = node.parentId;
    const newParentId = destination.parentId ?? oldParentId;
    const oldSiblings = this.childrenMap.get(oldParentId)!;
    const newSiblings = this.childrenMap.get(newParentId);
    if (!newSiblings) throw new Error(`Destination ${newParentId} not found`);

    const oldIdx = oldSiblings.indexOf(id);
    if (oldIdx !== -1) oldSiblings.splice(oldIdx, 1);

    const targetIdx =
      destination.index !== undefined
        ? Math.max(0, Math.min(destination.index, newSiblings.length))
        : newSiblings.length;
    newSiblings.splice(targetIdx, 0, id);
    node.parentId = newParentId;
    return { ...node, index: targetIdx };
  }

  async remove(id: string): Promise<void> {
    const node = this.nodes.get(id);
    if (!node) return;
    if (node.url === undefined && (this.childrenMap.get(id)?.length ?? 0) > 0) {
      throw new Error("Cannot remove non-empty folder with remove()");
    }
    if (node.parentId) {
      const siblings = this.childrenMap.get(node.parentId);
      if (siblings) {
        const idx = siblings.indexOf(id);
        if (idx !== -1) siblings.splice(idx, 1);
      }
    }
    this.childrenMap.delete(id);
    this.nodes.delete(id);
  }

  async removeTree(id: string): Promise<void> {
    const childIds = [...(this.childrenMap.get(id) ?? [])];
    for (const cid of childIds) {
      await this.removeTree(cid);
    }
    await this.remove(id);
  }
}

function createFixture() {
  const tree: BookmarkNode[] = [
    {
      id: "0",
      title: "",
      children: [
        {
          id: "1",
          parentId: "0",
          title: "Bookmarks Bar",
          children: [
            {
              id: "10",
              parentId: "1",
              title: "Unsorted",
              children: [
                {
                  id: "11",
                  parentId: "10",
                  title: "Anthropic Docs",
                  url: "https://docs.anthropic.com/en/docs/",
                  dateAdded: 1700000001000,
                },
                {
                  id: "12",
                  parentId: "10",
                  title: "Anthropic Docs Duplicate",
                  url: "HTTPS://DOCS.ANTHROPIC.COM/en/docs#overview",
                  dateAdded: 1700000002000,
                },
                {
                  id: "13",
                  parentId: "10",
                  title: 'Design & Systems <2026> "Notes"',
                  url: "https://design.example.com/guide?ref=top&v=2",
                  dateAdded: 1700000003000,
                },
              ],
            },
            {
              id: "20",
              parentId: "1",
              title: "Old AI Links",
              children: [
                {
                  id: "21",
                  parentId: "20",
                  title: "MCP Spec",
                  url: "https://modelcontextprotocol.io",
                  dateAdded: 1700000004000,
                },
              ],
            },
            {
              id: "30",
              parentId: "1",
              title: "Top Secret Finance",
              children: [
                {
                  id: "31",
                  parentId: "30",
                  title: "Nested Tax Vault",
                  children: [
                    {
                      id: "32",
                      parentId: "31",
                      title: "Swiss Bank Login",
                      url: "https://docs.anthropic.com/en/docs/", // Also matches URL to verify duplicate exclusion!
                      dateAdded: 1700000005000,
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          id: "2",
          parentId: "0",
          title: "Other Bookmarks",
          children: [
            {
              id: "40",
              parentId: "2",
              title: "Archive Folder",
              children: [
                {
                  id: "41",
                  parentId: "40",
                  title: "Stale Link",
                  url: "https://stale.example.org/old",
                  dateAdded: 1700000006000,
                },
              ],
            },
          ],
        },
      ],
    },
  ];

  const adapter = new MockChromeBookmarksAdapter(tree);
  const store = new InMemoryStateStore();
  store.privateFolderIds = ["30"]; // "Top Secret Finance" + nested "Nested Tax Vault" + "Swiss Bank Login"
  const engine = new BookmarksEngine(adapter, store, { now: () => 1760000000000 });
  return { adapter, store, engine };
}

describe("BookmarksEngine — all 13 MCP tools & security gates", () => {
  test("1. bookmarks_status reports accurate visible/private/pending/undo counts", async () => {
    const { engine } = createFixture();
    const status = (await engine.executeTool("bookmarks_status", {}, "Claude")) as Record<
      string,
      unknown
    >;

    expect(status.online).toBe(true);
    expect(status.visible_bookmarks).toBe(5); // 11, 12, 13, 21, 41 (32 is private)
    expect(status.visible_folders).toBe(5); // 1, 10, 20, 2, 40 (30 and 31 are private)
    expect(status.private_folders).toBe(1);
    expect(status.pending_plans).toBe(0);
    expect(status.undo_available).toBe(false);
    expect(status.last_batch).toBeNull();
  });

  test("2. list_folders omits private folders & descendants and blocks direct private access without leaking title", async () => {
    const { engine } = createFixture();
    const res = (await engine.executeTool("list_folders", {}, "Claude")) as {
      folders: Array<{ id: string; title: string; children: Array<{ id: string; title: string }> }>;
      total_folders: number;
    };

    const json = JSON.stringify(res);
    expect(json).not.toContain("Top Secret Finance");
    expect(json).not.toContain("Nested Tax Vault");
    expect(json).not.toContain('"30"');
    expect(json).not.toContain('"31"');
    expect(res.total_folders).toBe(5);

    // Requesting a private folder or its nested child directly must throw PRIVATE_FOLDER_HIDDEN without title leak
    for (const secretId of ["30", "31"]) {
      try {
        await engine.executeTool("list_folders", { parent_id: secretId }, "Claude");
        expect.unreachable("Should have thrown PRIVATE_FOLDER_HIDDEN");
      } catch (err) {
        expect(err).toBeInstanceOf(EngineError);
        const e = err as EngineError;
        expect(e.code).toBe("PRIVATE_FOLDER_HIDDEN");
        expect(e.message).not.toContain("Top Secret Finance");
        expect(e.message).not.toContain("Nested Tax Vault");
      }
    }
  });

  test("3. list_bookmarks supports folder_id, recursive, pagination, and hides private folders", async () => {
    const { engine } = createFixture();

    const all = (await engine.executeTool("list_bookmarks", { limit: 2, offset: 1 }, "Claude")) as {
      bookmarks: Array<{ id: string; folder_path: string }>;
      total: number;
      has_more: boolean;
    };
    expect(all.total).toBe(5);
    expect(all.bookmarks.length).toBe(2);
    expect(all.has_more).toBe(true);
    expect(JSON.stringify(all)).not.toContain("Swiss Bank");

    // Non-recursive on Bookmarks Bar (1) has 0 direct bookmarks (all are inside subfolders)
    const barDirect = (await engine.executeTool(
      "list_bookmarks",
      { folder_id: "1", recursive: false },
      "Claude",
    )) as { bookmarks: unknown[]; total: number };
    expect(barDirect.total).toBe(0);

    // Recursive on Bookmarks Bar (1) returns 4 visible bookmarks, NOT the private one
    const barRec = (await engine.executeTool(
      "list_bookmarks",
      { folder_id: "1", recursive: true },
      "Claude",
    )) as { bookmarks: Array<{ id: string }>; total: number };
    expect(barRec.total).toBe(4);
    expect(barRec.bookmarks.map((b) => b.id)).not.toContain("32");

    // Direct private folder_id throws PRIVATE_FOLDER_HIDDEN without leaking title
    try {
      await engine.executeTool("list_bookmarks", { folder_id: "31" }, "Claude");
      expect.unreachable("Expected PRIVATE_FOLDER_HIDDEN");
    } catch (err) {
      expect((err as EngineError).code).toBe("PRIVATE_FOLDER_HIDDEN");
      expect((err as EngineError).message).not.toContain("Tax Vault");
    }
  });

  test("4. search_bookmarks matches title, url, folder_path case-insensitively and never leaks private items", async () => {
    const { engine } = createFixture();

    const byFolder = (await engine.executeTool(
      "search_bookmarks",
      { query: "old ai" },
      "Claude",
    )) as { total: number; bookmarks: Array<{ id: string }> };
    expect(byFolder.total).toBe(1);
    expect(byFolder.bookmarks[0].id).toBe("21");

    const secretQuery = (await engine.executeTool(
      "search_bookmarks",
      { query: "Swiss Bank" },
      "Claude",
    )) as { total: number; bookmarks: unknown[] };
    expect(secretQuery.total).toBe(0);
    expect(secretQuery.bookmarks).toEqual([]);
  });

  test("5. find_duplicates normalizes host/slash/hash/query and ignores private bookmarks", async () => {
    const { engine } = createFixture();

    const dups = (await engine.executeTool("find_duplicates", {}, "Claude")) as {
      total_groups: number;
      total_extra_bookmarks: number;
      duplicate_groups: Array<{
        normalized_url: string;
        count: number;
        bookmarks: Array<{ id: string }>;
      }>;
    };
    // 11 and 12 match; 32 has the exact same URL but is inside a private folder so must NOT appear!
    expect(dups.total_groups).toBe(1);
    expect(dups.duplicate_groups[0].count).toBe(2);
    expect(dups.duplicate_groups[0].bookmarks.map((b) => b.id).sort()).toEqual(["11", "12"]);

    // With ignore_hash: false, #overview breaks the match
    const strictHash = (await engine.executeTool(
      "find_duplicates",
      { ignore_hash: false },
      "Claude",
    )) as { total_groups: number };
    expect(strictHash.total_groups).toBe(0);
  });

  test("6 & 7. create_bookmark and create_folder validate URLs, reject private parents, and log audit", async () => {
    const { engine, store } = createFixture();

    // Reject javascript: URL
    await expect(
      engine.executeTool("create_bookmark", { title: "XSS", url: "javascript:alert(1)" }, "Claude"),
    ).rejects.toMatchObject({ code: "INVALID_URL" });

    // Reject writing into private folder or nested private folder
    await expect(
      engine.executeTool(
        "create_bookmark",
        { title: "Sneaky", url: "https://example.com", parent_id: "31" },
        "Claude",
      ),
    ).rejects.toMatchObject({ code: "PRIVATE_FOLDER_HIDDEN" });

    await expect(
      engine.executeTool("create_folder", { title: "Hidden Sub", parent_id: "30" }, "Claude"),
    ).rejects.toMatchObject({ code: "PRIVATE_FOLDER_HIDDEN" });

    // Valid folder + bookmark creation
    const folder = (await engine.executeTool(
      "create_folder",
      { title: "Engineering", parent_id: "1" },
      "Claude",
    )) as { id: string; title: string; folder_path: string };
    expect(folder.title).toBe("Engineering");
    expect(folder.folder_path).toBe("Bookmarks Bar / Engineering");

    const bm = (await engine.executeTool(
      "create_bookmark",
      { title: "Bun Docs", url: "https://bun.sh/docs", parent_id: folder.id },
      "Claude",
    )) as { id: string; parent_id: string };
    expect(bm.parent_id).toBe(folder.id);

    const audit = await store.getAuditLog();
    expect(audit.some((a) => a.tool === "create_bookmark" && a.status === "ok")).toBe(true);
    expect(audit.some((a) => a.tool === "create_folder" && a.status === "blocked")).toBe(true);
  });

  test("8. update_bookmark updates visible items and blocks private/root/invalid URL edits", async () => {
    const { engine } = createFixture();

    await expect(
      engine.executeTool("update_bookmark", { id: "32", title: "Hacked" }, "Claude"),
    ).rejects.toMatchObject({ code: "PRIVATE_FOLDER_HIDDEN" });

    await expect(
      engine.executeTool("update_bookmark", { id: "1", title: "Renamed Root" }, "Claude"),
    ).rejects.toMatchObject({ code: "PROTECTED_FOLDER" });

    await expect(
      engine.executeTool("update_bookmark", { id: "11", url: "file:///etc/passwd" }, "Claude"),
    ).rejects.toMatchObject({ code: "INVALID_URL" });

    const updated = (await engine.executeTool(
      "update_bookmark",
      { id: "11", title: "Claude API Docs", url: "https://docs.anthropic.com/en/api" },
      "Claude",
    )) as { id: string; title: string; url: string };
    expect(updated.title).toBe("Claude API Docs");
    expect(updated.url).toBe("https://docs.anthropic.com/en/api");
  });

  test("9. move_bookmarks blocks bulk (>1) moves with BULK_REQUIRES_PLAN and allows single visible move", async () => {
    const { engine, store } = createFixture();

    // HARD RULE: >1 IDs blocked
    await expect(
      engine.executeTool(
        "move_bookmarks",
        { ids: ["11", "12"], destination_parent_id: "20" },
        "Claude",
      ),
    ).rejects.toMatchObject({ code: "BULK_REQUIRES_PLAN" });

    const auditAfterBlock = await store.getAuditLog();
    expect(auditAfterBlock[0].status).toBe("blocked");

    // Reject moving into private folder
    await expect(
      engine.executeTool("move_bookmarks", { ids: ["11"], destination_parent_id: "30" }, "Claude"),
    ).rejects.toMatchObject({ code: "PRIVATE_FOLDER_HIDDEN" });

    // Single visible move succeeds
    const moved = (await engine.executeTool(
      "move_bookmarks",
      { ids: ["11"], destination_parent_id: "20" },
      "Claude",
    )) as { id: string; parent_id: string; folder_path: string };
    expect(moved.parent_id).toBe("20");
    expect(moved.folder_path).toBe("Bookmarks Bar / Old AI Links");
  });

  test("10, 11, 12. propose_plan, apply_plan hard approval gate, full execution, idempotency, and undo_last_batch restoration", async () => {
    const { engine, adapter, store } = createFixture();

    // Proposing a plan that touches a private folder or Chrome root folder is rejected
    await expect(
      engine.executeTool(
        "propose_plan",
        {
          title: "Bad Private Plan",
          operations: [{ type: "delete", id: "32" }],
        },
        "Claude",
      ),
    ).rejects.toMatchObject({ code: "PRIVATE_FOLDER_HIDDEN" });

    await expect(
      engine.executeTool(
        "propose_plan",
        {
          title: "Bad Root Plan",
          operations: [{ type: "delete", id: "1" }],
        },
        "Claude",
      ),
    ).rejects.toMatchObject({ code: "PROTECTED_FOLDER" });

    // Snapshot baseline visible state before plan
    const beforeBookmarks = (await engine.executeTool("list_bookmarks", {}, "Claude")) as {
      bookmarks: Array<{ id: string; title: string; url: string; folder_path: string }>;
    };
    const beforeFolders = (await engine.executeTool("list_folders", {}, "Claude")) as {
      total_folders: number;
    };

    // Propose a rich multi-operation plan covering ALL 5 op types including temp_id chaining
    const proposed = (await engine.executeTool(
      "propose_plan",
      {
        title: "Organize AI & Clean Up",
        summary:
          "Create AI hub, move docs, rename design guide, merge Old AI Links, and delete duplicate + Archive.",
        operations: [
          {
            type: "create_folder",
            title: "AI Hub",
            parent_id: "1",
            temp_id: "tmp_ai_hub",
            reason: "Top-level AI workspace",
          },
          {
            type: "create_folder",
            title: "Specs",
            parent_id: "tmp_ai_hub",
            temp_id: "tmp_specs",
          },
          {
            type: "move",
            id: "11",
            destination_parent_id: "tmp_ai_hub",
            reason: "Group Anthropic docs",
          },
          {
            type: "update",
            id: "13",
            title: "Design Systems 2026",
            url: "https://design.example.com/2026",
          },
          {
            type: "merge_folders",
            source_folder_id: "20",
            destination_parent_id: "tmp_specs",
            reason: "Consolidate old AI folder",
          },
          {
            type: "delete",
            id: "12",
            reason: "Remove duplicate link",
          },
          {
            type: "delete",
            id: "40",
            reason: "Remove obsolete Archive folder and its child",
          },
        ],
      },
      "Claude",
    )) as {
      plan_id: string;
      status: string;
      counts: Record<string, number>;
      preview: Array<{ type: string; destructive: boolean; before?: string; after?: string }>;
    };

    expect(proposed.status).toBe("awaiting_user_confirmation");
    expect(proposed.counts).toEqual({
      createFolder: 2,
      move: 1,
      update: 1,
      delete: 2,
      mergeFolders: 1,
    });
    expect(proposed.preview.filter((p) => p.destructive).length).toBe(3); // 1 merge + 2 deletes

    // HARD SECURITY GATE: Calling apply_plan BEFORE user approval MUST FAIL with PLAN_NOT_APPROVED!
    await expect(
      engine.executeTool("apply_plan", { plan_id: proposed.plan_id }, "Claude"),
    ).rejects.toMatchObject({ code: "PLAN_NOT_APPROVED" });

    // Confirm nothing was modified in Chrome bookmarks!
    expect(await adapter.get("12")).not.toBeNull();
    expect(await adapter.get("20")).not.toBeNull();
    expect(await adapter.get("40")).not.toBeNull();

    // User approves in Chrome Side Panel
    const approvedPlan = await engine.approvePlan(proposed.plan_id);
    expect(approvedPlan.status).toBe("approved");

    // Now apply_plan executes cleanly
    const applied = (await engine.executeTool(
      "apply_plan",
      { plan_id: proposed.plan_id },
      "Claude",
    )) as {
      batch_id: string;
      plan_id: string;
      applied_operations: number;
      created_folders: number;
      moved: number;
      updated: number;
      deleted: number;
      merged_folders: number;
      undo_available: boolean;
    };

    expect(applied.plan_id).toBe(proposed.plan_id);
    expect(applied.applied_operations).toBe(7);
    expect(applied.created_folders).toBe(2);
    expect(applied.moved).toBe(1);
    expect(applied.updated).toBe(1);
    expect(applied.merged_folders).toBe(1);
    expect(applied.deleted).toBe(2);
    expect(applied.undo_available).toBe(true);

    // Verify bookmark tree mutations took effect
    expect(await adapter.get("12")).toBeNull(); // duplicate deleted
    expect(await adapter.get("20")).toBeNull(); // merged source folder removed
    expect(await adapter.get("40")).toBeNull(); // Archive folder deleted
    expect(await adapter.get("41")).toBeNull(); // Archive child deleted
    expect((await adapter.get("13"))?.title).toBe("Design Systems 2026");
    expect((await adapter.get("13"))?.url).toBe("https://design.example.com/2026");
    // MCP Spec (21) was moved into newly created "Specs" subfolder inside "AI Hub"
    const afterSearchMcp = (await engine.executeTool("search_bookmarks", {
      query: "MCP Spec",
    })) as {
      bookmarks: Array<{ folder_path: string }>;
    };
    expect(afterSearchMcp.bookmarks[0].folder_path).toBe("Bookmarks Bar / AI Hub / Specs");

    // Calling apply_plan a second time returns idempotently without re-applying
    const idempotent = await engine.executeTool(
      "apply_plan",
      { plan_id: proposed.plan_id },
      "Claude",
    );
    expect(idempotent).toEqual(applied);

    // Now run undo_last_batch and verify COMPLETE restoration!
    const undone = (await engine.executeTool(
      "undo_last_batch",
      { batch_id: applied.batch_id },
      "Claude",
    )) as {
      batch_id: string;
      removed_created_folders: number;
      restored_items: number;
      status: string;
    };
    expect(undone.status).toBe("undone");
    expect(undone.removed_created_folders).toBe(2); // "Specs" and "AI Hub" cleaned up!
    expect(undone.restored_items).toBeGreaterThan(0);

    // Verify visible folders & bookmarks match pre-plan state completely!
    const restoredFolders = (await engine.executeTool("list_folders", {}, "Claude")) as {
      total_folders: number;
      folders: Array<{ title: string }>;
    };
    expect(restoredFolders.total_folders).toBe(beforeFolders.total_folders);
    expect(JSON.stringify(restoredFolders)).not.toContain("AI Hub");

    const restoredBookmarks = (await engine.executeTool("list_bookmarks", {}, "Claude")) as {
      bookmarks: Array<{ title: string; url: string; folder_path: string }>;
    };
    const normalizeList = (list: Array<{ title: string; url: string; folder_path: string }>) =>
      list.map((b) => `${b.folder_path} :: ${b.title} :: ${b.url}`).sort();

    expect(normalizeList(restoredBookmarks.bookmarks)).toEqual(
      normalizeList(beforeBookmarks.bookmarks),
    );

    // Private folder and nested private bookmark remained completely intact
    expect((await adapter.get("30"))?.title).toBe("Top Secret Finance");
    expect((await adapter.get("32"))?.title).toBe("Swiss Bank Login");

    // Second undo attempt fails cleanly with NO_UNDO_BATCH
    await expect(engine.executeTool("undo_last_batch", {}, "Claude")).rejects.toMatchObject({
      code: "NO_UNDO_BATCH",
    });

    // Audit log captured everything cleanly
    const audit = await store.getAuditLog();
    expect(audit.length).toBeGreaterThan(5);
  });

  test("apply_plan blocks if a folder was marked private after propose_plan", async () => {
    const { engine } = createFixture();
    const proposed = (await engine.executeTool(
      "propose_plan",
      {
        title: "Rename Old AI Links",
        operations: [{ type: "update", id: "20", title: "AI Archive" }],
      },
      "Claude",
    )) as { plan_id: string };

    await engine.approvePlan(proposed.plan_id);
    // User locks folder 20 right before apply_plan executes
    await engine.togglePrivateFolder("20", true);

    await expect(
      engine.executeTool("apply_plan", { plan_id: proposed.plan_id }, "Claude"),
    ).rejects.toMatchObject({ code: "PRIVATE_FOLDER_HIDDEN" });
  });

  test("security regression: propose_plan rejects delete/merge_folders on visible parent with private subfolder, and undo_last_batch respects newly private folders", async () => {
    const { engine, adapter } = createFixture();

    // Part A: Create a private subfolder nested inside visible parent folder "10" ("Unsorted")
    const nestedPrivateFolder = await adapter.create({
      parentId: "10",
      title: "Private Medical Records",
    });
    const nestedPrivateBookmark = await adapter.create({
      parentId: nestedPrivateFolder.id,
      title: "Patient Portal",
      url: "https://health.example.org/portal",
    });
    await engine.togglePrivateFolder(nestedPrivateFolder.id, true);

    // Deleting visible parent "10" MUST be rejected so the private subfolder is protected
    await expect(
      engine.executeTool(
        "propose_plan",
        {
          title: "Delete Unsorted Parent",
          operations: [{ type: "delete", id: "10" }],
        },
        "Claude",
      ),
    ).rejects.toMatchObject({ code: "PRIVATE_FOLDER_HIDDEN" });

    // Merging visible parent "10" into another folder MUST also be rejected
    await expect(
      engine.executeTool(
        "propose_plan",
        {
          title: "Merge Unsorted Parent",
          operations: [
            {
              type: "merge_folders",
              source_folder_id: "10",
              destination_parent_id: "20",
            },
          ],
        },
        "Claude",
      ),
    ).rejects.toMatchObject({ code: "PRIVATE_FOLDER_HIDDEN" });

    // Confirm parent folder and nested private content are completely untouched
    expect(await adapter.get("10")).not.toBeNull();
    expect(await adapter.get(nestedPrivateFolder.id)).not.toBeNull();
    expect(await adapter.get(nestedPrivateBookmark.id)).not.toBeNull();

    // Part B: undo_last_batch must respect folders newly marked private after apply_plan
    const proposed = (await engine.executeTool(
      "propose_plan",
      {
        title: "Reorganize AI & Create Workspace",
        operations: [
          {
            type: "create_folder",
            title: "New Private Workspace",
            parent_id: "1",
            temp_id: "tmp_ws",
          },
          {
            type: "move",
            id: "21",
            destination_parent_id: "tmp_ws",
          },
          {
            type: "update",
            id: "20",
            title: "Renamed Old AI Links",
          },
          {
            type: "update",
            id: "13",
            title: "Temporary Rename",
          },
        ],
      },
      "Claude",
    )) as { plan_id: string };

    await engine.approvePlan(proposed.plan_id);
    const applied = (await engine.executeTool(
      "apply_plan",
      { plan_id: proposed.plan_id },
      "Claude",
    )) as { batch_id: string };

    // Locate the newly created folder ("New Private Workspace") holding moved bookmark "21"
    const movedBookmark = await adapter.get("21");
    expect(movedBookmark).not.toBeNull();
    const createdWorkspaceId = movedBookmark!.parentId!;
    expect(createdWorkspaceId).not.toBe("20");

    // User marks BOTH the existing modified folder ("20") and the newly created folder private AFTER apply_plan
    await engine.togglePrivateFolder("20", true);
    await engine.togglePrivateFolder(createdWorkspaceId, true);

    // Run undo_last_batch
    const undone = (await engine.executeTool(
      "undo_last_batch",
      { batch_id: applied.batch_id },
      "Claude",
    )) as { status: string };
    expect(undone.status).toBe("undone");

    // Newly private existing folder "20" must NOT be modified by undo
    expect((await adapter.get("20"))?.title).toBe("Renamed Old AI Links");

    // Newly private created folder must NOT be removed, and bookmark "21" inside it must NOT be moved out
    expect((await adapter.get(createdWorkspaceId))?.title).toBe("New Private Workspace");
    expect((await adapter.get("21"))?.parentId).toBe(createdWorkspaceId);

    // Non-private visible item "13" WAS still restored by undo
    expect((await adapter.get("13"))?.title).toBe('Design & Systems <2026> "Notes"');
  });

  test("13. export_html produces valid Netscape HTML with proper escaping and zero private leakage", async () => {
    const { engine } = createFixture();
    const exp = (await engine.executeTool("export_html", {}, "Claude")) as {
      filename: string;
      bookmark_count: number;
      folder_count: number;
      html: string;
    };

    expect(exp.filename).toMatch(/^agentmarks-bookmarks-\d{4}-\d{2}-\d{2}\.html$/);
    expect(exp.bookmark_count).toBe(5);
    expect(exp.folder_count).toBe(5);
    expect(exp.html).toContain("<!DOCTYPE NETSCAPE-Bookmark-file-1>");
    expect(exp.html).toContain('PERSONAL_TOOLBAR_FOLDER="true"');

    // Escaping verified for &, <, >, " in title and & in URL
    expect(exp.html).toContain("Design &amp; Systems &lt;2026&gt; &quot;Notes&quot;");
    expect(exp.html).toContain('HREF="https://design.example.com/guide?ref=top&amp;v=2"');

    // Private folders & bookmarks strictly absent
    expect(exp.html).not.toContain("Top Secret Finance");
    expect(exp.html).not.toContain("Nested Tax Vault");
    expect(exp.html).not.toContain("Swiss Bank Login");
  });
});
