import { describe, expect, it } from "vitest";
import { OfflineQueue, type EnqueueInput } from "../queue";
import { createMemoryStorage } from "../memory-storage";
import { makeScope } from "../types";

const scopeA = makeScope("user-1", "biz-1");
const scopeB = makeScope("user-2", "biz-2");

function makeQueue() {
  return new OfflineQueue(createMemoryStorage());
}

function input(key: string, scope = scopeA): EnqueueInput {
  return {
    idempotency_key: key,
    scope,
    operation_type: "sale.create",
    entity_type: "sale",
    entity_id: `sale-${key}`,
    payload: { total_amount: "2000.00" },
  };
}

describe("OfflineQueue", () => {
  it("enlists and lists operations for a scope", async () => {
    const queue = makeQueue();
    await queue.enqueue(input("op-1"));
    const ops = await queue.list(scopeA);
    expect(ops).toHaveLength(1);
    expect(ops[0].idempotency_key).toBe("op-1");
    expect(ops[0].status).toBe("pending");
  });

  it("isolates scopes (another business never sees this queue)", async () => {
    const queue = makeQueue();
    await queue.enqueue(input("op-1"));
    expect(await queue.list(scopeB)).toHaveLength(0);
    expect(await queue.count(scopeA)).toBe(1);
  });

  it("is idempotent: re-enqueueing the same key does not duplicate", async () => {
    const queue = makeQueue();
    await queue.enqueue(input("op-1"));
    await queue.enqueue(input("op-1"));
    expect(await queue.count(scopeA)).toBe(1);
  });

  it("removes an operation only after server confirmation (markSynced)", async () => {
    const queue = makeQueue();
    await queue.enqueue(input("op-1"));
    await queue.markSyncing("op-1");
    expect((await queue.get("op-1"))?.status).toBe("syncing");
    await queue.markSynced("op-1");
    expect(await queue.get("op-1")).toBeUndefined();
    expect(await queue.count(scopeA)).toBe(0);
  });

  it("keeps failed operations with attempt counts for retry", async () => {
    const queue = makeQueue();
    await queue.enqueue(input("op-1"));
    await queue.markFailed("op-1", "network down");
    const op = await queue.get("op-1");
    expect(op?.status).toBe("failed");
    expect(op?.attempts).toBe(1);
    expect(op?.last_error).toBe("network down");
    expect(await queue.pendingCount(scopeA)).toBe(1);
    expect(await queue.hasFailures(scopeA)).toBe(true);
  });

  it("returns in-flight ops to pending after a network failure", async () => {
    const queue = makeQueue();
    await queue.enqueue(input("op-1"));
    await queue.markSyncing("op-1");
    await queue.markPending("op-1", "timeout");
    const op = await queue.get("op-1");
    expect(op?.status).toBe("pending");
    expect(await queue.listRetryable(scopeA)).toHaveLength(1);
  });

  it("re-enqueueing a syncing operation resets it to pending", async () => {
    const queue = makeQueue();
    await queue.enqueue(input("op-1"));
    await queue.markSyncing("op-1");
    const again = await queue.enqueue(input("op-1"));
    expect(again.status).toBe("pending");
  });

  it("parks conflicts out of the retry list", async () => {
    const queue = makeQueue();
    await queue.enqueue(input("op-1"));
    await queue.markConflict("op-1", "Sale already exists on the server");
    expect(await queue.listRetryable(scopeA)).toHaveLength(0);
    expect(await queue.hasFailures(scopeA)).toBe(true);
    expect((await queue.get("op-1"))?.last_error).toContain("already exists");
  });

  it("counts pending, failed and in-flight entries as 'waiting to back up'", async () => {
    const queue = makeQueue();
    await queue.enqueue(input("op-1"));
    await queue.enqueue(input("op-2"));
    await queue.enqueue(input("op-3"));
    await queue.markSyncing("op-2");
    await queue.markConflict("op-3", "conflict");
    // A 'syncing' entry is not backed up until the server confirms it;
    // conflicts are counted separately as "action required".
    expect(await queue.pendingCount(scopeA)).toBe(2); // op-1 + op-2
  });
});
