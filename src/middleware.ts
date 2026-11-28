import createMiddleware from "next-intl/middleware";
import { NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intlMiddleware = createMiddleware(routing);

export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip middleware for API routes and Next.js internals
  if (pathname.startsWith("/api/") || pathname.startsWith("/_next/")) {
    return;
  }

  return intlMiddleware(request);
}

export const config = {
  // `opengraph-image` is a root metadata route with no file extension; without
  // this exclusion next-intl redirects it to /en/opengraph-image, which 404s.
  matcher: ["/((?!_next|opengraph-image|.*\\..*).*)"],
};
