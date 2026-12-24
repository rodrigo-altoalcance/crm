-- Recuperación de contraseña enviada desde el CRM: plantilla editable + límite de intentos

BEGIN;

-- 1. Plantilla editable desde el CRM
INSERT INTO public.email_templates (name, subject, body_html, type, is_default)
SELECT
  'Recuperación de contraseña',
  'Restablece tu contraseña de Funnel Flow',
  $html$<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>Restablece tu contraseña</title></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background-color:#f8fafc;margin:0;padding:40px 20px"><div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1)"><div style="background:#000321;padding:32px 40px;text-align:center"><img src="https://crm.funnelflow.cl/funnelflow-logo.png" alt="Funnel Flow" width="204" height="48" style="display:inline-block;border:0;color:#ffffff;font-size:22px;font-weight:700"/><p style="color:#94a3b8;font-size:13px;margin:6px 0 0">Tu plataforma de gestión de leads</p></div><div style="padding:40px"><h2 style="color:#1e293b;font-size:20px;font-weight:700;margin:0 0 16px">Restablece tu contraseña</h2><p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 12px">Hola <strong>{{nombre_usuario}}</strong>,</p><p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 24px">Recibimos una solicitud para cambiar la contraseña de tu cuenta en Funnel Flow.</p><p style="color:#475569;font-size:14px;margin:0 0 16px">Haz clic en el botón a continuación para crear una nueva:</p><div style="text-align:center;margin-bottom:32px"><a href="{{link_recuperacion}}" style="display:inline-block;background:#6366F1;color:#ffffff;padding:14px 32px;border-radius:8px;text-decoration:none;font-size:15px;font-weight:600;letter-spacing:0.02em">Crear nueva contraseña</a></div><p style="color:#475569;font-size:14px;line-height:1.6;margin:0 0 16px">Si no solicitaste este cambio, ignora este correo.</p><p style="color:#94a3b8;font-size:12px;line-height:1.5;margin:0">Si el botón no funciona, copia y pega este enlace en tu navegador:<br/><span style="word-break:break-all">{{link_recuperacion}}</span></p></div><div style="padding:24px 40px;border-top:1px solid #e2e8f0;text-align:center"><p style="margin:0;color:#94a3b8;font-size:12px">Funnel Flow &mdash; Este es un email automático, por favor no respondas.</p></div></div></body></html>$html$,
  'recovery',
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.email_templates WHERE type = 'recovery' AND is_default = true
);

-- 2. Intentos: solo hashes, nunca correos ni IP legibles
CREATE TABLE public.password_reset_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email_hash text NOT NULL,
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX password_reset_attempts_email_idx ON public.password_reset_attempts (email_hash, created_at);
CREATE INDEX password_reset_attempts_ip_idx ON public.password_reset_attempts (ip_hash, created_at);

-- RLS activa y sin políticas: nadie accede desde el navegador
ALTER TABLE public.password_reset_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.password_reset_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.password_reset_attempts TO service_role;

-- 3. Límite por hora: 3 por correo y 10 por IP
CREATE FUNCTION public.register_password_reset_attempt(p_email_hash text, p_ip_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $fn$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('password_reset_attempts'));

  DELETE FROM public.password_reset_attempts
  WHERE created_at < pg_catalog.now() - interval '1 day';

  IF (SELECT count(*) FROM public.password_reset_attempts
      WHERE email_hash = p_email_hash
        AND created_at > pg_catalog.now() - interval '1 hour') >= 3
  OR (SELECT count(*) FROM public.password_reset_attempts
      WHERE ip_hash = p_ip_hash
        AND created_at > pg_catalog.now() - interval '1 hour') >= 10
  THEN
    RETURN false;
  END IF;

  INSERT INTO public.password_reset_attempts (email_hash, ip_hash)
  VALUES (p_email_hash, p_ip_hash);
  RETURN true;
END;
$fn$;

REVOKE ALL ON FUNCTION public.register_password_reset_attempt(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_password_reset_attempt(text, text) TO service_role;

COMMIT;
