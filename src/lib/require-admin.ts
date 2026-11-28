import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

/**
 * Server-side admin gate for admin pages.
 *
 * Each admin page must call this itself before reading any data. The check in
 * `admin/layout.tsx` is not enough on its own:
 * - On an RSC request, Next.js renders only the segments below the layouts the
 *   client says (via `Next-Router-State-Tree`) it already has, so the page
 *   renders without the layout running.
 * - On a full page load, the layout and page render concurrently; when the
 *   layout redirects, the 307 response body still carries the page's RSC
 *   payload.
 * Both were reproduced against `next start` on Next 16.2.12.
 * See https://nextjs.org/docs/app/guides/authentication#layouts-and-auth-checks
 */
export async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.isAdmin) redirect("/");
  return session;
}
