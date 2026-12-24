import { createAdminClient } from "@/lib/supabase/admin"
import { sendEmail } from "@/lib/email/mailer"

function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

export async function sendRecoveryEmail({
  to,
  userName,
  recoveryLink,
}: {
  to: string
  userName: string
  recoveryLink: string
}) {
  const supabase = createAdminClient()
  const { data: template } = await supabase
    .from("email_templates")
    .select("subject, body_html")
    .eq("type", "recovery")
    .eq("is_default", true)
    .single()

  if (!template) {
    throw new Error("No se encontró el template de recuperación. Ejecuta la migración 016_password_recovery.sql.")
  }

  // Reemplazo con función: evita que un "$" en el nombre se interprete como patrón
  await sendEmail({
    to,
    subject: template.subject.replaceAll("{{nombre_usuario}}", () => userName),
    html: template.body_html
      .replaceAll("{{nombre_usuario}}", () => escapeHtml(userName))
      .replaceAll("{{link_recuperacion}}", () => escapeHtml(recoveryLink)),
  })
}
