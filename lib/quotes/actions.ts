"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { describeActionError, type ActionResult } from "@/lib/members/errors";

const CreateQuoteSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Please enter a motivational quote or message.")
    .max(1000, "Quotes must be 1,000 characters or less."),
  attribution: z
    .string()
    .trim()
    .max(150, "Attribution must be 150 characters or less.")
    .optional()
    .nullable(),
});

const UuidSchema = z.string().uuid("Invalid quote ID.");

export type LikeQuoteResult = ActionResult & { liked?: boolean };

/**
 * Creates a new motivational quote for the active user's organization.
 */
export async function createQuoteAction(input: {
  content: string;
  attribution?: string | null;
}): Promise<ActionResult> {
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    return { ok: false, error: "You must be signed in to post a quote." };
  }

  const parsed = CreateQuoteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid quote content." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("motivational_quotes").insert({
    org_id: access.membership.orgId,
    author_id: access.viewer.userId,
    content: parsed.data.content,
    attribution: parsed.data.attribution ? parsed.data.attribution : null,
  });

  if (error) {
    return { ok: false, error: describeActionError(error, "Could not post motivational quote.") };
  }

  revalidatePath("/quotes");
  revalidatePath("/");
  return { ok: true };
}

/**
 * Deletes a motivational quote.
 * RLS ensures only the author or an administrator can delete.
 */
export async function deleteQuoteAction(quoteId: string): Promise<ActionResult> {
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    return { ok: false, error: "Unauthorized." };
  }

  const parsed = UuidSchema.safeParse(quoteId);
  if (!parsed.success) {
    return { ok: false, error: "Invalid quote ID." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("motivational_quotes")
    .delete()
    .eq("id", parsed.data)
    .eq("org_id", access.membership.orgId);

  if (error) {
    return { ok: false, error: describeActionError(error, "Could not delete quote.") };
  }

  revalidatePath("/quotes");
  revalidatePath("/");
  return { ok: true };
}

/**
 * Toggles the pinned status of a quote. Restricted to Primary Admin and Administrator.
 */
export async function togglePinQuoteAction(quoteId: string, isPinned: boolean): Promise<ActionResult> {
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    return { ok: false, error: "Unauthorized." };
  }

  if (access.membership.role !== "primary_admin" && access.membership.role !== "administrator") {
    return { ok: false, error: "Only administrators can pin motivational quotes." };
  }

  const parsed = UuidSchema.safeParse(quoteId);
  if (!parsed.success) {
    return { ok: false, error: "Invalid quote ID." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("motivational_quotes")
    .update({ is_pinned: isPinned })
    .eq("id", parsed.data)
    .eq("org_id", access.membership.orgId);

  if (error) {
    return { ok: false, error: describeActionError(error, "Could not update pin status.") };
  }

  revalidatePath("/quotes");
  revalidatePath("/");
  return { ok: true };
}

/**
 * Toggles an Inspire / Like reaction on a motivational quote for the current user.
 */
export async function toggleLikeQuoteAction(quoteId: string): Promise<LikeQuoteResult> {
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    return { ok: false, error: "Unauthorized." };
  }

  const parsed = UuidSchema.safeParse(quoteId);
  if (!parsed.success) {
    return { ok: false, error: "Invalid quote ID." };
  }

  const supabase = await createClient();

  // Check if like exists
  const { data: existing, error: checkError } = await supabase
    .from("motivational_quote_reactions")
    .select("quote_id")
    .eq("quote_id", parsed.data)
    .eq("user_id", access.viewer.userId)
    .maybeSingle();

  if (checkError) {
    return { ok: false, error: describeActionError(checkError, "Could not check reaction status.") };
  }

  if (existing) {
    const { error: deleteError } = await supabase
      .from("motivational_quote_reactions")
      .delete()
      .eq("quote_id", parsed.data)
      .eq("user_id", access.viewer.userId);

    if (deleteError) {
      return { ok: false, error: describeActionError(deleteError, "Could not remove reaction.") };
    }

    revalidatePath("/quotes");
    return { ok: true, liked: false };
  } else {
    const { error: insertError } = await supabase
      .from("motivational_quote_reactions")
      .insert({
        quote_id: parsed.data,
        user_id: access.viewer.userId,
      });

    if (insertError) {
      return { ok: false, error: describeActionError(insertError, "Could not add reaction.") };
    }

    revalidatePath("/quotes");
    return { ok: true, liked: true };
  }
}
