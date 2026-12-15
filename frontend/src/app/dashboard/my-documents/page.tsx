"use client";

import { DocumentList } from "@/components/dashboard/DocumentList";
import { useDashboard } from "@/app/dashboard/layout";

export default function MyDocumentsPage() {
  const { openCreateDialog, refreshTrigger } = useDashboard();

  return (
    <DocumentList
      filter="owned"
      heading="My Documents"
      subheading="Documents you own and manage."
      onCreateRequest={openCreateDialog}
      refreshTrigger={refreshTrigger}
    />
  );
}
