import type { SupabaseClient } from "@supabase/supabase-js"
import type { Profile } from "@/types/database"

/**
 * Reglas de asignación del responsable de un lead (no de sus tareas).
 * Cada contexto tiene sus propias funciones: agencia y empresa no se mezclan.
 */

// ── A) Leads de la agencia (/admin/leads, tabla agency_leads) ──

export function canAssignAgencyLead(profile: Profile | null): boolean {
  return profile?.role === "super_admin"
}

export async function isAgencyAssignee(client: SupabaseClient, userId: unknown): Promise<boolean> {
  if (typeof userId !== "string" || !userId) return false
  const { data } = await client
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .in("role", ["super_admin", "agency_member"])
    .maybeSingle()
  return !!data
}

// ── B) Leads de una empresa desde el panel admin (/admin/companies/[id]/leads) ──

export function canAssignCompanyLeadFromAdmin(profile: Profile | null): boolean {
  return profile?.role === "super_admin"
}

/** Compartida por B y C: el responsable debe pertenecer a la empresa del lead. */
export async function isCompanyAssignee(
  client: SupabaseClient,
  userId: unknown,
  companyId: string
): Promise<boolean> {
  if (typeof userId !== "string" || !userId) return false
  const { data } = await client
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .eq("company_id", companyId)
    .maybeSingle()
  return !!data
}

// ── C) Leads desde el portal de la empresa (/dashboard/leads) ──

/** super_admin solo llega aquí impersonando; la empresa sale siempre de la sesión. */
export function canAssignDashboardLead(profile: Profile | null): boolean {
  return profile?.role === "company_admin" || profile?.role === "super_admin"
}
