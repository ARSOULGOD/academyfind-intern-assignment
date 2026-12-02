import { NextResponse, type NextRequest } from "next/server";
import { redis } from "@/lib/upstash";

const LIMITS: Record<string, number> = {
  "/api/ask-institute": 5,
  "/api/institutes": 20,
};

function sameOrigin(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  // Non-browser clients send no Sec-Fetch-Site; accept only a POST whose Origin matches Host.
  if (req.method !== "POST") return false;
  try {
    return new URL(req.headers.get("origin") ?? "").host === req.headers.get("host");
  } catch {
    return false;
  }
}

export async function proxy(req: NextRequest) {
  if (!sameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { pathname } = req.nextUrl;
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  const key = `rl:${pathname}:${ip}:${Math.floor(Date.now() / 60000)}`;
  const res = await redis([["INCR", key], ["EXPIRE", key, 60]]);
  if (res && Number(res[0]) > (LIMITS[pathname] ?? 20)) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }
  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
