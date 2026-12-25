"use client";

import * as React from "react";
import Link from "next/link";
import { Download, HardDrive, RefreshCw, RotateCcw, Smartphone, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useSync } from "@/hooks/use-sync";
import { getQueue } from "@/offline/queue";
import { getLocalSales } from "@/offline/queue";
import { deviceReference, makeScope, type QueueOperation } from "@/offline/types";
import { downloadFile } from "@/lib/filters";
import { formatDateTime } from "@/lib/dates";
import { getStorageStatus, isStandalone, requestPersistentStorage, type StorageStatus } from "@/lib/platform";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";

const STATUS_LABEL: Record<QueueOperation["status"], string> = {
  pending: "Saved on this device",
  syncing: "Backing up…",
  failed: "Couldn't back up — will retry",
  conflict: "Action required",
};

function describe(op: QueueOperation): string {
  if (op.operation_type === "sale.create" || (op.operation_type as string) === "create_sale") {
    return `Sale ${deviceReference(op.entity_id)}`;
  }
  if (op.operation_type === "payment.create" || (op.operation_type as string) === "record_payment") {
    const amount = (op.payload as { amount?: string }).amount;
    return `Payment${amount ? ` of ${amount}` : ""}`;
  }
  return op.entity_type;
}

function formatBytes(bytes: number | null): string {
  if (bytes === null) return "—";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Settings → Device storage (PRD §8.2, Screen 12).
 *
 * Shows whether the browser agreed to keep Ledgerly's offline data, what is
 * waiting to be backed up, lets the user retry or discard entries the server
 * refused, and exports everything not yet backed up as a file.
 */
export function DeviceStorageCard() {
  const { user, business } = useAuth();
  const { syncNow, syncing, online, refreshCounts, lastSyncedAt } = useSync();
  const { toast } = useToast();
  const scope = makeScope(user?.id, business?.id);
  const [status, setStatus] = React.useState<StorageStatus | null>(null);
  const [ops, setOps] = React.useState<QueueOperation[]>([]);
  const [discarding, setDiscarding] = React.useState<QueueOperation | null>(null);
  const [installed, setInstalled] = React.useState(false);

  const load = React.useCallback(async () => {
    setStatus(await getStorageStatus());
    setOps(await getQueue().list(scope).catch(() => []));
    setInstalled(isStandalone());
  }, [scope]);

  React.useEffect(() => {
    void load();
  }, [load, syncing]);

  const askPersist = async () => {
    const granted = await requestPersistentStorage();
    toast({
      title: granted ? "Offline data protected" : "Not granted by this browser",
      description: granted
        ? "This browser will keep your saved records."
        : "Install the app to your home screen and back up regularly to keep records safe.",
      tone: granted ? "success" : "info",
    });
    void load();
  };

  const exportUnsynced = async () => {
    const sales = (await getLocalSales().list(scope)).filter((s) => s.status !== "synced");
    const payload = {
      exported_at: new Date().toISOString(),
      business: business ? { id: business.id, name: business.name } : null,
      note: "Records saved on this device that were not yet backed up to the server.",
      queue: ops,
      local_sales: sales,
    };
    const day = new Date().toISOString().slice(0, 10);
    downloadFile(`ledgerly-unsynced-${day}.json`, JSON.stringify(payload, null, 2), "application/json");
  };

  const retry = async (op: QueueOperation) => {
    await getQueue().retry(op.idempotency_key);
    await refreshCounts();
    void syncNow();
    void load();
  };

  const confirmDiscard = async () => {
    if (!discarding) return;
    await getQueue().discard(discarding.idempotency_key);
    setDiscarding(null);
    await refreshCounts();
    toast({ title: "Removed from this device", tone: "success" });
    void load();
  };

  const attention = ops.filter((op) => op.status === "conflict");
  const waiting = ops.filter((op) => op.status !== "conflict");

  return (
    <Card id="device-storage">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden /> Device storage
        </CardTitle>
        <CardDescription>
          Records saved on this device stay here until the server confirms it has backed them up.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-[13px] text-[var(--text-secondary)]">Protected from automatic clearing</dt>
            <dd className="mt-1 flex items-center gap-2">
              {status === null ? (
                "…"
              ) : status.persisted ? (
                <Badge tone="success" dot>
                  Yes
                </Badge>
              ) : (
                <>
                  <Badge tone="warning" dot>
                    Not yet
                  </Badge>
                  {status.supported && (
                    <Button variant="ghost" size="sm" onClick={askPersist}>
                      Protect
                    </Button>
                  )}
                </>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[13px] text-[var(--text-secondary)]">Last backed up</dt>
            <dd className="mt-1">{lastSyncedAt ? formatDateTime(lastSyncedAt, business?.timezone) : "Not in this session"}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-[var(--text-secondary)]">Waiting to back up</dt>
            <dd className="mt-1">{waiting.length}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-[var(--text-secondary)]">Space used</dt>
            <dd className="mt-1">{formatBytes(status?.usageBytes ?? null)}</dd>
          </div>
        </dl>

        {!installed && (
          <div className="flex items-start gap-3 rounded-[var(--radius-control)] bg-[var(--muted)] px-4 py-3 text-[13px] text-[var(--text)]">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              Phones can clear data for websites that aren&apos;t installed.{" "}
              <Link href="/install" className="font-semibold text-[var(--green)]">
                Install the app
              </Link>{" "}
              to keep offline records safer.
            </span>
          </div>
        )}

        {ops.length > 0 && (
          <ul className="divide-y divide-[var(--border)] rounded-[var(--radius-control)] border border-[var(--border)]">
            {[...attention, ...waiting].map((op) => (
              <li key={op.idempotency_key} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--text)]">{describe(op)}</p>
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    {STATUS_LABEL[op.status]} · saved {formatDateTime(op.created_at, business?.timezone)}
                  </p>
                  {op.status === "conflict" && op.last_error && (
                    <p className="mt-1 text-[13px] text-[var(--error)]">{op.last_error}</p>
                  )}
                </div>
                {op.status === "conflict" && (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => void retry(op)} icon={<RotateCcw className="h-4 w-4" aria-hidden />}>
                      Try again
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setDiscarding(op)} icon={<Trash2 className="h-4 w-4" aria-hidden />}>
                      Discard
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void syncNow()}
            loading={syncing}
            disabled={!online || ops.length === 0}
            icon={<RefreshCw className="h-4 w-4" aria-hidden />}
          >
            Back up now
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void exportUnsynced()}
            disabled={ops.length === 0}
            icon={<Download className="h-4 w-4" aria-hidden />}
          >
            Export unsynced records
          </Button>
        </div>
      </CardContent>

      <Dialog
        open={discarding !== null}
        onClose={() => setDiscarding(null)}
        title="Discard this record?"
        description="It will be removed from this device and never reach the server. Export it first if you may need it."
        dismissible={false}
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="outline" onClick={() => setDiscarding(null)}>
              Keep it
            </Button>
            <Button variant="danger" onClick={() => void confirmDiscard()}>
              Discard
            </Button>
          </div>
        }
      >
        {discarding && <p className="text-sm text-[var(--text)]">{describe(discarding)}</p>}
      </Dialog>
    </Card>
  );
}
