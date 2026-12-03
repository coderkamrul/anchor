"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  createFile,
  ensureSeeded,
  listFiles,
  saveFile,
} from "@/lib/persistence";
import { isValidDoc, normalizeDoc } from "@/lib/model";
import { planOf, withinLimit } from "@/lib/plans";
import { useSession } from "@/lib/auth";
import DashboardShell, {
  useDashboard,
} from "@/components/dashboard/DashboardShell";
import FilesBrowser from "@/components/dashboard/FilesBrowser";

function FilesContent({ files, search, setSearch, refresh }) {
  const router = useRouter();
  const { showToast, openUpgrade, planId } = useDashboard();
  const [creating, setCreating] = useState(false);

  const activeCount = useMemo(
    () => (files ? files.filter((f) => !f.archived).length : 0),
    [files]
  );

  const handleNewFile = useCallback(async () => {
    if (creating) return;
    if (!withinLimit(planId, "maxFiles", activeCount)) {
      showToast(
        `The Free plan includes ${planOf(planId).maxFiles} files — upgrade for unlimited files`
      );
      openUpgrade();
      return;
    }
    setCreating(true);
    try {
      const meta = await createFile("Untitled");
      if (!meta) {
        showToast("Could not create file");
        return;
      }
      router.push(`/file/${meta.id}`);
    } finally {
      setCreating(false);
    }
  }, [creating, planId, activeCount, showToast, openUpgrade, router]);

  const handleImportJson = useCallback(
    async (picked) => {
      if (!picked) return;
      try {
        const text = await picked.text();
        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch {
          showToast("Invalid JSON file");
          return;
        }
        if (!isValidDoc(parsed)) {
          showToast("JSON is missing required pages or nodes");
          return;
        }
        const title =
          typeof parsed.title === "string" && parsed.title.trim()
            ? parsed.title.trim()
            : "Imported file";
        const meta = await createFile(title);
        if (!meta) {
          showToast("Import failed — could not create file");
          return;
        }
        await saveFile(
          meta.id,
          normalizeDoc(parsed, { id: meta.id, title: meta.title })
        );
        await refresh();
        showToast(`Imported ${meta.title}`);
      } catch (err) {
        showToast(`Import failed: ${err.message}`);
      }
    },
    [refresh, showToast]
  );

  return (
    <FilesBrowser
      files={files}
      mode="all"
      search={search}
      onSearchChange={setSearch}
      defaultView="grid"
      showToolbar={true}
      showSearchInput={true}
      showAccessFilter={true}
      onNewFile={handleNewFile}
      onImportJson={handleImportJson}
      onRefresh={refresh}
    />
  );
}

function AllFilesInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const { status, configured } = useSession();

  const [files, setFiles] = useState(null);
  const [search, setSearch] = useState(initialQuery);

  useEffect(() => {
    const nextQ = searchParams.get("q");
    if (typeof nextQ === "string") {
      setSearch(nextQ);
    }
  }, [searchParams]);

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

  const activeCount = useMemo(
    () => (files ? files.filter((f) => !f.archived).length : null),
    [files]
  );

  const authPending =
    status === "loading" || (configured && status === "signed-out");

  return (
    <DashboardShell
      title="All Files"
      subtitle="Full directory of active design files and shared projects"
      badge={
        activeCount !== null ? (
          <span className="inline-flex h-6 items-center rounded-[6px] border border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#232325] px-2 text-xs font-medium text-[#525252] dark:text-[#A1A1A6] tabular-nums">
            {activeCount} {activeCount === 1 ? "file" : "files"}
          </span>
        ) : null
      }
      search={search}
      onSearchChange={setSearch}
    >
      {authPending ? (
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-8 text-[13px] text-[#737373] dark:text-[#85858B]">
          Loading files
        </div>
      ) : (
        <FilesContent
          files={files}
          search={search}
          setSearch={setSearch}
          refresh={refresh}
        />
      )}
    </DashboardShell>
  );
}

export default function FilesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center bg-white dark:bg-[#141415] text-[13px] text-[#737373] dark:text-[#85858B]">
          Loading files
        </div>
      }
    >
      <AllFilesInner />
    </Suspense>
  );
}
