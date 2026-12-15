"use client";

import { DocumentList } from "@/components/dashboard/DocumentList";
import { useDashboard } from "@/app/dashboard/layout";
import { useAuthStore } from "@/store/authStore";

export default function DashboardHomePage() {
  const { openCreateDialog, refreshTrigger } = useDashboard();
  const user = useAuthStore((s) => s.user);

  return (
    <DocumentList
      filter="all"
      heading={`Welcome back, ${user?.name.split(" ")[0] || "Writer"}`}
      subheading="Access your documents, recent collaborations, and shared workspaces."
      onCreateRequest={openCreateDialog}
      refreshTrigger={refreshTrigger}
    />
  );
}
