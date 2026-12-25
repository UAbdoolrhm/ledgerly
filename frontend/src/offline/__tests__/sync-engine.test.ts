import { describe, expect, it, vi } from "vitest";
import { SyncEngine, toPushPayload } from "../sync-engine";
import { createMemoryStorage } from "../memory-storage";
import { getQueue } from "../queue";
import { makeScope, type QueueOperation } from "../types";
import { ApiError } from "@/services/client";
import type { SyncOperationPayload, SyncPushResponse } from "@/types/api";

const scope = makeScope("user-1", "biz-1");

async function setup(push: (ops: SyncOperationPayload[]) => Promise<SyncPushResponse>) {
  const storage = createMemoryStorage();
  const queue = getQueue(storage);
  await queue.enqueue({
    scope,
    idempotency_key: "key-0001",
    operation_type: "sale.create",
    entity_type: "sale",
    entity_id: "local-1",
    payload: { items: [] },
  });
  const engine = new SyncEngine({ storage, push });
  return { storage, queue, engine };
}

describe("SyncEngine", () => {
  it("removes an entry only after the server confirms it", async () => {
    const { queue, engine } = await setup(async (ops) => ({
      results: ops.map((o) => ({
        idempotency_key: o.idempotency_key,
        status: "applied" as const,
        operation_type: o.operation_type,
        entity_id: "server-1",
      })),
    }));
    expect(await engine.runSync(scope)).toBe(true);
    expect(await queue.list(scope)).toHaveLength(0);
  });

  it("treats a duplicate (already stored) as confirmed", async () => {
    const { queue, engine } = await setup(async (ops) => ({
      results: ops.map((o) => ({
        idempotency_key: o.idempotency_key,
        status: "duplicate" as const,
        operation_type: o.operation_type,
        entity_id: "server-1",
      })),
    }));
    await engine.runSync(scope);
    expect(await queue.list(scope)).toHaveLength(0);
  });

  it("keeps records and pauses when the session expired (401)", async () => {
    const { queue, engine } = await setup(async () => {
      throw new ApiError("unauthorized", "Not signed in", 401);
    });
    expect(await engine.runSync(scope)).toBe(false);
    const ops = await queue.list(scope);
    expect(ops).toHaveLength(1);
    expect(ops[0].status).toBe("pending");
    expect(ops[0].attempts).toBe(0);
    expect(engine.getState().sessionExpired).toBe(true);
  });

  it("marks business-rule rejections as action required instead of retrying", async () => {
    const { queue, engine } = await setup(async (ops) => ({
      results: ops.map((o) => ({
        idempotency_key: o.idempotency_key,
        status: "error" as const,
        operation_type: o.operation_type,
        error: { code: "payment_exceeds_balance", message: "Payment is more than the balance." },
      })),
    }));
    await engine.runSync(scope);
    const [op] = await queue.list(scope);
    expect(op.status).toBe("conflict");
    expect(op.last_error).toBe("Payment is more than the balance.");
    expect(engine.getState().actionRequired).toBe(true);
  });

  it("retries server errors automatically", async () => {
    const { queue, engine } = await setup(async (ops) => ({
      results: ops.map((o) => ({
        idempotency_key: o.idempotency_key,
        status: "error" as const,
        operation_type: o.operation_type,
        error: { code: "internal_error", message: "Operation failed." },
      })),
    }));
    await engine.runSync(scope);
    const [op] = await queue.list(scope);
    expect(op.status).toBe("failed");
    expect((await queue.listRetryable(scope)).map((o) => o.idempotency_key)).toEqual(["key-0001"]);
  });

  it("resends entries left 'syncing' by an interrupted run (app closed mid-sync)", async () => {
    const push = vi.fn(async (ops: SyncOperationPayload[]) => ({
      results: ops.map((o) => ({
        idempotency_key: o.idempotency_key,
        status: "applied" as const,
        operation_type: o.operation_type,
      })),
    }));
    const { queue, engine } = await setup(push);
    await queue.markSyncing("key-0001"); // simulate the interrupted run
    await engine.runSync(scope);
    expect(push).toHaveBeenCalledTimes(1);
    expect(await queue.list(scope)).toHaveLength(0);
  });
});

describe("toPushPayload", () => {
  it("upgrades entries queued by older app versions", () => {
    const legacy = {
      idempotency_key: "old-0001",
      scope,
      operation_type: "create_sale",
      entity_type: "sale",
      entity_id: "local-9",
      payload: { order_discount: "300.00", delivery_expected_date: "2026-12-20", items: [] },
      status: "pending",
      attempts: 0,
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
    } as unknown as QueueOperation;
    const out = toPushPayload(legacy);
    expect(out.operation_type).toBe("sale.create");
    expect(out.payload).toEqual({
      items: [],
      discount_amount: "300.00",
      expected_delivery_at: "2026-12-20",
    });
  });
});

describe("SyncEngine state", () => {
  it("clears 'syncing' even when there is nothing to send", async () => {
    const engine = new SyncEngine({
      storage: createMemoryStorage(),
      push: async () => ({ results: [] }),
    });
    await engine.runSync(scope);
    expect(engine.getState().syncing).toBe(false);
  });
});
