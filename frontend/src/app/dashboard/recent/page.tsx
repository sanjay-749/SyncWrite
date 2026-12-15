"use client";

import { DocumentList } from "@/components/dashboard/DocumentList";
import { useDashboard } from "@/app/dashboard/layout";

export default function RecentDocumentsPage() {
  const { openCreateDialog, refreshTrigger } = useDashboard();

  return (
    <DocumentList
      filter="recent"
      heading="Recent Activity"
      subheading="Recently edited and updated documents across your workspace."
      onCreateRequest={openCreateDialog}
      refreshTrigger={refreshTrigger}
    />
  );
}
