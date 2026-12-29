// AGENT_MAYA_VOICE_v1 (Todd 2026-12-29) - staff run the portal by voice in both silos. Moving a file's stage
// is two-step like the Ads tools: BF-Server returns a preview and a pending_action_id that stays in the agent
// session (never shown to the model); pending.confirm sends it when the staff member's latest message is a
// plain "yes". BI files are found and noted through BF-Server's BI proxies.
import { callBFServer } from "../../integrations/bfServerClient.js";
import type { PendingDraft, PreviewResult } from "./staffAdsTools.js";

type Result = { ok: boolean; [k: string]: unknown };
const s = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
async function call(path: string, body: Record<string, unknown>): Promise<Result> {
  try {
    const r = await callBFServer<Result>(path, { method: "POST", body });
    return r && typeof r === "object" ? r : { ok: false, error: "empty_response" };
  } catch {
    return { ok: false, error: "request_failed" };
  }
}
const tool = (name: string, description: string, properties: Record<string, unknown> = {}, required: string[] = []) => ({
  type: "function" as const,
  function: { name, description, parameters: { type: "object", properties: { ...properties, session_id: { type: "string", description: "Optional session id." } }, required } },
});

export const MOVE_STAGE_PATH = "/api/maya/staff/move-stage";

export async function applicationMoveStage(a: { application_id?: string; stage?: string; silo?: string; staff_user_id?: string; session_id?: string }): Promise<PreviewResult> {
  const application_id = s(a?.application_id);
  const stage = s(a?.stage);
  if (!application_id || !stage) return { ok: false, error: "application_id_and_stage_required" };
  const r = await call(MOVE_STAGE_PATH, { application_id, stage, silo: s(a?.silo), staff_user_id: s(a?.staff_user_id), session_id: s(a?.session_id) });
  if (!r || r.ok === false) return { ok: false, error: s(r?.error) ?? "preview_failed", summary: s(r?.summary), stages: r?.stages };
  if (r.already === true) return { ok: true, already: true, summary: s(r.summary) };
  const pending: PendingDraft = {
    kind: "application.move_stage",
    path: MOVE_STAGE_PATH,
    payload: { silo: s(a?.silo), staff_user_id: s(a?.staff_user_id), session_id: s(a?.session_id) },
    token: s(r.pending_action_id) ?? null,
    tokenField: "pending_action_id",
    preview: s(r.summary) ?? `Move the file to ${stage}.`,
  };
  return { ok: true, __pending: pending };
}
export const APPLICATION_MOVE_STAGE_TOOL_DESCRIPTOR = tool("application.move_stage",
  "Move a file to another pipeline stage, in the silo the staff member is working in (BF or Boreal Risk Management). This only PREVIEWS the move: read the preview to the staff member and ask them to say yes. Nothing changes until they do. BF stages Maya can set: Received, In Review, Documents Required, Additional Steps Required, Off to Lender, Offer, Rejected (Accepted, Funded, Hold and Fraud are done in the portal). Boreal Risk Management stages are like new_application, documents_pending, under_review, quoted, approved, declined. Use the application id from the screen or from a find.",
  { application_id: { type: "string", description: "The file's id." }, stage: { type: "string", description: "The stage to move it to, as the staff member said it." } },
  ["application_id", "stage"]);

export async function biFind(a: { query?: string; session_id?: string }): Promise<Result> {
  const query = s(a?.query);
  if (!query) return { ok: false, error: "query_required" };
  return call("/api/maya/staff/bi-find", { query, session_id: s(a?.session_id) });
}
export const BI_FIND_TOOL_DESCRIPTOR = tool("bi.find",
  "Find Boreal Risk Management (PGI) files and contacts by business, guarantor or person name. Returns up to 10 hits with ids, names and stages. To open one, use ui.navigate with path /silo/bi/pipeline/<id> for a file or /silo/bi/crm/contacts/<id> for a contact.",
  { query: { type: "string", description: "Name to search for." } }, ["query"]);

export async function biAddNote(a: { application_id?: string; body?: string; staff_user_id?: string; session_id?: string }): Promise<Result> {
  const application_id = s(a?.application_id);
  const body = s(a?.body);
  if (!application_id || !body) return { ok: false, error: "application_id_and_body_required" };
  return call("/api/maya/staff/bi-add-note", { application_id, body, staff_user_id: s(a?.staff_user_id), session_id: s(a?.session_id) });
}
export const BI_ADD_NOTE_TOOL_DESCRIPTOR = tool("bi.add_note",
  "Add a note to a Boreal Risk Management (PGI) file, in the staff member's words. Use crm.add_note for BF contacts.",
  { application_id: { type: "string", description: "The BI file's id." }, body: { type: "string", description: "The note." } },
  ["application_id", "body"]);
