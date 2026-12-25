"use client";

import * as React from "react";
import { Copy, MessageCircle, Share2 } from "lucide-react";
import { customerService } from "@/services/customers";
import { errorMessage } from "@/services/client";
import { whatsappLink } from "@/lib/phone";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";

/**
 * Balance reminder (PRD §10.3, Journey G).
 *
 * The server prepares the text and records that a reminder was prepared;
 * the user edits it if they like and sends it themselves from WhatsApp or
 * the share sheet. Nothing is ever sent automatically.
 *
 * The WhatsApp button is a plain link the user taps, so iPhone Safari does
 * not block it as a pop-up.
 */
export function ReminderDialog({
  open,
  onClose,
  customerId,
  phone,
  onPrepared,
}: {
  open: boolean;
  onClose: () => void;
  customerId: string;
  phone: string | null | undefined;
  onPrepared?: () => void;
}) {
  const { toast } = useToast();
  const [message, setMessage] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setFailed(null);
    customerService
      .prepareReminder(customerId)
      .then((reminder) => {
        if (cancelled) return;
        setMessage(reminder.message);
        onPrepared?.();
      })
      .catch((error) => {
        if (!cancelled) setFailed(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // onPrepared is a callback prop; re-preparing when it changes would double-log.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customerId]);

  const waHref = whatsappLink(phone, message);

  const share = async () => {
    try {
      await navigator.share({ text: message });
    } catch {
      /* user cancelled the share sheet */
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast({ title: "Message copied", tone: "success" });
    } catch {
      toast({ title: "Could not copy", description: "Select the text and copy it instead.", tone: "error" });
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Send a balance reminder"
      description="Check the message, then send it yourself. Ledgerly never sends messages for you."
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
          {canShare && (
            <Button variant="outline" onClick={share} disabled={loading || !message} icon={<Share2 className="h-4 w-4" aria-hidden />}>
              Share…
            </Button>
          )}
          <Button variant="outline" onClick={copy} disabled={loading || !message} icon={<Copy className="h-4 w-4" aria-hidden />}>
            Copy
          </Button>
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={loading || !message}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--green)] px-4 text-sm font-semibold text-white aria-disabled:pointer-events-none aria-disabled:opacity-50"
            >
              <MessageCircle className="h-4 w-4" aria-hidden /> Open WhatsApp
            </a>
          )}
        </div>
      }
    >
      {loading ? (
        <Skeleton className="h-28 w-full" />
      ) : failed ? (
        <p role="alert" className="text-sm text-[var(--error)]">
          {failed}
        </p>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="reminder-message">Message</Label>
          <Textarea
            id="reminder-message"
            rows={5}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          {!waHref && (
            <p className="text-[13px] text-[var(--text-secondary)]">
              This customer has no phone number, so WhatsApp can&apos;t be opened directly. Use Share or Copy.
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}
