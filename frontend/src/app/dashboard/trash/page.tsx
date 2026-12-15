"use client";

import { DocumentList } from "@/components/dashboard/DocumentList";
import { useDashboard } from "@/app/dashboard/layout";

export default function TrashPage() {
  const { refreshTrigger } = useDashboard();

  return (
    <DocumentList
      filter="trashed"
      heading="Trash"
      subheading="Restore deleted documents or remove them permanently."
      refreshTrigger={refreshTrigger}
    />
  );
}
