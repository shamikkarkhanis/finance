"use client";

import { useRef, useState } from "react";
import { Save, Download, Upload, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useEditorStore } from "@/lib/store/editor";

export function Toolbar() {
  const save = useEditorStore((s) => s.save);
  const exportJson = useEditorStore((s) => s.exportJson);
  const importJson = useEditorStore((s) => s.importJson);
  const clear = useEditorStore((s) => s.clear);
  const lastSavedAt = useEditorStore((s) => s.lastSavedAt);
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string>("");

  function handleExport() {
    const json = exportJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finance-model-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportClick() {
    fileRef.current?.click();
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const result = importJson(text);
    setStatus(result.ok ? "Imported" : result.error ?? "Import failed");
    setTimeout(() => setStatus(""), 2500);
    e.target.value = "";
  }

  function handleClear() {
    if (confirm("Remove all nodes and connections?")) {
      clear();
    }
  }

  function handleSave() {
    save();
    setStatus("Saved");
    setTimeout(() => setStatus(""), 1500);
  }

  const savedLabel = lastSavedAt
    ? `Saved ${timeAgo(lastSavedAt)}`
    : "Not saved yet";

  return (
    <header className="flex h-12 items-center justify-between border-b border-border bg-panel px-4">
      <div className="flex items-center gap-2">
        <Wallet className="h-5 w-5 text-primary" />
        <h1 className="text-sm font-semibold text-foreground">
          Finance Node Editor
        </h1>
      </div>
      <div className="flex items-center gap-2">
        <span className="mr-2 text-xs text-muted-foreground">
          {status || savedLabel}
        </span>
        <Button size="sm" variant="secondary" onClick={handleSave}>
          <Save className="h-4 w-4" /> Save
        </Button>
        <Button size="sm" variant="secondary" onClick={handleExport}>
          <Download className="h-4 w-4" /> Export
        </Button>
        <Button size="sm" variant="secondary" onClick={handleImportClick}>
          <Upload className="h-4 w-4" /> Import
        </Button>
        <Button size="sm" variant="destructive" onClick={handleClear}>
          <Trash2 className="h-4 w-4" /> Clear
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>
    </header>
  );
}

function timeAgo(ts: number): string {
  const secs = Math.round((Date.now() - ts) / 1000);
  if (secs < 5) return "just now";
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.round(secs / 60);
  return `${mins}m ago`;
}
