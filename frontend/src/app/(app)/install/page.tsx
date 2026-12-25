"use client";

import { PageHeader } from "@/components/shell/app-shell";
import { InstallGuide } from "@/components/install/install-guide";
import { Card, CardContent } from "@/components/ui/card";
import { brand } from "@/lib/brand";

/** Install guide (PRD §4.6 Screen 13, Journey H). */
export default function InstallPage() {
  return (
    <div className="max-w-xl">
      <PageHeader
        title={`Install ${brand.name}`}
        description={`Put ${brand.name} on your home screen. It opens like an app and keeps working without internet — no app store needed.`}
      />
      <Card>
        <CardContent>
          <InstallGuide />
        </CardContent>
      </Card>
    </div>
  );
}
