"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  StickyNote,
  ImagePlus,
  Link2,
  Pin,
  PinOff,
  Trash2,
  ExternalLink,
  Search,
  Plus,
  X,
  Loader2,
  Cloud,
  HardDrive,
  Pencil,
  Check,
} from "lucide-react";
import { NoteItem, NoteLink } from "@/types/dashboard";
import { formatRelativeTime } from "@/lib/format";

const LOCAL_NOTES_KEY = "aurelia_local_notes_v1";

interface PendingImage {
  path: string;
  previewUrl: string;
}

interface NotesPanelProps {
  supabaseConfigured: boolean;
  isUnlocked: boolean;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

function extractUrlsFromText(text: string, existing: NoteLink[]): NoteLink[] {
  const seen = new Set(existing.map((l) => l.url));
  const merged = [...existing];
  const matches = text.match(/https?:\/\/[^\s<>"')]+/gi) ?? [];
  for (const raw of matches) {
    const clean = raw.replace(/[.,;!?]+$/, "");
    if (!seen.has(clean)) {
      seen.add(clean);
      merged.push({ url: clean });
    }
  }
  return merged;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

export function NotesPanel({
  supabaseConfigured,
  isUnlocked,
  apiFetch,
}: NotesPanelProps) {
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Composer state
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [links, setLinks] = useState<NoteLink[]>([]);
  const [linkUrlInput, setLinkUrlInput] = useState("");
  const [linkLabelInput, setLinkLabelInput] = useState("");
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [tagsInput, setTagsInput] = useState("");
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Edit & Lightbox state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editTagsInput, setEditTagsInput] = useState("");
  const [editLinks, setEditLinks] = useState<NoteLink[]>([]);
  const [editLinkUrlInput, setEditLinkUrlInput] = useState("");
  const [editLinkLabelInput, setEditLinkLabelInput] = useState("");
  const [editImages, setEditImages] = useState<PendingImage[]>([]);
  const [isUploadingEditImage, setIsUploadingEditImage] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);

  const loadLocalNotes = (): NoteItem[] => {
    try {
      const raw = window.localStorage.getItem(LOCAL_NOTES_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as NoteItem[];
    } catch {
      return [];
    }
  };

  const saveLocalNotes = (next: NoteItem[]) => {
    try {
      window.localStorage.setItem(LOCAL_NOTES_KEY, JSON.stringify(next));
    } catch {
      setError("Local storage quota reached; configure Supabase for full image storage.");
    }
  };

  const fetchNotes = useCallback(async () => {
    if (!isUnlocked) return;
    if (!supabaseConfigured) {
      setNotes(loadLocalNotes());
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/notes");
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Unable to load notes.");
        return;
      }
      const data = (await res.json()) as { notes?: NoteItem[] };
      setNotes(data.notes ?? []);
    } catch {
      setError("Network error while loading notes.");
    } finally {
      setIsLoading(false);
    }
  }, [apiFetch, isUnlocked, supabaseConfigured]);

  useEffect(() => {
    const id = setTimeout(() => {
      void fetchNotes();
    }, 0);
    return () => clearTimeout(id);
  }, [fetchNotes]);

  const uploadSingleFile = async (file: File): Promise<PendingImage | null> => {
    if (!file.type.startsWith("image/")) {
      setError("Only image files can be attached.");
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be 5 MB or smaller.");
      return null;
    }

    if (!supabaseConfigured) {
      const dataUrl = await fileToDataUrl(file);
      return { path: dataUrl, previewUrl: dataUrl };
    }

    const form = new FormData();
    form.append("file", file);
    const res = await apiFetch("/api/notes/upload", {
      method: "POST",
      body: form,
    });
    const data = (await res.json()) as {
      path?: string;
      signedUrl?: string;
      error?: string;
    };
    if (!res.ok || !data.path || !data.signedUrl) {
      setError(data.error ?? "Failed to upload image.");
      return null;
    }
    return { path: data.path, previewUrl: data.signedUrl };
  };

  const uploadImageFile = async (file: File) => {
    setIsUploadingImage(true);
    setError(null);
    try {
      const uploaded = await uploadSingleFile(file);
      if (uploaded) {
        setPendingImages((prev) => [...prev, uploaded]);
      }
    } catch {
      setError("Image upload failed.");
    } finally {
      setIsUploadingImage(false);
    }
  };

  const uploadEditImageFile = async (file: File) => {
    setIsUploadingEditImage(true);
    setError(null);
    try {
      const uploaded = await uploadSingleFile(file);
      if (uploaded) {
        setEditImages((prev) => [...prev, uploaded]);
      }
    } catch {
      setError("Image upload failed.");
    } finally {
      setIsUploadingEditImage(false);
    }
  };

  const handleEditPaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItems = items.filter((item) => item.type.startsWith("image/"));
    if (imageItems.length === 0) return;

    e.preventDefault();
    for (const item of imageItems) {
      const file = item.getAsFile();
      if (file) {
        await uploadEditImageFile(file);
      }
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItems = items.filter((item) => item.type.startsWith("image/"));
    if (imageItems.length === 0) return;

    e.preventDefault();
    for (const item of imageItems) {
      const file = item.getAsFile();
      if (file) {
        await uploadImageFile(file);
      }
    }
  };

  const handleAddLink = () => {
    const raw = linkUrlInput.trim();
    if (!raw) return;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    if (links.some((l) => l.url === normalized)) {
      setLinkUrlInput("");
      setLinkLabelInput("");
      setShowLinkInput(false);
      return;
    }
    setLinks((prev) => [
      ...prev,
      { url: normalized, label: linkLabelInput.trim() || undefined },
    ]);
    setLinkUrlInput("");
    setLinkLabelInput("");
    setShowLinkInput(false);
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanContent = content.trim();
    const mergedLinks = extractUrlsFromText(cleanContent, links);
    const parsedTags = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);

    if (
      !cleanTitle &&
      !cleanContent &&
      mergedLinks.length === 0 &&
      pendingImages.length === 0
    ) {
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      if (!supabaseConfigured) {
        const now = new Date().toISOString();
        const newLocal: NoteItem = {
          id: crypto.randomUUID(),
          title: cleanTitle,
          content: cleanContent,
          links: mergedLinks,
          imagePaths: pendingImages.map((img) => img.path),
          imageUrls: pendingImages.map((img) => img.previewUrl),
          tags: parsedTags,
          isPinned: false,
          createdAt: now,
          updatedAt: now,
        };
        const next = [newLocal, ...notes];
        setNotes(next);
        saveLocalNotes(next);
      } else {
        const res = await apiFetch("/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: cleanTitle,
            content: cleanContent,
            links: mergedLinks,
            imagePaths: pendingImages.map((img) => img.path),
            tags: parsedTags,
          }),
        });
        const data = (await res.json()) as { note?: NoteItem; error?: string };
        if (!res.ok || !data.note) {
          setError(data.error ?? "Failed to save note.");
          return;
        }
        setNotes((prev) => [data.note!, ...prev]);
      }

      setTitle("");
      setContent("");
      setLinks([]);
      setTagsInput("");
      setPendingImages([]);
      setShowLinkInput(false);
    } catch {
      setError("Failed to save note.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePin = async (note: NoteItem) => {
    const nextPinned = !note.isPinned;
    if (!supabaseConfigured) {
      const next = notes
        .map((n) =>
          n.id === note.id
            ? { ...n, isPinned: nextPinned, updatedAt: new Date().toISOString() }
            : n
        )
        .sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
      setNotes(next);
      saveLocalNotes(next);
      return;
    }

    try {
      const res = await apiFetch("/api/notes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: note.id, isPinned: nextPinned }),
      });
      if (res.ok) {
        const data = (await res.json()) as { note: NoteItem };
        setNotes((prev) =>
          prev
            .map((n) => (n.id === note.id ? data.note : n))
            .sort((a, b) => Number(b.isPinned) - Number(a.isPinned))
        );
      }
    } catch {
      setError("Could not update pin state.");
    }
  };

  const startEditingNote = (note: NoteItem) => {
    setEditingId(note.id);
    setEditTitle(note.title);
    setEditContent(note.content);
    setEditTagsInput(note.tags.join(", "));
    setEditLinks(note.links.map((l) => ({ ...l })));
    setEditLinkUrlInput("");
    setEditLinkLabelInput("");
    setEditImages(
      note.imagePaths.map((path, idx) => ({
        path,
        previewUrl: note.imageUrls[idx] ?? path,
      }))
    );
  };

  const handleAddEditLink = () => {
    const raw = editLinkUrlInput.trim();
    if (!raw) return;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    if (editLinks.some((l) => l.url === normalized)) {
      setEditLinkUrlInput("");
      setEditLinkLabelInput("");
      return;
    }
    setEditLinks((prev) => [
      ...prev,
      { url: normalized, label: editLinkLabelInput.trim() || undefined },
    ]);
    setEditLinkUrlInput("");
    setEditLinkLabelInput("");
  };

  const handleSaveEdit = async (note: NoteItem) => {
    const pendingEditLink = editLinkUrlInput.trim();
    const finalLinks = [...editLinks];
    if (pendingEditLink) {
      const normalized = /^https?:\/\//i.test(pendingEditLink)
        ? pendingEditLink
        : `https://${pendingEditLink}`;
      if (!finalLinks.some((l) => l.url === normalized)) {
        finalLinks.push({
          url: normalized,
          label: editLinkLabelInput.trim() || undefined,
        });
      }
    }

    // Also pick up any brand-new URLs added to editContent that weren't previously on the note
    const oldLinkSet = new Set(note.links.map((l) => l.url));
    const newlyExtracted = extractUrlsFromText(editContent, []).filter(
      (l) => !oldLinkSet.has(l.url)
    );
    for (const extra of newlyExtracted) {
      if (!finalLinks.some((l) => l.url === extra.url)) {
        finalLinks.push(extra);
      }
    }

    const parsedTags = editTagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);
    const nextPaths = editImages.map((img) => img.path);
    const nextUrls = editImages.map((img) => img.previewUrl);

    setIsSavingEdit(true);
    setError(null);
    if (!supabaseConfigured) {
      const next = notes.map((n) =>
        n.id === note.id
          ? {
              ...n,
              title: editTitle.trim(),
              content: editContent.trim(),
              links: finalLinks,
              imagePaths: nextPaths,
              imageUrls: nextUrls,
              tags: parsedTags,
              updatedAt: new Date().toISOString(),
            }
          : n
      );
      setNotes(next);
      saveLocalNotes(next);
      setEditingId(null);
      setIsSavingEdit(false);
      return;
    }

    try {
      const res = await apiFetch("/api/notes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: note.id,
          title: editTitle.trim(),
          content: editContent.trim(),
          links: finalLinks,
          imagePaths: nextPaths,
          tags: parsedTags,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { note: NoteItem };
        setNotes((prev) =>
          prev.map((n) => (n.id === note.id ? data.note : n))
        );
        setEditingId(null);
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Failed to update note.");
      }
    } catch {
      setError("Failed to update note.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    if (!supabaseConfigured) {
      const next = notes.filter((n) => n.id !== id);
      setNotes(next);
      saveLocalNotes(next);
      return;
    }

    try {
      const res = await apiFetch(`/api/notes?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setNotes((prev) => prev.filter((n) => n.id !== id));
      }
    } catch {
      setError("Failed to delete note.");
    }
  };

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q)) ||
        n.links.some(
          (l) =>
            l.url.toLowerCase().includes(q) ||
            (l.label ?? "").toLowerCase().includes(q)
        )
    );
  }, [notes, searchQuery]);

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-sand bg-surface">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-accent bg-header px-5 py-4 text-header-fg">
        <div>
          <div className="flex items-center gap-2">
            <StickyNote className="h-5 w-5 text-accent" />
            <h2 className="font-serif text-xl font-semibold text-header-fg">
              Quick Notes &amp; Clippings
            </h2>
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-header-fg/75">
            {supabaseConfigured ? (
              <>
                <Cloud className="h-3.5 w-3.5 text-gain" />
                <span>Synced to Supabase cloud database &amp; image storage</span>
              </>
            ) : (
              <>
                <HardDrive className="h-3.5 w-3.5 text-accent" />
                <span>
                  Local browser mode (add SUPABASE_URL &amp; SERVICE_ROLE_KEY for cloud sync)
                </span>
              </>
            )}
          </p>
        </div>

        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-header-fg/60" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes, tags, links..."
            className="w-full rounded-lg border border-header-border bg-header-control py-1.5 pl-8 pr-3 text-xs text-header-fg placeholder:text-header-fg/55 focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Composer */}
      <form
        onSubmit={handleCreateNote}
        className="border-b border-sand bg-canvas/60 p-4 sm:p-5"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title (optional, e.g. Q4 IT Sector Thesis)"
          className="mb-2 w-full rounded-lg border border-sand bg-surface px-3 py-2 text-base font-medium text-ink placeholder:text-slate/70 focus:border-accent focus:outline-none sm:text-sm"
        />

        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onPaste={handlePaste}
          rows={3}
          placeholder="Write a quick note, paste links, or press Ctrl+V to paste a screenshot..."
          className="w-full resize-y rounded-lg border border-sand bg-surface px-3 py-2 text-base leading-relaxed text-ink placeholder:text-slate/70 focus:border-accent focus:outline-none sm:text-sm"
        />

        {/* Pending Link Badges */}
        {links.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {links.map((link) => (
              <span
                key={link.url}
                className="inline-flex items-center gap-1.5 rounded-md border border-sand bg-surface px-2.5 py-1 text-xs text-ink"
              >
                <Link2 className="h-3 w-3 text-accent-text" />
                <span className="max-w-[200px] truncate">
                  {link.label || link.url}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLinks((prev) => prev.filter((l) => l.url !== link.url))
                  }
                  className="text-slate hover:text-loss"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Pending Pasted/Uploaded Image Previews */}
        {pendingImages.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-2">
            {pendingImages.map((img) => (
              <div
                key={img.path}
                className="group relative h-20 w-24 overflow-hidden rounded-lg border border-sand bg-surface"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.previewUrl}
                  alt="Attached note screenshot"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPendingImages((prev) =>
                      prev.filter((item) => item.path !== img.path)
                    )
                  }
                  className="absolute right-1 top-1 rounded-full bg-header/85 p-1 text-white hover:bg-loss"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Inline Add Link Sub-bar */}
        {showLinkInput && (
          <div className="mt-2.5 flex flex-col gap-2 rounded-xl border border-sand bg-surface p-3 sm:flex-row">
            <input
              type="url"
              value={linkUrlInput}
              onChange={(e) => setLinkUrlInput(e.target.value)}
              placeholder="https://example.com/report"
              className="flex-1 rounded-lg border border-sand bg-canvas px-3 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
            />
            <input
              type="text"
              value={linkLabelInput}
              onChange={(e) => setLinkLabelInput(e.target.value)}
              placeholder="Label (optional)"
              className="sm:w-40 rounded-lg border border-sand bg-canvas px-3 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddLink}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              Attach
            </button>
          </div>
        )}

        {/* Composer Toolbar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadImageFile(file);
                e.target.value = "";
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploadingImage}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-slate disabled:opacity-60"
            >
              {isUploadingImage ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-text" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5 text-accent-text" />
              )}
              <span>{isUploadingImage ? "Uploading..." : "Image"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowLinkInput((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-slate"
            >
              <Link2 className="h-3.5 w-3.5 text-accent-text" />
              <span>Add Link</span>
            </button>

            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="Tags (comma-separated)"
              className="w-36 rounded-lg border border-sand bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-slate/70 focus:border-accent focus:outline-none sm:w-44"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving || isUploadingImage}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            <span>{isSaving ? "Saving..." : "Save Note"}</span>
          </button>
        </div>

        {error && (
          <p className="mt-2.5 rounded-lg border border-loss/30 bg-loss-soft px-3 py-2 text-xs text-loss">
            {error}
          </p>
        )}
      </form>

      {/* Notes Feed */}
      <div className="divide-y divide-sand px-5">
        {isLoading && notes.length === 0 ? (
          <div className="space-y-3 py-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : filteredNotes.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate">
            {notes.length === 0
              ? "No notes saved yet. Write a quick note, paste a screenshot, or attach a link above."
              : "No notes match your search."}
          </div>
        ) : (
          filteredNotes.map((note) => {
            const isEditing = editingId === note.id;
            return (
              <article key={note.id} className="py-4">
                <div className="mb-1.5 flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Note title"
                        className="mb-2 w-full rounded-lg border border-sand bg-canvas px-2.5 py-1.5 text-sm font-semibold text-ink focus:border-accent focus:outline-none"
                      />
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        {note.isPinned && (
                          <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent-soft-fg">
                            Pinned
                          </span>
                        )}
                        {note.title && (
                          <h3 className="font-serif text-base font-semibold text-ink">
                            {note.title}
                          </h3>
                        )}
                        <span className="font-mono text-[11px] text-slate">
                          {formatRelativeTime(note.updatedAt)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(note)}
                          disabled={isSavingEdit || isUploadingEditImage}
                          title="Save changes"
                          className="rounded-md bg-accent p-1.5 text-accent-fg hover:bg-accent-hover disabled:opacity-60"
                        >
                          {isSavingEdit ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          disabled={isSavingEdit}
                          title="Cancel"
                          className="rounded-md border border-sand p-1.5 text-slate hover:text-ink"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleTogglePin(note)}
                          title={note.isPinned ? "Unpin note" : "Pin note"}
                          className="rounded-md p-1.5 text-slate transition-colors hover:bg-muted hover:text-ink"
                        >
                          {note.isPinned ? (
                            <PinOff className="h-3.5 w-3.5 text-accent-text" />
                          ) : (
                            <Pin className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditingNote(note)}
                          title="Edit note"
                          className="rounded-md p-1.5 text-slate transition-colors hover:bg-muted hover:text-ink"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteNote(note.id)}
                          title="Delete note"
                          className="rounded-md p-1.5 text-slate transition-colors hover:bg-loss-soft hover:text-loss"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="space-y-3">
                    <textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      onPaste={handleEditPaste}
                      rows={3}
                      placeholder="Edit note or press Ctrl+V to paste a screenshot..."
                      className="w-full rounded-lg border border-sand bg-canvas px-2.5 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
                    />

                    {/* Edit Images */}
                    {editImages.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {editImages.map((img) => (
                          <div
                            key={img.path}
                            className="relative aspect-video overflow-hidden rounded-xl border border-sand bg-canvas"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.previewUrl}
                              alt="Editable attachment"
                              className="h-full w-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEditImages((prev) =>
                                  prev.filter((item) => item.path !== img.path)
                                )
                              }
                              title="Remove image"
                              className="absolute right-1.5 top-1.5 rounded-full bg-header/90 p-1 text-white hover:bg-loss"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Edit Links */}
                    {editLinks.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {editLinks.map((link) => (
                          <span
                            key={link.url}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-muted/70 px-2.5 py-1 text-xs text-ink"
                          >
                            <Link2 className="h-3 w-3 text-accent-text" />
                            <span className="max-w-[200px] truncate">
                              {link.label || link.url.replace(/^https?:\/\//i, "")}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditLinks((prev) =>
                                  prev.filter((l) => l.url !== link.url)
                                )
                              }
                              title="Remove link"
                              className="text-slate hover:text-loss"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Add Link & Image + Tags inside Edit Mode */}
                    <div className="flex flex-col gap-2 rounded-xl border border-sand bg-canvas/70 p-2.5 sm:flex-row sm:items-center">
                      <input
                        type="url"
                        value={editLinkUrlInput}
                        onChange={(e) => setEditLinkUrlInput(e.target.value)}
                        placeholder="Add link URL (https://...)"
                        className="flex-1 rounded-lg border border-sand bg-surface px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                      />
                      <input
                        type="text"
                        value={editLinkLabelInput}
                        onChange={(e) => setEditLinkLabelInput(e.target.value)}
                        placeholder="Label (optional)"
                        className="sm:w-32 rounded-lg border border-sand bg-surface px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddEditLink}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-sand bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:border-accent"
                      >
                        <Plus className="h-3 w-3 text-accent-text" />
                        <span>Link</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={editFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void uploadEditImageFile(file);
                          e.target.value = "";
                        }}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => editFileInputRef.current?.click()}
                        disabled={isUploadingEditImage}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-slate disabled:opacity-60"
                      >
                        {isUploadingEditImage ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-text" />
                        ) : (
                          <ImagePlus className="h-3.5 w-3.5 text-accent-text" />
                        )}
                        <span>{isUploadingEditImage ? "Uploading..." : "Add Image"}</span>
                      </button>

                      <input
                        type="text"
                        value={editTagsInput}
                        onChange={(e) => setEditTagsInput(e.target.value)}
                        placeholder="Tags (comma-separated)"
                        className="flex-1 rounded-lg border border-sand bg-surface px-2.5 py-1.5 text-xs text-ink placeholder:text-slate/70 focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    {note.content && (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">
                        {note.content}
                      </p>
                    )}

                    {/* Attached Images */}
                    {note.imageUrls.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {note.imageUrls.map((url, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setLightboxUrl(url)}
                            className="group relative aspect-video overflow-hidden rounded-xl border border-sand bg-canvas"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`Note attachment ${idx + 1}`}
                              className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Clickable Links */}
                    {note.links.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {note.links.map((link) => (
                          <a
                            key={link.url}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-muted/70 px-2.5 py-1 text-xs font-medium text-accent-text transition-colors hover:border-accent hover:bg-accent-soft"
                          >
                            <Link2 className="h-3 w-3 shrink-0" />
                            <span className="max-w-[240px] truncate">
                              {link.label || link.url.replace(/^https?:\/\//i, "")}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                          </a>
                        ))}
                      </div>
                    )}

                    {/* Tags */}
                    {note.tags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {note.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded border border-sand bg-canvas px-2 py-0.5 font-mono text-[10px] text-slate"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Image Lightbox Modal */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          <div className="relative max-h-[90vh] max-w-4xl">
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              className="absolute -right-2 -top-2 rounded-full bg-accent p-1.5 text-accent-fg"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxUrl}
              alt="Full size note screenshot"
              className="max-h-[86vh] rounded-xl border border-sand object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
}
