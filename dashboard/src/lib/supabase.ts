import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const NOTES_BUCKET = "note-images";
export const OWNER_PROFILE_KEY = "owner";

let adminClient: SupabaseClient | null = null;

function resolveSupabaseUrl(): string | undefined {
  return (
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    undefined
  );
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    resolveSupabaseUrl() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = resolveSupabaseUrl();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;

  if (!adminClient) {
    adminClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return adminClient;
}

export async function signNoteImagePaths(
  client: SupabaseClient,
  paths: string[]
): Promise<string[]> {
  if (paths.length === 0) return [];
  const { data, error } = await client.storage
    .from(NOTES_BUCKET)
    .createSignedUrls(paths, 60 * 60); // 1 hour expiry

  if (error || !data) return [];
  return data
    .map((entry) => entry.signedUrl)
    .filter((url): url is string => typeof url === "string" && url.length > 0);
}
