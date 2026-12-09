"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  CheckSquare,
  ChevronDown,
  Clock,
  FileUp,
  Hash,
  KeyRound,
  Link2,
  Mail,
  MousePointerClick,
  Palette,
  Phone,
  Search,
  SlidersHorizontal,
  ToggleRight,
  Type,
  AlignLeft,
  CircleDot,
  X,
  Plus,
} from "lucide-react";
import { INPUT_PRESETS } from "@/lib/input-presets";
import { useEditorStore } from "@/lib/store";

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "text", label: "Text" },
  { id: "choices", label: "Choices" },
  { id: "pickers", label: "Pickers" },
];

const KIND_ICONS = {
  text: Type,
  email: Mail,
  password: KeyRound,
  search: Search,
  number: Hash,
  url: Link2,
  tel: Phone,
  textarea: AlignLeft,
  select: ChevronDown,
  checkbox: CheckSquare,
  radio: CircleDot,
  switch: ToggleRight,
  range: SlidersHorizontal,
  date: Calendar,
  time: Clock,
  color: Palette,
  file: FileUp,
  submit: MousePointerClick,
};

function InputCardPreview({ preset }) {
  const k = preset.kind;
  if (k === "checkbox") {
    return (
      <div className="flex items-center gap-2 text-[11px] text-[var(--text-1)]">
        <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#146EE6] text-white text-[10px] font-bold">
          ✓
        </span>
        <span className="truncate">{preset.input.label}</span>
      </div>
    );
  }
  if (k === "radio") {
    return (
      <div className="flex flex-col gap-1 text-[11px] text-[var(--text-1)]">
        <div className="flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded-full border-4 border-[#146EE6] bg-white" />
          <span>Monthly</span>
        </div>
        <div className="flex items-center gap-1.5 opacity-70">
          <span className="h-3.5 w-3.5 rounded-full border border-[var(--line)] bg-white dark:bg-zinc-900" />
          <span>Yearly</span>
        </div>
      </div>
    );
  }
  if (k === "switch") {
    return (
      <div className="flex items-center justify-between w-full text-[11px] text-[var(--text-1)]">
        <span className="truncate">{preset.input.label}</span>
        <span className="relative inline-flex h-5 w-9 items-center rounded-full bg-[#146EE6]">
          <span className="h-4 w-4 translate-x-4.5 rounded-full bg-white shadow-sm" />
        </span>
      </div>
    );
  }
  if (k === "range") {
    return (
      <div className="w-full flex items-center gap-2">
        <div className="relative h-1.5 flex-1 rounded-full bg-zinc-200 dark:bg-zinc-700">
          <div className="h-1.5 w-3/5 rounded-full bg-[#146EE6]" />
          <div className="absolute left-[60%] top-1/2 -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white border-2 border-[#146EE6] shadow-xs" />
        </div>
      </div>
    );
  }
  if (k === "submit") {
    return (
      <div className="w-full h-8 rounded-md bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] text-[11px] font-semibold flex items-center justify-center">
        {preset.input.label}
      </div>
    );
  }
  if (k === "color") {
    return (
      <div className="w-full h-8 rounded-md border border-[var(--line)] bg-[var(--surface-content)] px-2 flex items-center gap-2 text-[11px] text-[var(--text-2)]">
        <span className="h-4 w-4 rounded bg-[#146EE6] border border-black/10" />
        <span className="font-mono">#146EE6</span>
      </div>
    );
  }
  if (k === "textarea") {
    return (
      <div className="w-full h-12 rounded-md border border-[var(--line)] bg-[var(--surface-content)] px-2.5 py-1.5 text-[11px] text-[var(--text-3)]">
        {preset.input.placeholder}
      </div>
    );
  }
  if (k === "select") {
    return (
      <div className="w-full h-8 rounded-md border border-[var(--line)] bg-[var(--surface-content)] px-2.5 flex items-center justify-between text-[11px] text-[var(--text-3)]">
        <span className="truncate">{preset.input.placeholder}</span>
        <ChevronDown size={12} />
      </div>
    );
  }
  return (
    <div
      className={`w-full h-8 rounded-md ${
        preset.dashed ? "border border-dashed" : "border"
      } border-[var(--line)] bg-[var(--surface-content)] px-2.5 flex items-center text-[11px] text-[var(--text-3)] truncate`}
    >
      {preset.input.placeholder || preset.input.label || preset.name}
    </div>
  );
}

export default function InputsDrawer() {
  const open = useEditorStore((s) => s.inputsDrawerOpen);
  const uiMode = useEditorStore((s) => s.uiMode);
  const setOpen = useEditorStore((s) => s.setInputsDrawerOpen);
  const insertInputNode = useEditorStore((s) => s.insertInputNode);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INPUT_PRESETS.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.kind.toLowerCase().includes(q) ||
        (p.input?.placeholder || "").toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  if (!open) return null;

  const isFullUi = uiMode === "full";

  return (
    <aside
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        top: isFullUi ? 52 : 62,
        left: isFullUi ? 296 : 68,
        height: isFullUi ? "calc(100vh - 64px)" : "calc(100vh - 74px)",
      }}
      className="fixed z-40 w-[300px] rounded-xl border border-[var(--line)] bg-[var(--surface-panel)] shadow-2xl flex flex-col overflow-hidden select-none animate-in fade-in slide-in-from-left-2 duration-150"
      aria-label="HTML Inputs Drawer"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)]">
        <div>
          <h2 className="text-[13px] font-semibold text-[var(--text-1)]">HTML Inputs</h2>
          <p className="text-[11px] text-[var(--text-3)]">
            Click or drag onto canvas
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close Inputs drawer"
          className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

      <div className="px-3.5 pt-3 pb-2.5 border-b border-[var(--line)] space-y-2.5">
        <div className="relative">
          <Search
            size={13}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-3)] pointer-events-none"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search inputs (email, date, select...)"
            className="h-8 w-full rounded-md border border-[var(--line)] bg-[var(--surface-content)] pl-8 pr-2.5 text-[12px] text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[#146EE6]"
          />
        </div>

        <div className="flex items-center gap-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                category === cat.id
                  ? "bg-[#146EE6] text-white"
                  : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
        {filtered.map((preset) => {
          const Icon = KIND_ICONS[preset.kind] || Type;
          return (
            <div
              key={preset.kind}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("application/x-anchor-input", preset.kind);
                e.dataTransfer.effectAllowed = "copy";
              }}
              onClick={() => insertInputNode(preset.kind)}
              className="group rounded-lg border border-[var(--line)] bg-[var(--surface-content)] p-2.5 hover:border-[#146EE6] hover:shadow-sm transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-1)]">
                  <Icon size={12} className="text-[#146EE6]" />
                  <span>{preset.name}</span>
                </div>
                <span className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-0.5 text-[10px] font-medium text-[#146EE6] transition-opacity">
                  <Plus size={11} />
                  Add
                </span>
              </div>
              <div className="pointer-events-none">
                <InputCardPreview preset={preset} />
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="py-12 text-center text-[12px] text-[var(--text-3)]">
            No matching input controls.
          </div>
        )}
      </div>
    </aside>
  );
}
