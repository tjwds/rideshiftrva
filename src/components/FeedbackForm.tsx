"use client";

import { Button } from "@heroui/react";
import { submitFeedback } from "@/lib/actions/checkin";
import { FEEDBACK_MAX_LENGTH } from "@/lib/feedback";
import { useState } from "react";
import { useTranslations } from "next-intl";

type Props =
  | { checkInId: string; feedbackToken: string; preview?: never }
  // Preview page: there is no real check-in, so submitting only shows the thank-you state.
  | { preview: true; checkInId?: never; feedbackToken?: never };

export function FeedbackForm(props: Props) {
  const t = useTranslations("feedback");
  const [feedback, setFeedback] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!feedback.trim() || pending) return;

    if (props.preview) {
      setSubmitted(true);
      return;
    }

    setPending(true);
    setError(null);
    try {
      const result = await submitFeedback(props.checkInId, props.feedbackToken, feedback);
      if (result.ok) {
        setSubmitted(true);
      } else {
        setError(result.error === "tooLong" ? t("tooLong", { max: FEEDBACK_MAX_LENGTH }) : t("error"));
      }
    } catch {
      setError(t("error"));
    } finally {
      setPending(false);
    }
  }

  if (submitted) {
    return <p className="text-sm text-green-600 font-medium" aria-live="polite">{t("thanks")}</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <label htmlFor="feedback" className="text-sm text-zinc-600">
        {t("label")}
      </label>
      <textarea
        id="feedback"
        value={feedback}
        onChange={(e) => setFeedback(e.target.value)}
        maxLength={FEEDBACK_MAX_LENGTH}
        rows={3}
        className="rounded-lg border border-zinc-200 px-3 py-2 text-sm"
        placeholder={t("placeholder")}
      />
      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" className="bg-zinc-100 text-zinc-700 self-start" size="sm" isDisabled={pending}>
        {t("submit")}
      </Button>
    </form>
  );
}
