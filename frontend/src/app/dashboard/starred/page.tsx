"use client";

import { DocumentList } from "@/components/dashboard/DocumentList";
import { useDashboard } from "@/app/dashboard/layout";

export default function StarredDocumentsPage() {
  const { openCreateDialog, refreshTrigger } = useDashboard();

  return (
    <DocumentList
      filter="starred"
      heading="Starred Documents"
      subheading="Quick access to your favorite and pinned documents."
      onCreateRequest={openCreateDialog}
      refreshTrigger={refreshTrigger}
    />
  );
}
