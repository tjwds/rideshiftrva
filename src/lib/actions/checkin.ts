"use server";

import { prisma } from "@/lib/prisma";
import { FEEDBACK_MAX_LENGTH, type SubmitFeedbackResult } from "@/lib/feedback";

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const FEEDBACK_TOKEN = /^[a-f0-9]{64}$/i;

/**
 * Saves feedback on a check-in. Server Actions are callable directly by anyone,
 * so the caller must present the one-time `feedbackToken` the confirm page
 * issued for this check-in; the update is scoped to that id + token and clears
 * the token, so it cannot be replayed or pointed at another check-in.
 */
export async function submitFeedback(
  checkInId: unknown,
  feedbackToken: unknown,
  feedback: unknown,
): Promise<SubmitFeedbackResult> {
  if (
    typeof checkInId !== "string" ||
    typeof feedbackToken !== "string" ||
    typeof feedback !== "string" ||
    !OBJECT_ID.test(checkInId) ||
    !FEEDBACK_TOKEN.test(feedbackToken)
  ) {
    return { ok: false, error: "invalid" };
  }

  const trimmed = feedback.trim();
  if (!trimmed) return { ok: false, error: "empty" };
  if (trimmed.length > FEEDBACK_MAX_LENGTH) return { ok: false, error: "tooLong" };

  const { count } = await prisma.weeklyCheckIn.updateMany({
    where: { id: checkInId, feedbackToken },
    data: { feedback: trimmed, feedbackToken: null },
  });

  return count === 1 ? { ok: true } : { ok: false, error: "invalid" };
}
