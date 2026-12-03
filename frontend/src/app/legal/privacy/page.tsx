import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Privacy policy",
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="December 2026">
      <p>
        This policy explains what Ledgerly collects, why, and the choices you
        have. It is a plain-language draft for the MVP and should be reviewed
        by legal counsel against the Nigeria Data Protection Act (NDPA) and
        applicable NDPC guidance before public launch.
      </p>

      <h2 className="pt-2 text-lg font-semibold">What we collect</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Your account:</strong> name, email address, phone number and a
          securely hashed password.
        </li>
        <li>
          <strong>Your business:</strong> business name, type, contact details,
          currency and time zone.
        </li>
        <li>
          <strong>Your records:</strong> customers, sales, payments and
          deliveries you choose to enter. Customer contact details are stored
          only so you can fulfil orders and follow up on payments — not for
          marketing.
        </li>
        <li>
          <strong>Technical data:</strong> minimal server logs used for security
          and error diagnosis. Passwords, session tokens and payment secrets are
          never logged.
        </li>
      </ul>

      <h2 className="pt-2 text-lg font-semibold">How it is protected</h2>
      <p>
        Data is transmitted over HTTPS, passwords are hashed with Argon2id, and
        every business&apos;s records are isolated so only your team can access
        them. Access is limited to the people you invite as members.
      </p>

      <h2 className="pt-2 text-lg font-semibold">Sharing</h2>
      <p>
        We do not sell your data or your customers&apos; data. Data is processed
        only by the infrastructure that runs Ledgerly (hosting and backups) and
        when required by law.
      </p>

      <h2 className="pt-2 text-lg font-semibold">Your choices</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Export your records at any time from Settings → Data export.</li>
        <li>
          Request correction or deletion of your account data by contacting{" "}
          <a
            href="mailto:support@ledgerly.app"
            className="font-semibold text-[var(--green)] underline-offset-2 hover:underline"
          >
            support@ledgerly.app
          </a>
          .
        </li>
        <li>
          Records you entered for your own business remain yours; we retain only
          what is necessary to operate the service and meet legal obligations.
        </li>
      </ul>

      <h2 className="pt-2 text-lg font-semibold">Retention &amp; backups</h2>
      <p>
        Automated database backups are retained for a limited period and tested
        periodically. When your account is deleted, personal data is removed
        from active systems within a documented retention window.
      </p>

      <p className="rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--bg)] p-3 text-sm text-[var(--text-secondary)]">
        Questions about this policy? Email support@ledgerly.app.
      </p>
    </LegalPage>
  );
}
