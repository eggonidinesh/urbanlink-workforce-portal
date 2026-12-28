import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  isConfigured,
  supabaseKey,
  supabaseUrl,
} from "@/lib/supabase/env";

const PUBLIC = ["/login", "/forgot-password", "/auth/confirm", "/connect"];

/** Refreshes the session and sends signed-out visitors to the login page. */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (!isConfigured) {
    return pathname === "/connect"
      ? NextResponse.next()
      : NextResponse.redirect(new URL("/connect", request.url));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers ?? {}).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  if (!data?.claims && !PUBLIC.includes(pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    }
    const login = new URL("/login", request.url);
    if (pathname !== "/") login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: [
    // Everything except static files and the scheduled job, which has its own key.
    "/((?!_next/static|_next/image|brand/|favicon.ico|api/cron/).*)",
  ],
};
