"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FilePlus2,
  Layers,
  LayoutTemplate,
  Plus,
  Upload,
} from "lucide-react";
import {
  createBlankDoc,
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

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

function buildLandingFrameDoc(id, title) {
  const doc = createBlankDoc(id, title);
  doc.pages[0].background = "#F4F4F5";
  doc.nodes = {
    "frame-landing-hero": {
      id: "frame-landing-hero",
      type: "frame",
      name: "Desktop Hero",
      parentId: null,
      childIds: [
        "text-hero-eyebrow",
        "text-hero-title",
        "text-hero-subtitle",
        "frame-hero-cta",
        "rect-hero-preview",
      ],
      layout: { mode: "freeform" },
      position: { x: 80, y: 64 },
      size: { w: { kind: "fixed", px: 960 }, h: { kind: "fixed", px: 540 } },
      style: { fill: { kind: "solid", color: "#FFFFFF" }, radius: 16 },
    },
    "text-hero-eyebrow": {
      id: "text-hero-eyebrow",
      type: "text",
      name: "Eyebrow",
      parentId: "frame-landing-hero",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 64, y: 64 },
      size: { w: { kind: "fixed", px: 320 }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#0D99FF" } },
      text: { content: "Design System 2.0", fontSize: 13, fontWeight: 500, lineHeight: 1.4 },
    },
    "text-hero-title": {
      id: "text-hero-title",
      type: "text",
      name: "Headline",
      parentId: "frame-landing-hero",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 64, y: 96 },
      size: { w: { kind: "fixed", px: 440 }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#171717" } },
      text: {
        content: "Precision layouts built for product teams",
        fontSize: 36,
        fontWeight: 500,
        lineHeight: 1.15,
      },
    },
    "text-hero-subtitle": {
      id: "text-hero-subtitle",
      type: "text",
      name: "Subhead",
      parentId: "frame-landing-hero",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 64, y: 196 },
      size: { w: { kind: "fixed", px: 420 }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#525252" } },
      text: {
        content:
          "Compose vector artboards, bind shared tokens, and ship responsive components from one canvas.",
        fontSize: 15,
        fontWeight: 400,
        lineHeight: 1.5,
      },
    },
    "frame-hero-cta": {
      id: "frame-hero-cta",
      type: "frame",
      name: "Primary CTA",
      parentId: "frame-landing-hero",
      childIds: ["text-cta-label"],
      layout: {
        mode: "flex",
        direction: "row",
        gap: 8,
        padding: { h: 20, v: 12 },
        alignMain: "center",
        alignCross: "center",
      },
      position: { x: 64, y: 280 },
      size: { w: { kind: "fixed", px: 160 }, h: { kind: "fixed", px: 44 } },
      style: { fill: { kind: "solid", color: "#171717" }, radius: 8 },
    },
    "text-cta-label": {
      id: "text-cta-label",
      type: "text",
      name: "CTA Label",
      parentId: "frame-hero-cta",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 0, y: 0 },
      size: { w: { kind: "fit" }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#FFFFFF" } },
      text: { content: "Start designing", fontSize: 14, fontWeight: 500, lineHeight: 1.2 },
    },
    "rect-hero-preview": {
      id: "rect-hero-preview",
      type: "rect",
      name: "Product Frame",
      parentId: "frame-landing-hero",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 540, y: 64 },
      size: { w: { kind: "fixed", px: 356 }, h: { kind: "fixed", px: 412 } },
      style: { fill: { kind: "solid", color: "#F4F4F5" }, radius: 12 },
    },
  };
  doc.pages[0].rootNodeIds = ["frame-landing-hero"];
  return doc;
}

function buildComponentSheetDoc(id, title) {
  const doc = createBlankDoc(id, title);
  doc.pages[0].background = "#F4F4F5";
  doc.nodes = {
    "frame-sheet": {
      id: "frame-sheet",
      type: "frame",
      name: "Component Sheet",
      parentId: null,
      childIds: ["text-sheet-title", "frame-buttons-row", "frame-card-sample"],
      layout: { mode: "freeform" },
      position: { x: 80, y: 64 },
      size: { w: { kind: "fixed", px: 760 }, h: { kind: "fixed", px: 480 } },
      style: { fill: { kind: "solid", color: "#FFFFFF" }, radius: 16 },
    },
    "text-sheet-title": {
      id: "text-sheet-title",
      type: "text",
      name: "Sheet Heading",
      parentId: "frame-sheet",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 48, y: 40 },
      size: { w: { kind: "fixed", px: 360 }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#171717" } },
      text: { content: "UI Component Primitives", fontSize: 22, fontWeight: 500, lineHeight: 1.25 },
    },
    "frame-buttons-row": {
      id: "frame-buttons-row",
      type: "frame",
      name: "Button Variants",
      parentId: "frame-sheet",
      childIds: ["btn-primary", "btn-accent", "btn-secondary"],
      layout: {
        mode: "flex",
        direction: "row",
        gap: 12,
        padding: { h: 0, v: 0 },
        alignMain: "start",
        alignCross: "center",
      },
      position: { x: 48, y: 100 },
      size: { w: { kind: "fixed", px: 440 }, h: { kind: "fixed", px: 48 } },
      style: { fill: { kind: "none" } },
    },
    "btn-primary": {
      id: "btn-primary",
      type: "frame",
      name: "Primary Button",
      parentId: "frame-buttons-row",
      childIds: ["btn-primary-txt"],
      layout: {
        mode: "flex",
        direction: "row",
        gap: 8,
        padding: { h: 16, v: 10 },
        alignMain: "center",
        alignCross: "center",
      },
      position: { x: 0, y: 0 },
      size: { w: { kind: "fixed", px: 128 }, h: { kind: "fixed", px: 40 } },
      style: { fill: { kind: "solid", color: "#171717" }, radius: 8 },
    },
    "btn-primary-txt": {
      id: "btn-primary-txt",
      type: "text",
      name: "Label",
      parentId: "btn-primary",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 0, y: 0 },
      size: { w: { kind: "fit" }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#FFFFFF" } },
      text: { content: "Primary", fontSize: 13, fontWeight: 500, lineHeight: 1.2 },
    },
    "btn-accent": {
      id: "btn-accent",
      type: "frame",
      name: "Accent Button",
      parentId: "frame-buttons-row",
      childIds: ["btn-accent-txt"],
      layout: {
        mode: "flex",
        direction: "row",
        gap: 8,
        padding: { h: 16, v: 10 },
        alignMain: "center",
        alignCross: "center",
      },
      position: { x: 0, y: 0 },
      size: { w: { kind: "fixed", px: 128 }, h: { kind: "fixed", px: 40 } },
      style: { fill: { kind: "solid", color: "#0D99FF" }, radius: 8 },
    },
    "btn-accent-txt": {
      id: "btn-accent-txt",
      type: "text",
      name: "Label",
      parentId: "btn-accent",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 0, y: 0 },
      size: { w: { kind: "fit" }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#FFFFFF" } },
      text: { content: "Action", fontSize: 13, fontWeight: 500, lineHeight: 1.2 },
    },
    "btn-secondary": {
      id: "btn-secondary",
      type: "frame",
      name: "Secondary Button",
      parentId: "frame-buttons-row",
      childIds: ["btn-secondary-txt"],
      layout: {
        mode: "flex",
        direction: "row",
        gap: 8,
        padding: { h: 16, v: 10 },
        alignMain: "center",
        alignCross: "center",
      },
      position: { x: 0, y: 0 },
      size: { w: { kind: "fixed", px: 128 }, h: { kind: "fixed", px: 40 } },
      style: { fill: { kind: "solid", color: "#F4F4F5" }, radius: 8 },
    },
    "btn-secondary-txt": {
      id: "btn-secondary-txt",
      type: "text",
      name: "Label",
      parentId: "btn-secondary",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 0, y: 0 },
      size: { w: { kind: "fit" }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#171717" } },
      text: { content: "Secondary", fontSize: 13, fontWeight: 500, lineHeight: 1.2 },
    },
    "frame-card-sample": {
      id: "frame-card-sample",
      type: "frame",
      name: "Surface Card",
      parentId: "frame-sheet",
      childIds: ["text-card-title", "text-card-body"],
      layout: { mode: "freeform" },
      position: { x: 48, y: 184 },
      size: { w: { kind: "fixed", px: 340 }, h: { kind: "fixed", px: 220 } },
      style: { fill: { kind: "solid", color: "#FAFAFA" }, radius: 12 },
    },
    "text-card-title": {
      id: "text-card-title",
      type: "text",
      name: "Card Title",
      parentId: "frame-card-sample",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 24, y: 24 },
      size: { w: { kind: "fixed", px: 280 }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#171717" } },
      text: { content: "Surface Token Card", fontSize: 16, fontWeight: 500, lineHeight: 1.3 },
    },
    "text-card-body": {
      id: "text-card-body",
      type: "text",
      name: "Card Body",
      parentId: "frame-card-sample",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 24, y: 56 },
      size: { w: { kind: "fixed", px: 280 }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#525252" } },
      text: {
        content: "Neutral card container on a 4px spacing grid with 12px corner radius.",
        fontSize: 13,
        fontWeight: 400,
        lineHeight: 1.5,
      },
    },
  };
  doc.pages[0].rootNodeIds = ["frame-sheet"];
  return doc;
}

const STARTER_TEMPLATES = [
  {
    id: "blank",
    title: "Blank Canvas",
    description: "Empty page ready for freeform or flex frames",
    Icon: FilePlus2,
  },
  {
    id: "landing",
    title: "Landing Frame",
    description: "Desktop hero artboard with typography and CTA",
    Icon: LayoutTemplate,
  },
  {
    id: "components",
    title: "Component Sheet",
    description: "Button variants and surface cards on a 4px grid",
    Icon: Layers,
  },
];

function RecentsContent({
  files,
  search,
  setSearch,
  configured,
  r2Configured,
  refresh,
}) {
  const router = useRouter();
  const { showToast, openUpgrade, planId } = useDashboard();
  const importInputRef = useRef(null);
  const [creatingId, setCreatingId] = useState(null);

  const activeFiles = useMemo(
    () => (files ? files.filter((f) => !f.archived) : []),
    [files]
  );
  const archivedCount = useMemo(
    () => (files ? files.filter((f) => f.archived).length : 0),
    [files]
  );

  const currentPlan = planOf(planId);
  const storageLabel = configured
    ? r2Configured
      ? "Cloudflare R2/D1"
      : "Cloudflare D1"
    : "Local";
  const storageDetail = configured
    ? r2Configured
      ? "D1 metadata and R2 media"
      : "D1 cloud persistence"
    : "Browser storage";

  const createFromTemplate = useCallback(
    async (templateId) => {
      if (creatingId) return;
      if (!withinLimit(planId, "maxFiles", activeFiles.length)) {
        showToast(
          `The Free plan includes ${currentPlan.maxFiles} files — upgrade for unlimited files`
        );
        openUpgrade();
        return;
      }

      setCreatingId(templateId);
      try {
        const title =
          templateId === "landing"
            ? "Landing Frame"
            : templateId === "components"
              ? "Component Sheet"
              : "Untitled";
        const meta = await createFile(title);
        if (!meta) {
          showToast("Could not create file");
          return;
        }

        if (templateId === "landing") {
          const doc = normalizeDoc(
            buildLandingFrameDoc(meta.id, meta.title),
            { id: meta.id, title: meta.title }
          );
          await saveFile(meta.id, doc);
        } else if (templateId === "components") {
          const doc = normalizeDoc(
            buildComponentSheetDoc(meta.id, meta.title),
            { id: meta.id, title: meta.title }
          );
          await saveFile(meta.id, doc);
        }

        router.push(`/file/${meta.id}`);
      } finally {
        setCreatingId(null);
      }
    },
    [
      creatingId,
      planId,
      activeFiles.length,
      currentPlan.maxFiles,
      showToast,
      openUpgrade,
      router,
    ]
  );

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
    <div className="space-y-8">
      {/* Workspace Summary Metrics Strip */}
      <section aria-label="Workspace summary">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
            <div className="text-xs font-normal text-[#737373] dark:text-[#85858B]">
              Active files
            </div>
            <div className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#171717] dark:text-[#EDEDED] tabular-nums">
              {files === null ? "—" : activeFiles.length}
            </div>
            <div className="mt-1 text-xs text-[#525252] dark:text-[#A1A1A6] tabular-nums">
              {planId === "pro"
                ? "Unlimited capacity"
                : `${Math.min(activeFiles.length, currentPlan.maxFiles)} of ${currentPlan.maxFiles} on Free`}
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
            <div className="text-xs font-normal text-[#737373] dark:text-[#85858B]">
              Archived
            </div>
            <div className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#171717] dark:text-[#EDEDED] tabular-nums">
              {files === null ? "—" : archivedCount}
            </div>
            <div className="mt-1 text-xs text-[#525252] dark:text-[#A1A1A6]">
              Restorable anytime
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
            <div className="text-xs font-normal text-[#737373] dark:text-[#85858B]">
              Storage mode
            </div>
            <div className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[#171717] dark:text-[#EDEDED] truncate">
              {storageLabel}
            </div>
            <div className="mt-1 text-xs text-[#525252] dark:text-[#A1A1A6] truncate">
              {storageDetail}
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
            <div className="text-xs font-normal text-[#737373] dark:text-[#85858B]">
              Plan
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-medium tracking-[-0.02em] text-[#171717] dark:text-[#EDEDED] tabular-nums">
                {currentPlan.name}
              </span>
              <button
                type="button"
                onClick={openUpgrade}
                className={`text-xs font-medium text-[#0070C9] dark:text-[#38A8FF] hover:underline focus-visible:outline-2 focus-visible:outline-[#0D99FF] rounded ${TRANSITION_CLS}`}
              >
                {planId === "pro" ? "Manage" : "Upgrade"}
              </button>
            </div>
            <div className="mt-1 text-xs text-[#525252] dark:text-[#A1A1A6] tabular-nums">
              {currentPlan.versionCap} versions per file
            </div>
          </div>
        </div>
      </section>

      {/* Quick-Start Bar & Starter Templates */}
      <section aria-label="Quick start" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-[#171717] dark:text-[#EDEDED]">
            Quick start
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                if (picked) handleImportJson(picked);
              }}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className={`inline-flex h-9 items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-3 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] focus-visible:outline-2 focus-visible:outline-[#0D99FF] ${TRANSITION_CLS}`}
            >
              <Upload size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>Import JSON</span>
            </button>
            <button
              type="button"
              disabled={Boolean(creatingId)}
              onClick={() => createFromTemplate("blank")}
              className={`inline-flex h-9 items-center gap-2 rounded-lg bg-[#171717] dark:bg-[#EDEDED] px-4 text-[13px] font-medium text-white dark:text-[#141415] hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#0D99FF] ${TRANSITION_CLS}`}
            >
              <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>New file</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {STARTER_TEMPLATES.map(({ id, title, description, Icon }) => {
            const busy = creatingId === id;
            return (
              <button
                key={id}
                type="button"
                disabled={Boolean(creatingId)}
                onClick={() => createFromTemplate(id)}
                className={`group flex items-start gap-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none hover:border-[#0D99FF]/70 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#0D99FF] ${TRANSITION_CLS}`}
              >
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#232325] text-[#525252] dark:text-[#A1A1A6] group-hover:text-[#0070C9] dark:group-hover:text-[#38A8FF] ${TRANSITION_CLS}`}>
                  <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] group-hover:text-[#0070C9] dark:group-hover:text-[#38A8FF] truncate ${TRANSITION_CLS}`}>
                      {busy ? `Creating ${title}` : title}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#525252] dark:text-[#A1A1A6] leading-relaxed">
                    {description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Files Browser */}
      <section aria-label="Recent files" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-sm font-medium text-[#171717] dark:text-[#EDEDED]">
            Recent files
          </h2>
          <Link
            href="/files"
            className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#525252] dark:text-[#A1A1A6] hover:text-[#171717] dark:hover:text-[#EDEDED] focus-visible:outline-2 focus-visible:outline-[#0D99FF] rounded ${TRANSITION_CLS}`}
          >
            <span>View all files</span>
            <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </Link>
        </div>

        <FilesBrowser
          files={files}
          mode="recents"
          search={search}
          onSearchChange={setSearch}
          defaultView="grid"
          showToolbar={true}
          showSearchInput={false}
          showAccessFilter={true}
          onNewFile={() => createFromTemplate("blank")}
          onRefresh={refresh}
          limit={search.trim() ? undefined : 8}
        />
      </section>
    </div>
  );
}

export default function RecentsPage() {
  const router = useRouter();
  const { status, configured, r2Configured } = useSession();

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

  const authPending =
    status === "loading" || (configured && status === "signed-out");

  return (
    <DashboardShell
      title="Recents"
      subtitle="Workspace summary, starter templates, and recently edited documents"
      search={search}
      onSearchChange={setSearch}
    >
      {authPending ? (
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-8 text-[13px] text-[#737373] dark:text-[#85858B]">
          Loading workspace
        </div>
      ) : (
        <RecentsContent
          files={files}
          search={search}
          setSearch={setSearch}
          configured={configured}
          r2Configured={r2Configured}
          refresh={refresh}
        />
      )}
    </DashboardShell>
  );
}
