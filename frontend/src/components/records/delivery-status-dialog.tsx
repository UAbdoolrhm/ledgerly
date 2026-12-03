"use client";

import * as React from "react";
import { deliveryService } from "@/services/deliveries";
import { errorMessage, fieldErrorsFrom } from "@/services/client";
import { DELIVERY_STATUSES, deliveryStatusLabel } from "@/lib/units";
import { useToast } from "@/components/ui/toast";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

/** Change a delivery status — the server records who/when in history. */
export function DeliveryStatusDialog({
  open,
  onClose,
  deliveryId,
  currentStatus,
  onUpdated,
}: {
  open: boolean;
  onClose: () => void;
  deliveryId: string;
  currentStatus: string;
  onUpdated: () => void;
}) {
  const { toast } = useToast();
  const [status, setStatus] = React.useState(currentStatus);
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setStatus(currentStatus);
      setNotes("");
      setError(null);
    }
  }, [open, currentStatus]);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await deliveryService.setStatus(deliveryId, status, notes.trim() || null);
      toast({ title: "Delivery updated", description: `Status: ${deliveryStatusLabel(status)}`, tone: "success" });
      onUpdated();
      onClose();
    } catch (err) {
      const mapped = fieldErrorsFrom(err);
      setError(Object.values(mapped)[0] ?? errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Update delivery"
      description="Every change is recorded with your name and time."
      dismissible={!saving}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} onClick={() => void submit()}>
            Save status
          </Button>
        </>
      }
    >
      {error && (
        <div role="alert" className="mb-4 rounded-[var(--radius-control)] bg-[var(--error-soft)] px-3.5 py-3 text-[13px] font-medium text-[var(--error)]">
          {error}
        </div>
      )}
      <div className="space-y-4">
        <div>
          <Label htmlFor="delivery-status">Status</Label>
          <Select
            id="delivery-status"
            className="mt-1.5"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {DELIVERY_STATUSES.filter((s) => s !== "not_required").map((option) => (
              <option key={option} value={option}>
                {deliveryStatusLabel(option)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="delivery-notes">Notes (optional)</Label>
          <Textarea
            id="delivery-notes"
            placeholder="e.g. handed to the rider"
            className="mt-1.5 min-h-[72px]"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </div>
    </Dialog>
  );
}
