export const AGENTMARKS_PRODUCTION_ORIGIN = "https://becomeopc.com";
export const AGENTMARKS_BASE_PATH = "/agentmarks";
export const AGENTMARKS_PUBLIC_BASE_URL = `${AGENTMARKS_PRODUCTION_ORIGIN}${AGENTMARKS_BASE_PATH}`;
export const AGENTMARKS_MCP_URL = `${AGENTMARKS_PUBLIC_BASE_URL}/mcp`;
export const AGENTMARKS_WS_URL = `wss://becomeopc.com${AGENTMARKS_BASE_PATH}/ws`;
export const AGENTMARKS_AUTHORIZE_URL = `${AGENTMARKS_PUBLIC_BASE_URL}/oauth/authorize`;
export const AGENTMARKS_CHROME_STORE_URL =
  "https://chromewebstore.google.com/detail/khegkgkbohpbbpcpgkbhljppmjljchjc";

export const MCP_TOOL_NAMES = [
  "bookmarks_status",
  "list_folders",
  "list_bookmarks",
  "search_bookmarks",
  "find_duplicates",
  "create_bookmark",
  "create_folder",
  "update_bookmark",
  "move_bookmarks",
  "propose_plan",
  "apply_plan",
  "undo_last_batch",
  "export_html",
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export interface McpToolDefinition {
  name: McpToolName;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  };
}

export const MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: "bookmarks_status",
    description:
      "Check connection health with the user's Chrome extension and return high-level bookmark counts, private folder count, pending confirmation plans, and whether undo is available.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "list_folders",
    description:
      "Return the user's Chrome bookmark folder tree with bookmark counts per folder. Folders marked private by the user are completely hidden.",
    inputSchema: {
      type: "object",
      properties: {
        parent_id: {
          type: "string",
          description: "Optional folder ID to list only its subtree.",
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "list_bookmarks",
    description:
      "List bookmarks from Chrome, optionally scoped to a specific folder. Folders marked private are excluded.",
    inputSchema: {
      type: "object",
      properties: {
        folder_id: {
          type: "string",
          description: "Optional folder ID. Omit to list bookmarks across all visible folders.",
        },
        recursive: {
          type: "boolean",
          description:
            "When folder_id is given, include bookmarks in nested subfolders (default true).",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 500,
          description: "Maximum number of bookmarks to return (default 200).",
        },
        offset: {
          type: "integer",
          minimum: 0,
          description: "Pagination offset (default 0).",
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "search_bookmarks",
    description:
      "Search Chrome bookmarks by title, URL, or folder path (case-insensitive substring match). Private folders are never searched or returned.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          minLength: 1,
          description: "Search keywords to match against bookmark title, URL, or folder path.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 200,
          description: "Maximum results to return (default 50).",
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "find_duplicates",
    description:
      "Detect duplicate bookmarks by normalized URL across all visible folders. Does not delete anything; use propose_plan to deduplicate with user preview and confirmation.",
    inputSchema: {
      type: "object",
      properties: {
        ignore_query: {
          type: "boolean",
          description: "Ignore URL query parameters when matching duplicates (default false).",
        },
        ignore_hash: {
          type: "boolean",
          description: "Ignore URL #hash fragments when matching duplicates (default true).",
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "create_bookmark",
    description:
      "Create a single bookmark in Chrome and record it in the audit log. Cannot write into private folders.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", minLength: 1, description: "Bookmark title." },
        url: { type: "string", minLength: 1, description: "Valid http:// or https:// URL." },
        parent_id: {
          type: "string",
          description: "Target folder ID (defaults to Chrome's Bookmarks Bar or Other Bookmarks).",
        },
        index: {
          type: "integer",
          minimum: 0,
          description: "Optional position index inside the folder.",
        },
      },
      required: ["title", "url"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "create_folder",
    description:
      "Create a single bookmark folder in Chrome and record it in the audit log. Cannot write into private folders.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", minLength: 1, description: "Folder name." },
        parent_id: { type: "string", description: "Parent folder ID." },
        index: { type: "integer", minimum: 0, description: "Optional position index." },
      },
      required: ["title"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "update_bookmark",
    description:
      "Rename a single bookmark or folder, or update a bookmark's URL. Logged in the audit log. Cannot modify items inside private folders.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", minLength: 1, description: "Bookmark or folder ID." },
        title: { type: "string", minLength: 1, description: "New title." },
        url: {
          type: "string",
          minLength: 1,
          description: "New http:// or https:// URL (bookmarks only).",
        },
      },
      required: ["id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "move_bookmarks",
    description:
      "Move a SINGLE bookmark or folder immediately. IMPORTANT SAFETY RULE: Moving more than 1 bookmark is treated as a bulk operation and is blocked here — always use propose_plan + apply_plan for bulk moves so the user can preview and approve in Chrome first.",
    inputSchema: {
      type: "object",
      properties: {
        ids: {
          type: "array",
          items: { type: "string", minLength: 1 },
          minItems: 1,
          description:
            "Bookmark IDs to move. Must contain exactly 1 ID for direct execution; >1 IDs must use propose_plan.",
        },
        destination_parent_id: {
          type: "string",
          minLength: 1,
          description: "Destination folder ID.",
        },
        index: {
          type: "integer",
          minimum: 0,
          description: "Optional destination index.",
        },
      },
      required: ["ids", "destination_parent_id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "propose_plan",
    description:
      "Stage a batch organization plan (bulk moves, renames, folder creations, folder merges, deduplication, or deletions) and display a diff preview in the user's Chrome Side Panel for explicit human approval. ALWAYS use propose_plan before any deletion or multi-bookmark reorganization. Nothing is modified until the user approves in the Chrome extension.",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          minLength: 1,
          description:
            "Short human-friendly title for this plan (e.g., 'Organize AI & Design bookmarks').",
        },
        summary: {
          type: "string",
          description: "Plain-language explanation of what this plan will change.",
        },
        operations: {
          type: "array",
          minItems: 1,
          maxItems: 500,
          description: "Ordered list of operations to preview and apply once approved.",
          items: {
            type: "object",
            properties: {
              type: {
                type: "string",
                enum: ["create_folder", "move", "update", "delete", "merge_folders"],
              },
              id: {
                type: "string",
                description: "Target bookmark/folder ID (for move, update, delete).",
              },
              title: { type: "string", description: "Title for create_folder or update." },
              url: { type: "string", description: "URL for update." },
              parent_id: {
                type: "string",
                description: "Parent folder ID (or temp_id reference) for create_folder.",
              },
              temp_id: {
                type: "string",
                description:
                  "Optional temporary ID for a create_folder op so later move ops in the same plan can target it.",
              },
              destination_parent_id: {
                type: "string",
                description: "Destination folder ID or temp_id (for move or merge_folders).",
              },
              source_folder_id: {
                type: "string",
                description:
                  "Source folder ID to merge into destination_parent_id (for merge_folders).",
              },
              reason: {
                type: "string",
                description: "Short plain-language reason shown in the extension diff preview.",
              },
            },
            required: ["type"],
            additionalProperties: false,
          },
        },
      },
      required: ["title", "operations"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "apply_plan",
    description:
      "Execute a previously proposed plan AFTER the user has explicitly approved it in the AgentMarks Chrome Side Panel. Automatically snapshots bookmarks beforehand so undo_last_batch can revert everything. Calling apply_plan before user approval is rejected by the extension.",
    inputSchema: {
      type: "object",
      properties: {
        plan_id: {
          type: "string",
          minLength: 1,
          description: "The plan_id returned by propose_plan.",
        },
      },
      required: ["plan_id"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  },
  {
    name: "undo_last_batch",
    description:
      "Revert the most recently applied batch plan using the automatic pre-apply snapshot saved inside Chrome.",
    inputSchema: {
      type: "object",
      properties: {
        batch_id: {
          type: "string",
          description: "Optional specific batch_id to verify before undoing the latest batch.",
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "export_html",
    description:
      "Export all visible (non-private) Chrome bookmarks in standard Netscape Bookmark HTML format for backup.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
];

export function isMcpToolName(name: string): name is McpToolName {
  return (MCP_TOOL_NAMES as readonly string[]).includes(name);
}
