import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getProfile } from "@/lib/auth/getProfile"
import { canAssignAgencyLead, isAgencyAssignee } from "@/lib/auth/leadAssignment"

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const profile = await getProfile(supabase)
  if (!profile || profile.role !== "super_admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from("agency_leads")
    .select("*, stage:agency_stages(*), assigned_profile:profiles!assigned_to(id, full_name, avatar_url)")
    .eq("id", id)
    .single()

  if (error || !data) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json(data)
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const profile = await getProfile(supabase)
  if (!profile || profile.role !== "super_admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const body = await request.json()
  const { first_name, last_name, email, phone, message, source, assigned_to, scheduled_at, stage_id } = body
  const admin = createAdminClient()

  if (assigned_to !== undefined && !canAssignAgencyLead(profile)) {
    return NextResponse.json({ error: "No tienes permiso para cambiar el responsable" }, { status: 403 })
  }
  if (assigned_to !== undefined && assigned_to !== null && !(await isAgencyAssignee(admin, assigned_to))) {
    return NextResponse.json({ error: "El responsable debe ser un usuario de la agencia" }, { status: 400 })
  }

  const { data, error } = await admin
    .from("agency_leads")
    .update({ first_name, last_name, email, phone, message, source, assigned_to, scheduled_at, stage_id, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const profile = await getProfile(supabase)
  if (!profile || profile.role !== "super_admin") {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 })
  }

  const admin = createAdminClient()
  const { error } = await admin.from("agency_leads").delete().eq("id", id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
