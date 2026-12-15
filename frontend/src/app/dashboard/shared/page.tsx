"use client";

import { DocumentList } from "@/components/dashboard/DocumentList";
import { useDashboard } from "@/app/dashboard/layout";

export default function SharedDocumentsPage() {
  const { refreshTrigger } = useDashboard();

  return (
    <DocumentList
      filter="shared"
      heading="Shared with Me"
      subheading="Collaborative documents shared by other authors."
      refreshTrigger={refreshTrigger}
    />
  );
}
