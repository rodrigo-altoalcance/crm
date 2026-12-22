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
