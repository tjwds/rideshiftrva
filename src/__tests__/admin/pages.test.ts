import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { count: vi.fn(), findMany: vi.fn() },
    goal: { count: vi.fn() },
    weeklyCheckIn: { count: vi.fn() },
    redemption: { groupBy: vi.fn() },
    reward: { findMany: vi.fn(), findUnique: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("next-intl/server", () => ({
  setRequestLocale: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
}));

vi.mock("@/lib/weeks", () => ({
  getCurrentWeekKey: vi.fn(() => "2026-W48"),
}));

vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@heroui/react", () => ({
  Button: () => null,
  Card: () => null,
  CardContent: () => null,
}));
vi.mock("@/components/admin/UserListItem", () => ({ UserListItem: () => null }));
vi.mock("@/components/admin/RewardListItem", () => ({
  RewardListItem: () => null,
}));
vi.mock("@/components/admin/RewardForm", () => ({ RewardForm: () => null }));

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import AdminPage from "@/app/[locale]/admin/page";
import AdminUsersPage from "@/app/[locale]/admin/users/page";
import AdminRewardsPage from "@/app/[locale]/admin/rewards/page";
import NewRewardPage from "@/app/[locale]/admin/rewards/new/page";
import EditRewardPage from "@/app/[locale]/admin/rewards/[id]/page";

const mockAuth = vi.mocked(auth);
const mockRedirect = vi.mocked(redirect);

const prismaMethods = [
  prisma.user.count,
  prisma.user.findMany,
  prisma.goal.count,
  prisma.weeklyCheckIn.count,
  prisma.redemption.groupBy,
  prisma.reward.findMany,
  prisma.reward.findUnique,
].map((fn) => vi.mocked(fn));

const reward = {
  id: "r1",
  title: "Free coffee",
  description: "One free coffee",
  businessName: "Cafe",
  businessLogo: null,
  businessUrl: null,
  couponCode: "SECRET-CODE",
  validFrom: new Date("2026-11-01"),
  validTo: new Date("2026-12-01"),
  maxRedemptions: null,
  active: true,
  _count: { redemptions: 0 },
};

const pages: Array<{ name: string; render: () => Promise<unknown> }> = [
  {
    name: "admin dashboard",
    render: () => AdminPage({ params: Promise.resolve({ locale: "en" }) }),
  },
  {
    name: "admin users",
    render: () =>
      AdminUsersPage({ params: Promise.resolve({ locale: "en" }) }),
  },
  {
    name: "admin rewards",
    render: () =>
      AdminRewardsPage({ params: Promise.resolve({ locale: "en" }) }),
  },
  {
    name: "admin new reward",
    render: () => NewRewardPage({ params: Promise.resolve({ locale: "en" }) }),
  },
  {
    name: "admin edit reward",
    render: () =>
      EditRewardPage({ params: Promise.resolve({ locale: "en", id: "r1" }) }),
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(prisma.user.count).mockResolvedValue(1 as never);
  vi.mocked(prisma.user.findMany).mockResolvedValue([] as never);
  vi.mocked(prisma.goal.count).mockResolvedValue(0 as never);
  vi.mocked(prisma.weeklyCheckIn.count).mockResolvedValue(0 as never);
  vi.mocked(prisma.redemption.groupBy).mockResolvedValue([] as never);
  vi.mocked(prisma.reward.findMany).mockResolvedValue([reward] as never);
  vi.mocked(prisma.reward.findUnique).mockResolvedValue(reward as never);
});

describe.each(pages)("$name page", ({ render }) => {
  it("redirects without querying when there is no session", async () => {
    mockAuth.mockResolvedValueOnce(null as never);
    await expect(render()).rejects.toThrow("NEXT_REDIRECT:/");
    expect(mockRedirect).toHaveBeenCalledWith("/");
    for (const fn of prismaMethods) expect(fn).not.toHaveBeenCalled();
  });

  it("redirects without querying for a non-admin session", async () => {
    mockAuth.mockResolvedValueOnce({
      user: { id: "u1", email: "user@example.com", isAdmin: false },
    } as never);
    await expect(render()).rejects.toThrow("NEXT_REDIRECT:/");
    expect(mockRedirect).toHaveBeenCalledWith("/");
    for (const fn of prismaMethods) expect(fn).not.toHaveBeenCalled();
  });

  it("renders for an admin session", async () => {
    mockAuth.mockResolvedValueOnce({
      user: { id: "a1", email: "admin@example.com", isAdmin: true },
    } as never);
    await expect(render()).resolves.toBeTruthy();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});
