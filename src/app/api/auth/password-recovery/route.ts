import { createHmac } from "node:crypto"
import { after, NextResponse } from "next/server"
import { z } from "zod"
import { createAdminClient } from "@/lib/supabase/admin"
import { sendRecoveryEmail } from "@/lib/email/recovery"

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
})

function hashIdentifier(value: string) {
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!).update(value).digest("hex")
}

// Vercel sobrescribe estos headers, el cliente no puede falsificarlos
function getClientIp(request: Request) {
  return (
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    "unknown"
  )
}

/**
 * Ruta pública. La respuesta nunca depende de si el correo existe: el usuario se
 * busca después de responder, para que tampoco lo revele el tiempo de respuesta.
 */
export async function POST(request: Request) {
  const result = bodySchema.safeParse(await request.json().catch(() => null))
  if (!result.success) {
    return NextResponse.json({ error: "Ingresa un correo válido" }, { status: 400 })
  }
  const { email } = result.data

  const admin = createAdminClient()
  const { data: allowed, error } = await admin.rpc("register_password_reset_attempt", {
    p_email_hash: hashIdentifier(`email:${email}`),
    p_ip_hash: hashIdentifier(`ip:${getClientIp(request)}`),
  })

  if (error) {
    console.error("[password-recovery] Falló el límite de intentos:", error.code)
    return NextResponse.json(
      { error: "No pudimos procesar la solicitud. Intenta de nuevo en unos minutos." },
      { status: 503 }
    )
  }
  if (!allowed) {
    return NextResponse.json(
      { error: "Demasiados intentos. Espera una hora y vuelve a intentarlo." },
      { status: 429 }
    )
  }

  after(() => sendRecoveryLink(email))

  return NextResponse.json({ success: true })
}

// Nunca registrar el enlace, el token ni el correo
async function sendRecoveryLink(email: string) {
  let step = "generar enlace"
  try {
    const admin = createAdminClient()
    const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email })
    if (error) {
      if (error.code !== "user_not_found") {
        console.error("[password-recovery] Falló generar enlace:", error.code ?? error.status)
      }
      return
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", data.user.id)
      .maybeSingle()

    // El token va en el fragmento (#): no se envía al servidor ni queda en sus logs
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://crm.funnelflow.cl"
    const recoveryLink = `${siteUrl}/nueva-contrasena#token_hash=${encodeURIComponent(data.properties.hashed_token)}`

    step = "enviar email"
    await sendRecoveryEmail({ to: email, userName: profile?.full_name || email, recoveryLink })
  } catch {
    console.error(`[password-recovery] Falló ${step}`)
  }
}
