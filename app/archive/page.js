"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ArrowLeft } from "lucide-react";
import { ensureSeeded, listFiles } from "@/lib/persistence";
import { useSession } from "@/lib/auth";
import DashboardShell from "@/components/dashboard/DashboardShell";
import FilesBrowser from "@/components/dashboard/FilesBrowser";

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

export default function ArchivePage() {
  const router = useRouter();
  const { status, configured } = useSession();

  const [files, setFiles] = useState(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (status !== "loading" && configured && status === "signed-out") {
      router.replace("/login");
    }
  }, [configured, status, router]);

  const refresh = useCallback(async () => {
    const list = await listFiles();
    setFiles(list);
  }, []);

  useEffect(() => {
    if (status === "loading") return;
    if (configured && status !== "signed-in") return;
    let cancelled = false;
    (async () => {
      await ensureSeeded();
      const list = await listFiles();
      if (!cancelled) setFiles(list);
    })();
    return () => {
      cancelled = true;
    };
  }, [configured, status]);

  const archivedCount = useMemo(
    () => (files ? files.filter((f) => f.archived).length : null),
    [files]
  );

  const authPending =
    status === "loading" || (configured && status === "signed-out");

  const emptyState = (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B]/50 px-6 py-16 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] text-[#737373] dark:text-[#85858B]">
        <Archive size={16} strokeWidth={1.5} aria-hidden="true" />
      </div>
      <h2 className="text-sm font-medium text-[#171717] dark:text-[#EDEDED]">
        No archived files
      </h2>
      <p className="mt-1 max-w-sm text-[13px] text-[#525252] dark:text-[#A1A1A6]">
        Files you archive from Recents or All Files appear here and can be restored anytime.
      </p>
      <Link
        href="/files"
        className={`mt-4 inline-flex h-9 items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-4 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] focus-visible:outline-2 focus-visible:outline-[#0D99FF] ${TRANSITION_CLS}`}
      >
        <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
        <span>Back to All Files</span>
      </Link>
    </div>
  );

  return (
    <DashboardShell
      title="Archive"
      subtitle="Archived documents ready to restore or export as JSON"
      badge={
        archivedCount !== null ? (
          <span className="inline-flex h-6 items-center rounded-[6px] border border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#232325] px-2 text-xs font-medium text-[#525252] dark:text-[#A1A1A6] tabular-nums">
            {archivedCount} archived
          </span>
        ) : null
      }
      search={search}
      onSearchChange={setSearch}
    >
      {authPending ? (
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-8 text-[13px] text-[#737373] dark:text-[#85858B]">
          Loading archive
        </div>
      ) : (
        <FilesBrowser
          files={files}
          mode="archive"
          search={search}
          onSearchChange={setSearch}
          defaultView="grid"
          showToolbar={true}
          showSearchInput={true}
          showAccessFilter={false}
          onRefresh={refresh}
          emptyState={emptyState}
        />
      )}
    </DashboardShell>
  );
}
