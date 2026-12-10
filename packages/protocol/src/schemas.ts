import { z } from "zod";
import { MCP_TOOL_NAMES, type McpToolName } from "./tools.ts";

export const PlanOperationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("create_folder"),
    title: z.string().min(1),
    parent_id: z.string().min(1).optional(),
    temp_id: z.string().min(1).optional(),
    reason: z.string().optional(),
  }),
  z.object({
    type: z.literal("move"),
    id: z.string().min(1),
    destination_parent_id: z.string().min(1),
    reason: z.string().optional(),
  }),
  z.object({
    type: z.literal("update"),
    id: z.string().min(1),
    title: z.string().min(1).optional(),
    url: z.string().min(1).optional(),
    reason: z.string().optional(),
  }),
  z.object({
    type: z.literal("delete"),
    id: z.string().min(1),
    reason: z.string().optional(),
  }),
  z.object({
    type: z.literal("merge_folders"),
    source_folder_id: z.string().min(1),
    destination_parent_id: z.string().min(1),
    reason: z.string().optional(),
  }),
]);

export const MCP_TOOL_INPUT_SHAPES: Record<McpToolName, z.ZodRawShape> = {
  bookmarks_status: {},
  list_folders: {
    parent_id: z
      .string()
      .min(1)
      .optional()
      .describe("Optional folder ID to list only its subtree."),
  },
  list_bookmarks: {
    folder_id: z
      .string()
      .min(1)
      .optional()
      .describe("Optional folder ID. Omit to list bookmarks across all visible folders."),
    recursive: z
      .boolean()
      .optional()
      .describe("When folder_id is given, include bookmarks in nested subfolders (default true)."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .optional()
      .describe("Maximum number of bookmarks to return (default 200)."),
    offset: z.number().int().min(0).optional().describe("Pagination offset (default 0)."),
  },
  search_bookmarks: {
    query: z
      .string()
      .min(1)
      .describe("Search keywords to match against bookmark title, URL, or folder path."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(200)
      .optional()
      .describe("Maximum results to return (default 50)."),
  },
  find_duplicates: {
    ignore_query: z
      .boolean()
      .optional()
      .describe("Ignore URL query parameters when matching duplicates (default false)."),
    ignore_hash: z
      .boolean()
      .optional()
      .describe("Ignore URL #hash fragments when matching duplicates (default true)."),
  },
  create_bookmark: {
    title: z.string().min(1).describe("Bookmark title."),
    url: z.string().min(1).describe("Valid http:// or https:// URL."),
    parent_id: z
      .string()
      .min(1)
      .optional()
      .describe("Target folder ID (defaults to Chrome's Bookmarks Bar or Other Bookmarks)."),
    index: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe("Optional position index inside the folder."),
  },
  create_folder: {
    title: z.string().min(1).describe("Folder name."),
    parent_id: z.string().min(1).optional().describe("Parent folder ID."),
    index: z.number().int().min(0).optional().describe("Optional position index."),
  },
  update_bookmark: {
    id: z.string().min(1).describe("Bookmark or folder ID."),
    title: z.string().min(1).optional().describe("New title."),
    url: z.string().min(1).optional().describe("New http:// or https:// URL (bookmarks only)."),
  },
  move_bookmarks: {
    ids: z
      .array(z.string().min(1))
      .min(1)
      .describe(
        "Bookmark IDs to move. Must contain exactly 1 ID for direct execution; >1 IDs must use propose_plan.",
      ),
    destination_parent_id: z.string().min(1).describe("Destination folder ID."),
    index: z.number().int().min(0).optional().describe("Optional destination index."),
  },
  propose_plan: {
    title: z.string().min(1).describe("Short human-friendly title for this plan."),
    summary: z
      .string()
      .optional()
      .describe("Plain-language explanation of what this plan will change."),
    operations: z
      .array(PlanOperationSchema)
      .min(1)
      .max(500)
      .describe("Ordered list of operations to preview and apply once approved."),
  },
  apply_plan: {
    plan_id: z.string().min(1).describe("The plan_id returned by propose_plan."),
  },
  undo_last_batch: {
    batch_id: z
      .string()
      .min(1)
      .optional()
      .describe("Optional specific batch_id to verify before undoing the latest batch."),
  },
  export_html: {},
};

export const ExtensionToRelayMessageSchema = z.union([
  z.object({
    type: z.literal("hello"),
    deviceId: z.string().min(1),
    deviceSecret: z.string().min(1),
    extensionVersion: z.string().min(1),
  }),
  z.object({
    type: z.literal("ping"),
    ts: z.number(),
  }),
  z.object({
    type: z.literal("request_pairing_code"),
  }),
  z.object({
    type: z.literal("revoke_agent"),
    agentId: z.string().min(1),
  }),
  z.object({
    type: z.literal("rpc_response"),
    requestId: z.string().min(1),
    ok: z.literal(true),
    result: z.unknown(),
  }),
  z.object({
    type: z.literal("rpc_response"),
    requestId: z.string().min(1),
    ok: z.literal(false),
    error: z.object({
      code: z.string().min(1),
      message: z.string(),
    }),
  }),
]);

export const McpToolNameSchema = z.enum(MCP_TOOL_NAMES);
