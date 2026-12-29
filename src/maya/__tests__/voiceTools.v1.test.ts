// AGENT_MAYA_VOICE_v1 - a stage move and an SMS draft wait for a plain spoken "yes" in a later request.
import { beforeEach, afterAll, describe, expect, it } from "vitest";
import { dispatchTool } from "../dispatch.js";
import { _clearAllPendingActions } from "../pendingActions.js";
import { createBfServerFake } from "../../../test/bfServerFake.js";

process.env.JWT_SECRET = "voice-test-secret";
const realFetch = globalThis.fetch;
afterAll(() => { globalThis.fetch = realFetch; });
beforeEach(() => _clearAllPendingActions());
const ctx = { audience: "staff" as const, subject: "u-7", staffId: "u-7", sessionId: "s-voice", silo: "BI", requestId: "r1", latestUserMessage: "move acme to under review" };

describe("AGENT_MAYA_VOICE_v1", () => {
  it("moves a stage only after a later yes, keeping the pending id from the model", async () => {
    const fake = createBfServerFake();
    globalThis.fetch = fake.fetch;
    const preview = JSON.parse(await dispatchTool("application.move_stage", { application_id: "bi_1", stage: "under review" }, ctx));
    expect(preview).toMatchObject({ ok: true, awaiting_approval: true });
    expect(JSON.stringify(preview)).not.toContain("pa_1");
    expect(fake.calls[0].body).toMatchObject({ silo: "BI", staff_user_id: "u-7" });
    expect(fake.calls.filter((c) => c.body?.confirm === true)).toEqual([]);
    const yes = JSON.parse(await dispatchTool("pending.confirm", {}, { ...ctx, requestId: "r2", latestUserMessage: "Yes." }));
    expect(yes.ok).toBe(true);
    const confirm = fake.calls.filter((c) => c.body?.confirm === true);
    expect(confirm).toHaveLength(1);
    expect(confirm[0]).toMatchObject({ path: "/api/maya/staff/move-stage", body: { pending_action_id: "pa_1", staff_user_id: "u-7" } });
  });

  it("a spoken yes sends an SMS draft through sms-confirm", async () => {
    const fake = createBfServerFake();
    globalThis.fetch = fake.fetch;
    const draft = JSON.parse(await dispatchTool("comm.send_sms", { contact_id: "c1", body: "Hi Dana" }, { ...ctx, silo: "BF" }));
    expect(draft.awaiting_approval).toBe(true);
    expect(draft.preview).toContain("Hi Dana");
    await dispatchTool("pending.confirm", {}, { ...ctx, silo: "BF", requestId: "r2", latestUserMessage: "send it" });
    expect(fake.calls.some((c) => c.path === "/api/maya/staff/sms-confirm" && c.body?.pending_action_id === "sms_1")).toBe(true);
  });
});
