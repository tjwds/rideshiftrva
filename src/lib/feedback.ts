// Shared by the submitFeedback Server Action and the client FeedbackForm.
// Keep this module free of server-only imports.

export const FEEDBACK_MAX_LENGTH = 2000;

export type SubmitFeedbackResult =
  | { ok: true }
  | { ok: false; error: "invalid" | "empty" | "tooLong" };
