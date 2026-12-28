import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { UserError } from "@/lib/auth";

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string };

/** Runs a server action, refreshes the pages and returns a readable error. */
export async function act<T = undefined>(
  work: () => Promise<{ message?: string; data?: T } | void>,
): Promise<ActionResult<T>> {
  try {
    const result = await work();
    revalidatePath("/", "layout");
    return { ok: true, ...(result ?? {}) };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, error: error.issues[0]?.message ?? "Check the form." };
    }
    // redirect() and notFound() work by throwing.
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error(error);
    return { ok: false, error: "Something went wrong. Try again." };
  }
}

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
export const required = (label: string) =>
  z.string({ error: `${label} is required.` }).trim().min(1, `${label} is required.`).max(300, `${label} is too long.`);
export const optional = z.preprocess(blank, z.string().trim().max(1000, "That text is too long.").nullish()).transform((v) => v ?? null);
export const optionalId = z.preprocess(blank, z.uuid("Choose from the list.").nullish()).transform((v) => v ?? null);
export const optionalDate = z.preprocess(blank, z.iso.date("Enter a valid date.").nullish()).transform((v) => v ?? null);
export const id = z.uuid("That record was not found.");
