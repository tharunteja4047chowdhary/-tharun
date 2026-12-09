import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEMO_COOKIE_NAME, verifyDemoSessionToken } from "./demo-session";
import { createServerSupabaseClient } from "./supabase/server";

export type OperatorRole =
  | "Administrator"
  | "Emergency Operator"
  | "Logistics Manager"
  | "Viewer";

export interface AuthenticatedOperator {
  userId: string;
  phone: string;
  fullName: string;
  role: OperatorRole;
  isDemo?: boolean;
}

const VALID_ROLES: OperatorRole[] = [
  "Administrator",
  "Emergency Operator",
  "Logistics Manager",
  "Viewer",
];

/**
 * Verifies the Supabase session JWT via supabase.auth.getUser() first,
 * falling back to the signed httpOnly Demo session cookie when in Demo Mode.
 */
export async function requireAuthorizedOperator(
  allowedRoles?: OperatorRole[]
): Promise<
  | { ok: true; operator: AuthenticatedOperator }
  | { ok: false; response: NextResponse }
> {
  // Fast-path: check signed Demo session cookie first (<1ms)
  const cookieStore = await cookies();
  const demoToken = cookieStore.get(DEMO_COOKIE_NAME)?.value;
  const demoSession = await verifyDemoSessionToken(demoToken);

  if (demoSession) {
    if (allowedRoles && !allowedRoles.includes(demoSession.role)) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: `Access denied for role "${demoSession.role}". Required role: ${allowedRoles.join(" or ")}.`,
          },
          { status: 403 }
        ),
      };
    }
    return {
      ok: true,
      operator: {
        userId: demoSession.userId,
        phone: demoSession.phone,
        fullName: demoSession.fullName,
        role: demoSession.role,
        isDemo: true,
      },
    };
  }

  const hasSupabaseCookie = cookieStore
    .getAll()
    .some((c) => c.name.startsWith("sb-"));
  if (!hasSupabaseCookie) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required. Please sign in with OTP or Demo Access." },
        { status: 401 }
      ),
    };
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (!error && user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, phone, role")
      .eq("id", user.id)
      .maybeSingle();

    const appMetaRole = user.app_metadata?.role;
    const candidateRole = profile?.role ?? appMetaRole ?? "Viewer";
    const role: OperatorRole = VALID_ROLES.includes(candidateRole as OperatorRole)
      ? (candidateRole as OperatorRole)
      : "Viewer";

    if (allowedRoles && !allowedRoles.includes(role)) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: `Access denied for role "${role}". Required role: ${allowedRoles.join(" or ")}.`,
          },
          { status: 403 }
        ),
      };
    }

    return {
      ok: true,
      operator: {
        userId: user.id,
        phone: profile?.phone ?? user.phone ?? "",
        fullName: profile?.full_name ?? "Operator",
        role,
      },
    };
  }

  return {
    ok: false,
    response: NextResponse.json(
      { error: "Authentication required. Please sign in with OTP or Demo Access." },
      { status: 401 }
    ),
  };
}
