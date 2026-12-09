import { NextResponse } from "next/server";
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
}

const VALID_ROLES: OperatorRole[] = [
  "Administrator",
  "Emergency Operator",
  "Logistics Manager",
  "Viewer",
];

/**
 * Verifies the Supabase session JWT via supabase.auth.getUser() (never trusting client headers/body)
 * and loads the operator's server-enforced role from public.profiles.
 */
export async function requireAuthorizedOperator(
  allowedRoles?: OperatorRole[]
): Promise<
  | { ok: true; operator: AuthenticatedOperator }
  | { ok: false; response: NextResponse }
> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required. Please sign in with your mobile OTP." },
        { status: 401 }
      ),
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, phone, role")
    .eq("id", user.id)
    .maybeSingle();

  // Never trust user_metadata for role; only server-stored profile.role or app_metadata.role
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
