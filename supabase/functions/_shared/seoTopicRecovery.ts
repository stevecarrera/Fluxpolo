// Puts topics that were left in "in_progress" by a crashed or timed-out run back in the queue.
// Takes the Supabase client as an argument so this file needs no imports of its own.

import { STALE_IN_PROGRESS_HOURS, planStaleRecovery, type StaleTopic } from "./seoPostHelpers.ts";

// deno-lint-ignore no-explicit-any
type SupabaseLike = any;

export interface StaleRecoveryResult {
  requeued: number;
  markedPublished: number;
  leftAsDraft: number;
}

export async function recoverStaleTopics(supabase: SupabaseLike, label: string): Promise<StaleRecoveryResult> {
  const result: StaleRecoveryResult = { requeued: 0, markedPublished: 0, leftAsDraft: 0 };
  try {
    const now = new Date();
    const cutoff = new Date(now.getTime() - STALE_IN_PROGRESS_HOURS * 60 * 60 * 1000).toISOString();

    const { data: stale, error: staleError } = await supabase
      .from("seo_topics")
      .select("id, slug, status, updated_at")
      .eq("status", "in_progress")
      .lt("updated_at", cutoff);
    if (staleError) throw staleError;

    const topics = (stale ?? []) as StaleTopic[];
    if (topics.length === 0) return result;

    const { data: posts, error: postsError } = await supabase
      .from("seo_posts")
      .select("slug, status")
      .in("slug", topics.map((topic) => topic.slug));
    if (postsError) throw postsError;

    const postStatusBySlug: Record<string, string> = {};
    for (const post of (posts ?? []) as { slug: string; status: string }[]) {
      // A published post wins if a slug somehow has more than one row.
      if (postStatusBySlug[post.slug] !== "published") postStatusBySlug[post.slug] = post.status;
    }

    const plan = planStaleRecovery(topics, postStatusBySlug, now);
    const updatedAt = now.toISOString();

    // The status filter keeps a topic that another run just picked up from being touched.
    if (plan.publishIds.length > 0) {
      const { error } = await supabase
        .from("seo_topics")
        .update({ status: "published", last_error: null, updated_at: updatedAt })
        .in("id", plan.publishIds)
        .eq("status", "in_progress");
      if (error) throw error;
      result.markedPublished = plan.publishIds.length;
    }
    if (plan.requeueIds.length > 0) {
      const { error } = await supabase
        .from("seo_topics")
        .update({ status: "queued", last_error: null, updated_at: updatedAt })
        .in("id", plan.requeueIds)
        .eq("status", "in_progress");
      if (error) throw error;
      result.requeued = plan.requeueIds.length;
    }
    result.leftAsDraft = plan.keepIds.length;

    console.log(
      `[${label}] Stale topic recovery: ${result.requeued} reset to queued, ` +
        `${result.markedPublished} marked published, ${result.leftAsDraft} left with a draft awaiting review`,
    );
  } catch (error) {
    // Recovery is best effort and must never stop a generation run.
    console.error(`[${label}] Stale topic recovery failed:`, error);
  }
  return result;
}
