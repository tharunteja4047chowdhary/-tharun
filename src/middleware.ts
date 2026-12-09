import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE_NAME, verifyDemoSessionToken } from "./lib/demo-session";

const PUBLIC_PATHS = ["/login", "/sos"];

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Let API routes handle their own 401/403 JSON responses cleanly
  if (pathname.startsWith("/api/")) {
    return NextResponse.next({ request });
  }

  // Fast-path: check signed HTTP-only Demo Session cookie first (<1ms, zero network)
  const demoSession = await verifyDemoSessionToken(
    request.cookies.get(DEMO_COOKIE_NAME)?.value
  );
  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-"));

  let supabaseResponse = NextResponse.next({ request });
  let user = null;
  let supabase = null;

  if (!demoSession && hasSupabaseCookie) {
    supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value)
            );
            supabaseResponse = NextResponse.next({ request });
            cookiesToSet.forEach(({ name, value, options }) =>
              supabaseResponse.cookies.set(name, value, options)
            );
          },
        },
      }
    );

    const { data } = await supabase.auth.getUser();
    user = data.user;
  }

  const isAuthenticated = Boolean(demoSession || user);
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (!isAuthenticated && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (isAuthenticated && pathname.startsWith("/login")) {
    if (demoSession) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      return NextResponse.redirect(url);
    }

    if (user && supabase) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", user.id)
        .maybeSingle();

      if (profile) {
        const url = request.nextUrl.clone();
        url.pathname = "/";
        return NextResponse.redirect(url);
      }
    }
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
