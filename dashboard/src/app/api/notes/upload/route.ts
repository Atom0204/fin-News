import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { checkDashboardPin } from "@/lib/auth";
import {
  getSupabaseAdmin,
  NOTES_BUCKET,
  OWNER_PROFILE_KEY,
} from "@/lib/supabase";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export async function POST(request: Request) {
  const denied = checkDashboardPin(request);
  if (denied) return denied;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase Storage is not configured on the server." },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No image file provided." },
        { status: 400 }
      );
    }

    const ext = ALLOWED_MIME[file.type.toLowerCase()];
    if (!ext) {
      return NextResponse.json(
        { error: "Only PNG, JPEG, WEBP, and GIF images are supported." },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image must be 5 MB or smaller." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const objectPath = `${OWNER_PROFILE_KEY}/${randomUUID()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from(NOTES_BUCKET)
      .upload(objectPath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error("Supabase storage upload error:", uploadError);
      return NextResponse.json(
        { error: "Failed to upload image to Supabase Storage." },
        { status: 500 }
      );
    }

    const { data: signedData } = await supabase.storage
      .from(NOTES_BUCKET)
      .createSignedUrl(objectPath, 60 * 60);

    return NextResponse.json({
      path: objectPath,
      signedUrl: signedData?.signedUrl ?? "",
    });
  } catch (err) {
    console.error("Upload route error:", err);
    return NextResponse.json(
      { error: "Unexpected error uploading image." },
      { status: 500 }
    );
  }
}
