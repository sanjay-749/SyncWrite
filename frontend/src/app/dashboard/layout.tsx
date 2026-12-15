"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { CreateDocumentDialog } from "@/components/dashboard/CreateDocumentDialog";
import { Logo } from "@/components/layout/Logo";
import { Sidebar } from "@/components/layout/Sidebar";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { toast } from "@/store/toastStore";

interface DashboardContextValue {
  openCreateDialog: () => void;
  refreshTrigger: number;
}

const DashboardContext = createContext<DashboardContextValue>({
  openCreateDialog: () => undefined,
  refreshTrigger: 0,
});

export function useDashboard() {
  return useContext(DashboardContext);
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, initialized } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  useEffect(() => {
    if (initialized && !loading && !user) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname || "/dashboard")}`);
    }
  }, [initialized, loading, user, router, pathname]);

  async function handleCreateDocument(title: string) {
    try {
      const { document } = await api.documents.create({ title });
      setRefreshTrigger((n) => n + 1);
      toast(`Created "${document.title}"`, "success");
      router.push(`/documents/${document.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to create document", "error");
    }
  }

  if (!initialized || loading || !user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          <p className="text-sm text-slate-500">Loading workspace...</p>
        </div>
      </div>
    );
  }

  return (
    <DashboardContext.Provider
      value={{ openCreateDialog: () => setCreateOpen(true), refreshTrigger }}
    >
      <div className="min-h-screen flex bg-slate-50">
        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onCreateClick={() => setCreateOpen(true)}
        />

        <div className="flex-1 flex flex-col min-w-0">
          {/* Mobile Header */}
          <header className="lg:hidden sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Logo href="/dashboard" />
            <div className="w-9" />
          </header>

          <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
        </div>
      </div>

      <CreateDocumentDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateDocument}
      />
    </DashboardContext.Provider>
  );
}
