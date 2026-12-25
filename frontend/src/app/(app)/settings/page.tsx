"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Download,
  LifeBuoy,
  LogOut,
  Mail,
  Moon,
  Receipt,
  Send,
  Shield,
  Sun,
  UserRound,
  Users,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useBusinessSettings } from "@/hooks/use-business-settings";
import { useTheme } from "@/hooks/use-theme";
import { businessService } from "@/services/businesses";
import { authService } from "@/services/auth";
import { reportService } from "@/services/reports";
import { errorMessage } from "@/services/client";
import { downloadFile } from "@/lib/filters";
import { brand } from "@/lib/brand";
import {
  BUSINESS_TYPES,
  CURRENCY_OPTIONS,
  PAYMENT_METHODS,
  TIMEZONE_OPTIONS,
  paymentMethodLabel,
} from "@/lib/units";
import { PageHeader } from "@/components/shell/app-shell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label, FieldHint } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { DeviceStorageCard } from "@/components/settings/device-storage-card";

// ---------------------------------------------------------------------------
// Local form state helpers
// ---------------------------------------------------------------------------

interface ProfileForm {
  name: string;
  business_type: string;
  phone_number: string;
  email: string;
  address: string;
  currency_code: string;
  timezone: string;
}

function fromBusiness(business: {
  name: string;
  business_type: string;
  phone_number: string | null;
  email: string | null;
  address: string | null;
  currency_code: string;
  timezone: string;
}): ProfileForm {
  return {
    name: business.name,
    business_type: business.business_type,
    phone_number: business.phone_number ?? "",
    email: business.email ?? "",
    address: business.address ?? "",
    currency_code: business.currency_code,
    timezone: business.timezone,
  };
}

const EXPORTS = [
  { report: "sales", label: "Sales" },
  { report: "payments", label: "Payments received" },
  { report: "debts", label: "Outstanding balances" },
  { report: "customers", label: "Customers" },
  { report: "products", label: "Products" },
  { report: "deliveries", label: "Deliveries" },
] as const;

// ---------------------------------------------------------------------------
// Settings page (PRD §4.6 Screen 12)
// ---------------------------------------------------------------------------

export default function SettingsPage() {
  const { user, business, setBusiness, signOut } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const {
    settings,
    isLoading: settingsLoading,
    update: updateSettings,
  } = useBusinessSettings();

  // --- Business profile form ---
  const [profile, setProfile] = React.useState<ProfileForm | null>(
    business ? fromBusiness(business) : null,
  );
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [savingProfile, setSavingProfile] = React.useState(false);

  React.useEffect(() => {
    if (business) setProfile(fromBusiness(business));
  }, [business]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setProfileError(null);
    if (profile.name.trim().length < 2) {
      setProfileError("Business name must be at least 2 characters.");
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await businessService.update({
        name: profile.name.trim(),
        business_type: profile.business_type,
        phone_number: profile.phone_number || null,
        email: profile.email || null,
        address: profile.address || null,
        currency_code: profile.currency_code,
        timezone: profile.timezone,
      });
      setBusiness(updated);
      toast({ title: "Business profile saved", tone: "success" });
    } catch (error) {
      setProfileError(errorMessage(error));
    } finally {
      setSavingProfile(false);
    }
  };

  // --- Receipt preferences ---
  const [receiptSaving, setReceiptSaving] = React.useState(false);
  const [receiptFooter, setReceiptFooter] = React.useState("");
  const [receiptInited, setReceiptInited] = React.useState(false);

  React.useEffect(() => {
    if (settings && !receiptInited) {
      setReceiptFooter(settings.receipt_footer ?? "");
      setReceiptInited(true);
    }
  }, [settings, receiptInited]);

  const saveReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setReceiptSaving(true);
    try {
      await updateSettings({ receipt_footer: receiptFooter.trim() || null });
      toast({ title: "Receipt preferences saved", tone: "success" });
    } catch (error) {
      toast({
        title: "Could not save receipt preferences",
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setReceiptSaving(false);
    }
  };

  // --- Account (profile) form ---
  const [account, setAccount] = React.useState({ full_name: "", phone_number: "" });
  const [accountInited, setAccountInited] = React.useState(false);
  const [accountError, setAccountError] = React.useState<string | null>(null);
  const [savingAccount, setSavingAccount] = React.useState(false);

  React.useEffect(() => {
    if (user && !accountInited) {
      setAccount({
        full_name: user.full_name,
        phone_number: user.phone_number ?? "",
      });
      setAccountInited(true);
    }
  }, [user, accountInited]);

  const saveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountError(null);
    if (account.full_name.trim().length < 2) {
      setAccountError("Your name must be at least 2 characters.");
      return;
    }
    setSavingAccount(true);
    try {
      await authService.updateProfile({
        full_name: account.full_name.trim(),
        phone_number: account.phone_number || null,
      });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      toast({ title: "Profile updated", tone: "success" });
    } catch (error) {
      setAccountError(errorMessage(error));
    } finally {
      setSavingAccount(false);
    }
  };

  // --- Change password ---
  const [pw, setPw] = React.useState({
    current_password: "",
    new_password: "",
    confirm: "",
  });
  const [pwError, setPwError] = React.useState<string | null>(null);
  const [savingPw, setSavingPw] = React.useState(false);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (pw.new_password.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (pw.new_password !== pw.confirm) {
      setPwError("New passwords do not match.");
      return;
    }
    setSavingPw(true);
    try {
      await authService.changePassword({
        current_password: pw.current_password,
        new_password: pw.new_password,
      });
      setPw({ current_password: "", new_password: "", confirm: "" });
      toast({ title: "Password changed", tone: "success" });
    } catch (error) {
      setPwError(errorMessage(error));
    } finally {
      setSavingPw(false);
    }
  };

  // --- Team ---
  const membersQuery = useQuery({
    queryKey: ["business-members"],
    queryFn: () => businessService.members(),
    retry: false,
  });
  const [invite, setInvite] = React.useState({ email: "", role: "staff" });
  const [inviting, setInviting] = React.useState(false);

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite.email.trim()) return;
    setInviting(true);
    try {
      await businessService.inviteMember({
        email: invite.email.trim(),
        role: invite.role,
      });
      setInvite({ email: "", role: "staff" });
      toast({ title: "Invitation sent", tone: "success" });
      await membersQuery.refetch();
    } catch (error) {
      toast({
        title: "Could not send invitation",
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setInviting(false);
    }
  };

  // --- Data export ---
  const [exporting, setExporting] = React.useState<string | null>(null);
  const runExport = async (report: string, label: string) => {
    setExporting(report);
    try {
      const csv = await reportService.exportCsv({ report });
      downloadFile(`ledgerly-${report}-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      toast({ title: `${label} exported`, description: "Your CSV has been downloaded.", tone: "success" });
    } catch (error) {
      toast({ title: "Export failed", description: errorMessage(error), tone: "error" });
    } finally {
      setExporting(null);
    }
  };

  const input =
    "mt-1.5 w-full rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text)] outline-none transition focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green-ring)]";

  return (
    <div className="pb-6">
      <PageHeader
        title="Settings"
        description="Business details, receipts, your account and data."
      />

      <div className="grid gap-5">
        {/* ---------------- Business profile ---------------- */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[var(--green)]" aria-hidden />
              Business profile
            </CardTitle>
            <CardDescription>
              Shown on receipts and used for local date reporting.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!profile ? (
              <div className="grid gap-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-2/3" />
              </div>
            ) : (
              <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="biz-name" required>
                    Business name
                  </Label>
                  <Input
                    id="biz-name"
                    className={input}
                    value={profile.name}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="biz-type">Business type</Label>
                  <Select
                    id="biz-type"
                    className={input}
                    value={profile.business_type}
                    onChange={(e) =>
                      setProfile({ ...profile, business_type: e.target.value })
                    }
                  >
                    {BUSINESS_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="biz-currency">Currency</Label>
                  <Select
                    id="biz-currency"
                    className={input}
                    value={profile.currency_code}
                    onChange={(e) =>
                      setProfile({ ...profile, currency_code: e.target.value })
                    }
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="biz-phone">Phone</Label>
                  <Input
                    id="biz-phone"
                    type="tel"
                    className={input}
                    value={profile.phone_number}
                    onChange={(e) =>
                      setProfile({ ...profile, phone_number: e.target.value })
                    }
                    placeholder="+234…"
                  />
                </div>
                <div>
                  <Label htmlFor="biz-email">Email</Label>
                  <Input
                    id="biz-email"
                    type="email"
                    className={input}
                    value={profile.email}
                    onChange={(e) =>
                      setProfile({ ...profile, email: e.target.value })
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="biz-address">Address</Label>
                  <Textarea
                    id="biz-address"
                    className={input}
                    rows={2}
                    value={profile.address}
                    onChange={(e) =>
                      setProfile({ ...profile, address: e.target.value })
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="biz-tz">Time zone</Label>
                  <Select
                    id="biz-tz"
                    className={input}
                    value={profile.timezone}
                    onChange={(e) =>
                      setProfile({ ...profile, timezone: e.target.value })
                    }
                  >
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </Select>
                  <FieldHint>
                    Daily, weekly and monthly reports use this time zone.
                  </FieldHint>
                </div>
                {profileError && (
                  <p className="sm:col-span-2 text-sm text-[var(--error)]" role="alert">
                    {profileError}
                  </p>
                )}
                <div className="sm:col-span-2">
                  <Button type="submit" loading={savingProfile}>
                    Save business profile
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        {/* ---------------- Receipt preferences ---------------- */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-[var(--green)]" aria-hidden />
              Receipt preferences
            </CardTitle>
            <CardDescription>Footer message printed on receipts.</CardDescription>
          </CardHeader>
          <CardContent>
            {settingsLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <form onSubmit={saveReceipt} className="grid gap-4">
                <div>
                  <Label htmlFor="receipt-footer">Receipt footer</Label>
                  <Textarea
                    id="receipt-footer"
                    className={input}
                    rows={2}
                    value={receiptFooter}
                    onChange={(e) => setReceiptFooter(e.target.value)}
                    placeholder="Thank you for your business!"
                  />
                </div>
                <label className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-[var(--border)] px-3.5 py-3">
                  <span className="text-sm font-medium text-[var(--text)]">
                    Show business logo on receipt
                  </span>
                  <Switch
                    checked={settings?.receipt_show_logo ?? true}
                    onChange={(checked) =>
                      void updateSettings({ receipt_show_logo: checked }).catch(
                        (error) =>
                          toast({
                            title: "Could not save",
                            description: errorMessage(error),
                            tone: "error",
                          }),
                      )
                    }
                  />
                </label>
                <div>
                  <Label htmlFor="default-method">Default payment method</Label>
                  <Select
                    id="default-method"
                    className={input}
                    value={settings?.default_payment_method ?? ""}
                    onChange={(e) =>
                      void updateSettings({
                        default_payment_method: e.target.value || null,
                      }).catch((error) =>
                        toast({
                          title: "Could not save",
                          description: errorMessage(error),
                          tone: "error",
                        }),
                      )
                    }
                  >
                    <option value="">No default</option>
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {paymentMethodLabel(m)}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Button type="submit" loading={receiptSaving}>
                    Save receipt preferences
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        {/* ---------------- Appearance ---------------- */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {theme === "dark" ? (
                <Moon className="h-4 w-4 text-[var(--green)]" aria-hidden />
              ) : (
                <Sun className="h-4 w-4 text-[var(--green)]" aria-hidden />
              )}
              Appearance
            </CardTitle>
            <CardDescription>Choose how Ledgerly looks on this device.</CardDescription>
          </CardHeader>
          <CardContent>
            <div
              className="inline-flex rounded-[var(--radius-control)] border border-[var(--border)] p-1"
              role="group"
              aria-label="Theme"
            >
              <button
                type="button"
                onClick={() => setTheme("light")}
                aria-pressed={theme === "light"}
                className={`flex items-center gap-2 rounded-[var(--radius-control)] px-4 py-2 text-sm font-medium transition ${
                  theme === "light"
                    ? "bg-[var(--green)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text)]"
                }`}
              >
                <Sun className="h-4 w-4" aria-hidden /> Light
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                aria-pressed={theme === "dark"}
                className={`flex items-center gap-2 rounded-[var(--radius-control)] px-4 py-2 text-sm font-medium transition ${
                  theme === "dark"
                    ? "bg-[var(--green)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text)]"
                }`}
              >
                <Moon className="h-4 w-4" aria-hidden /> Dark
              </button>
            </div>
          </CardContent>
        </Card>

        {/* ---------------- Account ---------------- */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserRound className="h-4 w-4 text-[var(--green)]" aria-hidden />
              Your account
            </CardTitle>
            <CardDescription>
              {user?.email ?? "Signed in"} · you are signed in on this device.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <form onSubmit={saveAccount} className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="acc-name" required>
                  Full name
                </Label>
                <Input
                  id="acc-name"
                  className={input}
                  value={account.full_name}
                  onChange={(e) =>
                    setAccount({ ...account, full_name: e.target.value })
                  }
                  required
                />
              </div>
              <div>
                <Label htmlFor="acc-phone">Phone</Label>
                <Input
                  id="acc-phone"
                  type="tel"
                  className={input}
                  value={account.phone_number}
                  onChange={(e) =>
                    setAccount({ ...account, phone_number: e.target.value })
                  }
                />
              </div>
              {accountError && (
                <p className="sm:col-span-2 text-sm text-[var(--error)]" role="alert">
                  {accountError}
                </p>
              )}
              <div className="sm:col-span-2">
                <Button type="submit" variant="outline" loading={savingAccount}>
                  Update profile
                </Button>
              </div>
            </form>

            <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-3">
                <h3 className="text-sm font-semibold text-[var(--text)]">
                  Change password
                </h3>
              </div>
              <div>
                <Label htmlFor="pw-current" required>
                  Current password
                </Label>
                <Input
                  id="pw-current"
                  type="password"
                  autoComplete="current-password"
                  className={input}
                  value={pw.current_password}
                  onChange={(e) =>
                    setPw({ ...pw, current_password: e.target.value })
                  }
                  required
                />
              </div>
              <div>
                <Label htmlFor="pw-new" required>
                  New password
                </Label>
                <Input
                  id="pw-new"
                  type="password"
                  autoComplete="new-password"
                  className={input}
                  value={pw.new_password}
                  onChange={(e) => setPw({ ...pw, new_password: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label htmlFor="pw-confirm" required>
                  Confirm new password
                </Label>
                <Input
                  id="pw-confirm"
                  type="password"
                  autoComplete="new-password"
                  className={input}
                  value={pw.confirm}
                  onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
                  required
                />
              </div>
              {pwError && (
                <p className="sm:col-span-3 text-sm text-[var(--error)]" role="alert">
                  {pwError}
                </p>
              )}
              <div className="sm:col-span-3">
                <Button type="submit" variant="outline" loading={savingPw}>
                  Change password
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* ---------------- Team ---------------- */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--green)]" aria-hidden />
              Team members
            </CardTitle>
            <CardDescription>
              Everyone with access to this business&apos;s records.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {membersQuery.isLoading ? (
              <Skeleton className="h-16 w-full" />
            ) : membersQuery.isError ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Members could not be loaded right now.
              </p>
            ) : (
              <ul className="grid gap-2">
                {(membersQuery.data ?? []).map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border)] px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text)]">
                        {m.full_name ?? m.email ?? "Member"}
                      </p>
                      {m.email && m.full_name && (
                        <p className="truncate text-[13px] text-[var(--text-secondary)]">
                          {m.email}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge tone={m.role === "owner" ? "success" : "neutral"}>
                        {m.role}
                      </Badge>
                      {m.status !== "active" && (
                        <Badge tone="warning">{m.status}</Badge>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={sendInvite} className="flex flex-wrap items-end gap-3">
              <div className="min-w-[220px] flex-1">
                <Label htmlFor="invite-email">Invite by email</Label>
                <Input
                  id="invite-email"
                  type="email"
                  className={input}
                  value={invite.email}
                  onChange={(e) => setInvite({ ...invite, email: e.target.value })}
                  placeholder="teammate@example.com"
                  required
                />
              </div>
              <div>
                <Label htmlFor="invite-role">Role</Label>
                <Select
                  id="invite-role"
                  className={input}
                  value={invite.role}
                  onChange={(e) => setInvite({ ...invite, role: e.target.value })}
                >
                  <option value="admin">Admin</option>
                  <option value="staff">Staff</option>
                  <option value="viewer">Viewer</option>
                </Select>
              </div>
              <Button type="submit" variant="outline" loading={inviting} icon={<Send className="h-4 w-4" aria-hidden />}>
                Invite
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* ---------------- Device storage (PRD §8.2) ---------------- */}
        <DeviceStorageCard />

        {/* ---------------- Data export ---------------- */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="h-4 w-4 text-[var(--green)]" aria-hidden />
              Data export
            </CardTitle>
            <CardDescription>
              Download your records as CSV. Exports include every row your
              account can access.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {EXPORTS.map((item) => (
                <Button
                  key={item.report}
                  type="button"
                  variant="outline"
                  loading={exporting === item.report}
                  onClick={() => void runExport(item.report, item.label)}
                  icon={<Download className="h-4 w-4" aria-hidden />}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* ---------------- Help, legal, session ---------------- */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-[var(--green)]" aria-hidden />
              Help &amp; legal
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Link
              href={brand.helpRoute}
              className="flex items-center gap-3 rounded-[var(--radius-control)] border border-[var(--border)] px-3.5 py-3 text-sm font-medium text-[var(--text)] transition hover:border-[var(--green)]"
            >
              <LifeBuoy className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden />
              Help &amp; support
            </Link>
            <Link
              href={brand.privacyRoute}
              className="flex items-center gap-3 rounded-[var(--radius-control)] border border-[var(--border)] px-3.5 py-3 text-sm font-medium text-[var(--text)] transition hover:border-[var(--green)]"
            >
              <Shield className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden />
              Privacy policy
            </Link>
            <Link
              href={brand.termsRoute}
              className="flex items-center gap-3 rounded-[var(--radius-control)] border border-[var(--border)] px-3.5 py-3 text-sm font-medium text-[var(--text)] transition hover:border-[var(--green)]"
            >
              <Mail className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden />
              Terms of service
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex items-center gap-3 rounded-[var(--radius-control)] border border-[var(--error)] px-3.5 py-3 text-sm font-semibold text-[var(--error)] transition hover:bg-[var(--error-soft)]"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              Log out
            </button>
          </CardContent>
        </Card>

        {/* ---------------- Danger zone ---------------- */}
        <Card>
          <CardHeader>
            <CardTitle className="text-[var(--error)]">Account deletion</CardTitle>
            <CardDescription>
              Permanently deleting your account and business records is not yet
              available in the app. Until then, contact support to request
              deletion of your data.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}
