import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { createClient } from "@/lib/supabase/server"
import { getProfile } from "@/lib/auth/getProfile"
import { canAssignDashboardLead, isCompanyAssignee } from "@/lib/auth/leadAssignment"
import { isAgencyStaff } from "@/lib/auth/roles"

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const profile = await getProfile(supabase)
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const cookieStore = await cookies()
  const impersonatedId = cookieStore.get("impersonated_company")?.value
  const companyId = isAgencyStaff(profile) ? impersonatedId : profile.company_id
  if (!companyId) return NextResponse.json({ error: "No company" }, { status: 403 })

  const { data, error } = await supabase
    .from("leads")
    .select("*, stage:lead_stages(*), assigned_profile:profiles!assigned_to(id, full_name, avatar_url)")
    .eq("id", id)
    .eq("company_id", companyId)
    .single()

  if (error || !data) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json(data)
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const profile = await getProfile(supabase)
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

  const cookieStore = await cookies()
  const impersonatedId = cookieStore.get("impersonated_company")?.value
  const companyId = isAgencyStaff(profile) ? impersonatedId : profile.company_id
  if (!companyId) return NextResponse.json({ error: "No company" }, { status: 403 })

  const body = await request.json()
  const { first_name, last_name, email, phone, message, source, assigned_to, scheduled_at } = body

  if (assigned_to !== undefined && !canAssignDashboardLead(profile)) {
    return NextResponse.json({ error: "No tienes permiso para cambiar el responsable" }, { status: 403 })
  }
  if (assigned_to !== undefined && assigned_to !== null && !(await isCompanyAssignee(supabase, assigned_to, companyId))) {
    return NextResponse.json({ error: "El responsable debe ser un usuario de esta empresa" }, { status: 400 })
  }

  const { data, error } = await supabase
    .from("leads")
    .update({ first_name, last_name, email, phone, message, source, assigned_to, scheduled_at, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("company_id", companyId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const profile = await getProfile(supabase)
  if (!profile) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  if (profile.role !== "company_admin" && !isAgencyStaff(profile)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const cookieStore = await cookies()
  const impersonatedId = cookieStore.get("impersonated_company")?.value
  const companyId = isAgencyStaff(profile) ? impersonatedId : profile.company_id
  if (!companyId) return NextResponse.json({ error: "No company" }, { status: 403 })

  const { error } = await supabase.from("leads").delete().eq("id", id).eq("company_id", companyId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
