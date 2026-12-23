import { NextResponse, type NextRequest } from "next/server";

// The request path as a header, so lib/viewer.ts's signed-out redirect can send /login a callbackUrl and a shared
// link survives the sign-in detour. A server action's POST names the page it came from in its Referer.
export function proxy(request: NextRequest) {
  let path = request.nextUrl.pathname + request.nextUrl.search;
  if (path.includes("[") || (request.method !== "GET" && request.method !== "HEAD")) {
    const referer = request.headers.get("referer");
    if (referer?.startsWith(request.nextUrl.origin)) path = referer.slice(request.nextUrl.origin.length);
    else if (path.includes("[")) path = "";
  }
  const headers = new Headers(request.headers);
  headers.set("x-orggrid-path", path);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: "/((?!api|_next/static|_next/image|orggrid-assets|.*\\..*).*)",
};
