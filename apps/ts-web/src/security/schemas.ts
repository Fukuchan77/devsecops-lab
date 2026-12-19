import { z } from "zod";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const SAFE_DISPLAY_NAME_PATTERN = /^[a-zA-Z0-9 _-]+$/;

export interface UserProfile {
  displayName: string;
  bio: string;
  websiteUrl: string;
  role: "user" | "admin";
}

export interface Note {
  id: number;
  owner: string;
  title: string;
}

export function isSafeHttpUrl(value: string): boolean {
  if (value.length === 0) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const SafeHttpUrlSchema = z
  .string()
  .trim()
  .max(2048, "URLは2048文字以内で入力してください。")
  .refine(isSafeHttpUrl, {
    message: "URLは http:// または https:// から始まる形式で入力してください。",
  });

export const ProfileUpdateSchema = z.strictObject({
  displayName: z
    .string()
    .trim()
    .min(1, "表示名は1文字以上で入力してください。")
    .max(40, "表示名は40文字以内で入力してください。")
    .regex(
      SAFE_DISPLAY_NAME_PATTERN,
      "表示名は英数字・スペース・ハイフン・アンダースコアのみ使用できます。",
    ),
  bio: z
    .string()
    .max(200, "自己紹介は200文字以内で入力してください。")
    .default(""),
  websiteUrl: z.union([z.literal(""), SafeHttpUrlSchema]).default(""),
});

export const NoteResponseSchema = z.object({
  id: z.number().int().positive(),
  owner: z.string().min(1),
  title: z.string().min(1),
});

export type ProfileUpdateResult =
  { ok: true; profile: UserProfile } | { ok: false; error: string };

function hasForbiddenOwnKey(value: unknown): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return Object.getOwnPropertyNames(value).some((key) =>
    FORBIDDEN_KEYS.has(key),
  );
}

export function applyProfileUpdate(
  current: UserProfile,
  rawInput: unknown,
): ProfileUpdateResult {
  if (hasForbiddenOwnKey(rawInput)) {
    return { ok: false, error: "不正なプロパティキーが検出されました。" };
  }

  const parsed = ProfileUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      error: firstIssue?.message ?? "入力内容が不正です。",
    };
  }

  return {
    ok: true,
    profile: {
      displayName: parsed.data.displayName,
      bio: parsed.data.bio,
      websiteUrl: parsed.data.websiteUrl,
      role: current.role,
    },
  };
}
