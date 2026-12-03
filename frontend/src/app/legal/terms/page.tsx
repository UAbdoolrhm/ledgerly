import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms of service",
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated="December 2026">
      <p>
        These terms are a plain-language draft for the MVP and should be
        reviewed by legal counsel before public launch. By creating an account
        you agree to them.
      </p>

      <h2 className="pt-2 text-lg font-semibold">1. The service</h2>
      <p>
        Ledgerly is a digital business logbook for recording sales, customers,
        payments and deliveries. It is not an accounting, tax or banking
        service, and it does not process payments or hold funds on your behalf.
      </p>

      <h2 className="pt-2 text-lg font-semibold">2. Your account</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Provide accurate information and keep your password secret.</li>
        <li>
          You are responsible for everything recorded by members you invite to
          your business.
        </li>
        <li>
          Tell us promptly at support@ledgerly.app if you suspect unauthorized
          access.
        </li>
      </ul>

      <h2 className="pt-2 text-lg font-semibold">3. Your records</h2>
      <p>
        The data you enter belongs to you. You can export it at any time from
        Settings → Data export. Keep your own backups — Ledgerly maintains
        automated backups as a convenience, not as a guarantee.
      </p>

      <h2 className="pt-2 text-lg font-semibold">4. Acceptable use</h2>
      <p>
        Do not use Ledgerly to record unlawful activity, to access another
        business&apos;s data, or to interfere with the service. We may suspend
        accounts that put the service or other users at risk.
      </p>

      <h2 className="pt-2 text-lg font-semibold">5. Availability</h2>
      <p>
        We work to keep Ledgerly reliable, including offline recording when
        your internet is down. The service is provided “as is” without
        warranties beyond what the law requires, and we are not liable for
        indirect or consequential losses.
      </p>

      <h2 className="pt-2 text-lg font-semibold">6. Changes</h2>
      <p>
        We will notify you in-app of material changes to these terms. Continuing
        to use Ledgerly after changes take effect means you accept them.
      </p>

      <p className="rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--bg)] p-3 text-sm text-[var(--text-secondary)]">
        Questions about these terms? Email support@ledgerly.app.
      </p>
    </LegalPage>
  );
}
