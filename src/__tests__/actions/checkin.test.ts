import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactElement, ReactNode } from "react";

// In-memory stand-in for the WeeklyCheckIn collection, so tests assert on what
// is actually stored rather than on which arguments a mock received.
type CheckInRow = {
  id: string;
  userId: string;
  weekKey: string;
  response: string | null;
  feedback: string | null;
  confirmToken: string | null;
  feedbackToken: string | null;
  respondedAt: Date | null;
};

const db = vi.hoisted(() => ({ checkIns: [] as CheckInRow[] }));

function matches(row: CheckInRow, where: Record<string, unknown>) {
  return Object.entries(where).every(([k, v]) => row[k as keyof CheckInRow] === v);
}

vi.mock("@/lib/prisma", () => ({
  prisma: {
    weeklyCheckIn: {
      findUnique: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        return db.checkIns.find((r) => matches(r, where)) ?? null;
      }),
      update: vi.fn(async ({ where, data }: { where: Record<string, unknown>; data: Partial<CheckInRow> }) => {
        const row = db.checkIns.find((r) => matches(r, where));
        if (!row) throw new Error("Record to update not found");
        Object.assign(row, data);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: { where: Record<string, unknown>; data: Partial<CheckInRow> }) => {
        const rows = db.checkIns.filter((r) => matches(r, where));
        rows.forEach((r) => Object.assign(r, data));
        return { count: rows.length };
      }),
    },
    reward: { findMany: vi.fn(async () => []) },
    user: { count: vi.fn(async () => 2) },
  },
}));

vi.mock("@/lib/email", () => ({ sendCouponEmails: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: vi.fn(async () => (key: string) => key),
  setRequestLocale: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@heroui/react", () => ({
  Card: () => null,
  CardHeader: () => null,
  CardContent: () => null,
  Button: () => null,
}));
vi.mock("@/components/FeedbackForm", () => ({ FeedbackForm: () => null }));

import { submitFeedback } from "@/lib/actions/checkin";
import { FEEDBACK_MAX_LENGTH } from "@/lib/feedback";
import { FeedbackForm } from "@/components/FeedbackForm";
import ConfirmPage from "@/app/[locale]/checkin/confirm/page";
import { prisma } from "@/lib/prisma";

// Ids from one cron run differ only by MongoDB's incrementing counter.
const ALICE_ID = "665f1a2b3c4d5e6f70000001";
const BOB_ID = "665f1a2b3c4d5e6f70000002";
const ALICE_TOKEN = "a".repeat(64);
const BOB_TOKEN = "b".repeat(64);

function row(overrides: Partial<CheckInRow>): CheckInRow {
  return {
    id: ALICE_ID,
    userId: "user-alice",
    weekKey: "2026-W47",
    response: "no",
    feedback: null,
    confirmToken: null,
    feedbackToken: null,
    respondedAt: new Date(),
    ...overrides,
  };
}

const byId = (id: string) => db.checkIns.find((r) => r.id === id)!;

beforeEach(() => {
  vi.clearAllMocks();
  db.checkIns = [
    row({ id: ALICE_ID, userId: "user-alice", feedbackToken: ALICE_TOKEN }),
    row({ id: BOB_ID, userId: "user-bob", feedbackToken: BOB_TOKEN, feedback: "Bob's original" }),
  ];
});

describe("submitFeedback", () => {
  it("saves feedback with the check-in's feedback token and consumes the token", async () => {
    const result = await submitFeedback(ALICE_ID, ALICE_TOKEN, "  Bus was late all week  ");

    expect(result).toEqual({ ok: true });
    expect(byId(ALICE_ID).feedback).toBe("Bus was late all week");
    expect(byId(ALICE_ID).feedbackToken).toBeNull();
  });

  it("does not update when no token is given", async () => {
    for (const token of [undefined, null, ""]) {
      expect(await submitFeedback(BOB_ID, token, "overwritten")).toEqual({ ok: false, error: "invalid" });
    }
    expect(byId(BOB_ID).feedback).toBe("Bob's original");
    expect(prisma.weeklyCheckIn.updateMany).not.toHaveBeenCalled();
  });

  it("does not update when the token is wrong", async () => {
    const result = await submitFeedback(BOB_ID, "c".repeat(64), "overwritten");

    expect(result).toEqual({ ok: false, error: "invalid" });
    expect(byId(BOB_ID).feedback).toBe("Bob's original");
    expect(byId(BOB_ID).feedbackToken).toBe(BOB_TOKEN);
  });

  it("does not update someone else's check-in with your own token", async () => {
    // Alice knows her own id + token and guesses Bob's id from it.
    const result = await submitFeedback(BOB_ID, ALICE_TOKEN, "overwritten");

    expect(result).toEqual({ ok: false, error: "invalid" });
    expect(byId(BOB_ID).feedback).toBe("Bob's original");
    expect(byId(ALICE_ID).feedback).toBeNull();
    expect(byId(ALICE_ID).feedbackToken).toBe(ALICE_TOKEN);
  });

  it("does not accept a token twice", async () => {
    await submitFeedback(ALICE_ID, ALICE_TOKEN, "first");
    const result = await submitFeedback(ALICE_ID, ALICE_TOKEN, "second");

    expect(result).toEqual({ ok: false, error: "invalid" });
    expect(byId(ALICE_ID).feedback).toBe("first");
  });

  it("does not update a check-in that was never issued a feedback token", async () => {
    db.checkIns.push(row({ id: "665f1a2b3c4d5e6f70000003", response: "yes", feedbackToken: null }));
    const result = await submitFeedback("665f1a2b3c4d5e6f70000003", ALICE_TOKEN, "x");

    expect(result).toEqual({ ok: false, error: "invalid" });
    expect(byId("665f1a2b3c4d5e6f70000003").feedback).toBeNull();
  });

  it("rejects feedback over the length cap without writing", async () => {
    const result = await submitFeedback(ALICE_ID, ALICE_TOKEN, "x".repeat(FEEDBACK_MAX_LENGTH + 1));

    expect(result).toEqual({ ok: false, error: "tooLong" });
    expect(byId(ALICE_ID).feedback).toBeNull();
    expect(byId(ALICE_ID).feedbackToken).toBe(ALICE_TOKEN);
    expect(prisma.weeklyCheckIn.updateMany).not.toHaveBeenCalled();
  });

  it("accepts feedback exactly at the length cap", async () => {
    const result = await submitFeedback(ALICE_ID, ALICE_TOKEN, "x".repeat(FEEDBACK_MAX_LENGTH));
    expect(result).toEqual({ ok: true });
  });

  it("rejects empty feedback", async () => {
    expect(await submitFeedback(ALICE_ID, ALICE_TOKEN, "   ")).toEqual({ ok: false, error: "empty" });
    expect(byId(ALICE_ID).feedbackToken).toBe(ALICE_TOKEN);
  });

  it("returns invalid instead of throwing for malformed ids and non-string input", async () => {
    expect(await submitFeedback("preview", ALICE_TOKEN, "x")).toEqual({ ok: false, error: "invalid" });
    expect(await submitFeedback({ not: "an id" }, ALICE_TOKEN, "x")).toEqual({ ok: false, error: "invalid" });
    expect(await submitFeedback(ALICE_ID, { in: [] }, "x")).toEqual({ ok: false, error: "invalid" });
    expect(await submitFeedback(ALICE_ID, ALICE_TOKEN, ["x"])).toEqual({ ok: false, error: "invalid" });
    expect(prisma.weeklyCheckIn.updateMany).not.toHaveBeenCalled();
  });
});

function findElement(node: ReactNode, type: unknown): ReactElement<Record<string, unknown>> | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, type);
      if (found) return found;
    }
    return null;
  }
  const el = node as ReactElement<{ children?: ReactNode }>;
  if (el.type === type) return el as ReactElement<Record<string, unknown>>;
  return findElement(el.props?.children, type);
}

async function renderConfirm(token: string, response: "yes" | "no") {
  return (await ConfirmPage({
    params: Promise.resolve({ locale: "en" }),
    searchParams: Promise.resolve({ token, response }),
  })) as ReactElement;
}

describe("confirm page → submitFeedback", () => {
  const CONFIRM_TOKEN = "d".repeat(64);

  beforeEach(() => {
    db.checkIns = [
      row({ id: ALICE_ID, response: null, respondedAt: null, confirmToken: CONFIRM_TOKEN }),
      row({ id: BOB_ID, userId: "user-bob", feedback: "Bob's original" }),
    ];
  });

  it("a 'no' response issues a one-time feedback token that the form can use, without a session", async () => {
    const page = await renderConfirm(CONFIRM_TOKEN, "no");

    const stored = byId(ALICE_ID);
    expect(stored.response).toBe("no");
    expect(stored.confirmToken).toBeNull();
    expect(stored.feedbackToken).toMatch(/^[a-f0-9]{64}$/);

    const form = findElement(page, FeedbackForm);
    expect(form?.props).toEqual({ checkInId: ALICE_ID, feedbackToken: stored.feedbackToken });

    const { checkInId, feedbackToken } = form!.props as { checkInId: string; feedbackToken: string };
    expect(await submitFeedback(checkInId, feedbackToken, "Rained every day")).toEqual({ ok: true });
    expect(byId(ALICE_ID).feedback).toBe("Rained every day");
    expect(byId(ALICE_ID).feedbackToken).toBeNull();

    // The same token can't be pointed at the neighbouring check-in.
    expect(await submitFeedback(BOB_ID, feedbackToken, "overwritten")).toEqual({ ok: false, error: "invalid" });
    expect(byId(BOB_ID).feedback).toBe("Bob's original");
  });

  it("a 'yes' response issues no feedback token and renders no form", async () => {
    const page = await renderConfirm(CONFIRM_TOKEN, "yes");

    expect(byId(ALICE_ID).feedbackToken).toBeNull();
    expect(findElement(page, FeedbackForm)).toBeNull();
  });
});
