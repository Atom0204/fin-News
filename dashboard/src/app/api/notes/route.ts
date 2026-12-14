import { NextResponse } from "next/server";
import { checkDashboardPin } from "@/lib/auth";
import {
  getSupabaseAdmin,
  NOTES_BUCKET,
  OWNER_PROFILE_KEY,
  signNoteImagePaths,
} from "@/lib/supabase";
import { NoteItem, NoteLink } from "@/types/dashboard";

interface DbNoteRow {
  id: string;
  title: string;
  content: string;
  links: NoteLink[];
  image_paths: string[];
  tags: string[];
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

function normalizeLinks(content: string, explicitLinks: NoteLink[] = []): NoteLink[] {
  const seen = new Set<string>();
  const merged: NoteLink[] = [];

  for (const link of explicitLinks) {
    const cleanUrl = link.url?.trim();
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) continue;
    if (seen.has(cleanUrl)) continue;
    seen.add(cleanUrl);
    merged.push({ url: cleanUrl, label: link.label?.trim() || undefined });
  }

  const urlRegex = /https?:\/\/[^\s<>"')]+/gi;
  const matches = content.match(urlRegex) ?? [];
  for (const rawUrl of matches) {
    const cleanUrl = rawUrl.replace(/[.,;!?]+$/, "");
    if (!seen.has(cleanUrl)) {
      seen.add(cleanUrl);
      merged.push({ url: cleanUrl });
    }
  }

  return merged;
}

async function mapDbNote(
  row: DbNoteRow,
  supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>
): Promise<NoteItem> {
  const paths = Array.isArray(row.image_paths) ? row.image_paths : [];
  const imageUrls = await signNoteImagePaths(supabase, paths);
  return {
    id: row.id,
    title: row.title ?? "",
    content: row.content ?? "",
    links: Array.isArray(row.links) ? row.links : [],
    imagePaths: paths,
    imageUrls,
    tags: Array.isArray(row.tags) ? row.tags : [],
    isPinned: Boolean(row.is_pinned),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export async function GET(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { notes: [], persistedInCloud: false },
      { headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { data, error } = await supabase
      .from("notes")
      .select("*")
      .eq("profile_key", OWNER_PROFILE_KEY)
      .order("is_pinned", { ascending: false })
      .order("updated_at", { ascending: false });

    if (error) {
      console.error("Supabase GET notes error:", error);
      return NextResponse.json(
        { error: "Failed to fetch notes from database." },
        { status: 500 }
      );
    }

    const rows = (data ?? []) as DbNoteRow[];
    const notes = await Promise.all(rows.map((r) => mapDbNote(r, supabase)));

    return NextResponse.json(
      { notes, persistedInCloud: true },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Notes GET error:", err);
    return NextResponse.json(
      { error: "Unexpected error fetching notes." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured on the server." },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      content?: string;
      links?: NoteLink[];
      imagePaths?: string[];
      tags?: string[];
      isPinned?: boolean;
    };

    const title = (body.title ?? "").trim();
    const content = (body.content ?? "").trim();
    const imagePaths = Array.isArray(body.imagePaths) ? body.imagePaths : [];
    const links = normalizeLinks(content, body.links);
    const tags = Array.isArray(body.tags)
      ? body.tags.map((t) => t.trim()).filter(Boolean).slice(0, 8)
      : [];

    if (!title && !content && links.length === 0 && imagePaths.length === 0) {
      return NextResponse.json(
        { error: "Note cannot be completely empty." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from("notes")
      .insert({
        profile_key: OWNER_PROFILE_KEY,
        title,
        content,
        links,
        image_paths: imagePaths,
        tags,
        is_pinned: Boolean(body.isPinned),
        created_at: now,
        updated_at: now,
      })
      .select()
      .single();

    if (error || !data) {
      console.error("Supabase POST note error:", error);
      return NextResponse.json(
        { error: "Failed to save note." },
        { status: 500 }
      );
    }

    const note = await mapDbNote(data as DbNoteRow, supabase);
    return NextResponse.json({ note });
  } catch (err) {
    console.error("Notes POST error:", err);
    return NextResponse.json(
      { error: "Unexpected error creating note." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured on the server." },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      id?: string;
      title?: string;
      content?: string;
      links?: NoteLink[];
      imagePaths?: string[];
      tags?: string[];
      isPinned?: boolean;
    };

    if (!body.id) {
      return NextResponse.json(
        { error: "Note id is required." },
        { status: 400 }
      );
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (body.title !== undefined) patch.title = body.title.trim();
    if (body.content !== undefined) patch.content = body.content.trim();
    if (body.links !== undefined) {
      patch.links = normalizeLinks("", body.links);
    } else if (body.content !== undefined) {
      patch.links = normalizeLinks(body.content, []);
    }
    if (body.imagePaths !== undefined) {
      const nextPaths = Array.isArray(body.imagePaths) ? body.imagePaths : [];
      patch.image_paths = nextPaths;

      const { data: existing } = await supabase
        .from("notes")
        .select("image_paths")
        .eq("id", body.id)
        .eq("profile_key", OWNER_PROFILE_KEY)
        .maybeSingle();

      const oldPaths = Array.isArray(existing?.image_paths)
        ? (existing.image_paths as string[])
        : [];
      const removedPaths = oldPaths.filter((p) => !nextPaths.includes(p));
      if (removedPaths.length > 0) {
        await supabase.storage.from(NOTES_BUCKET).remove(removedPaths);
      }
    }
    if (body.tags !== undefined) {
      patch.tags = body.tags.map((t) => t.trim()).filter(Boolean).slice(0, 8);
    }
    if (body.isPinned !== undefined) patch.is_pinned = Boolean(body.isPinned);

    const { data, error } = await supabase
      .from("notes")
      .update(patch)
      .eq("id", body.id)
      .eq("profile_key", OWNER_PROFILE_KEY)
      .select()
      .single();

    if (error || !data) {
      console.error("Supabase PATCH note error:", error);
      return NextResponse.json(
        { error: "Failed to update note." },
        { status: 500 }
      );
    }

    const note = await mapDbNote(data as DbNoteRow, supabase);
    return NextResponse.json({ note });
  } catch (err) {
    console.error("Notes PATCH error:", err);
    return NextResponse.json(
      { error: "Unexpected error updating note." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured on the server." },
      { status: 503 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { error: "Query parameter 'id' is required." },
        { status: 400 }
      );
    }

    const { data: existing } = await supabase
      .from("notes")
      .select("image_paths")
      .eq("id", id)
      .eq("profile_key", OWNER_PROFILE_KEY)
      .maybeSingle();

    const paths = Array.isArray(existing?.image_paths)
      ? (existing.image_paths as string[])
      : [];

    if (paths.length > 0) {
      await supabase.storage.from(NOTES_BUCKET).remove(paths);
    }

    const { error } = await supabase
      .from("notes")
      .delete()
      .eq("id", id)
      .eq("profile_key", OWNER_PROFILE_KEY);

    if (error) {
      console.error("Supabase DELETE note error:", error);
      return NextResponse.json(
        { error: "Failed to delete note." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Notes DELETE error:", err);
    return NextResponse.json(
      { error: "Unexpected error deleting note." },
      { status: 500 }
    );
  }
}
