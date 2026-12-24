"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { isAuthRetryableFetchError } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { toast } from "sonner"
import { BrandLogo } from "@/components/shared/BrandLogo"

type Status = "loading" | "ready" | "expired"

export default function NuevaContrasenaPage() {
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<Status>("loading")
  const tokenHash = useRef<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    const supabase = createClient()
    // Enlaces enviados por Supabase (?code=): se canjean solos al inicializar
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setStatus("ready")
    })

    async function readLink() {
      // Enlaces enviados por el CRM: el token se canjea recién al guardar, para que
      // los antivirus de correo que abren enlaces no lo gasten
      const token = new URLSearchParams(window.location.hash.slice(1)).get("token_hash")
      if (token) {
        tokenHash.current = token
        setStatus("ready")
        return
      }

      const hadCode = new URLSearchParams(window.location.search).has("code")
      const { error } = await supabase.auth.initialize()
      // Supabase quita ?code= de la URL solo si pudo canjearlo
      const codePending = new URLSearchParams(window.location.search).has("code")
      if (error || !hadCode || codePending) setStatus("expired")
    }

    readLink()
    return () => subscription.unsubscribe()
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    if (password !== confirm) {
      toast.error("Las contraseñas no coinciden")
      return
    }
    if (password.length < 6) {
      toast.error("La contraseña debe tener al menos 6 caracteres")
      return
    }

    setLoading(true)
    const supabase = createClient()

    if (tokenHash.current) {
      const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash.current })
      if (error) {
        setLoading(false)
        // Sin respuesta del servidor el enlace sigue vigente: permitir reintentar
        if (isAuthRetryableFetchError(error)) toast.error("Error de red. Intentá de nuevo.")
        else setStatus("expired")
        return
      }
      // Ya canjeado: si falla el guardado, el reintento usa la sesión abierta
      tokenHash.current = null
    }

    const { error } = await supabase.auth.updateUser({ password })

    if (error) {
      toast.error(
        error.code === "same_password"
          ? "La nueva contraseña debe ser distinta a la anterior"
          : "No se pudo actualizar la contraseña. Intentá de nuevo."
      )
      setLoading(false)
      return
    }

    // Cierra todas las sesiones: hay que volver a entrar con la contraseña nueva
    await supabase.auth.signOut()
    toast.success("Contraseña actualizada correctamente")
    router.push("/login")
  }

  if (status !== "ready") {
    return (
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="mb-4">
            <BrandLogo onLight />
          </h1>
        </div>
        <Card className="border-0 shadow-lg">
          <CardContent className="pt-6 text-center">
            {status === "loading" ? (
              <p className="text-sm text-slate-500">Verificando link de recuperación...</p>
            ) : (
              <>
                <p className="text-sm font-medium text-slate-800">Este link ya no es válido</p>
                <p className="text-sm text-slate-500 mt-2">
                  Ya fue usado o expiró.{" "}
                  <a href="/recuperar-contrasena" className="text-indigo-600 hover:text-indigo-700">
                    Solicitá uno nuevo
                  </a>
                  .
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="w-full max-w-md">
      <div className="mb-8 text-center">
        <h1 className="mb-4">
          <BrandLogo onLight />
        </h1>
        <p className="mt-1 text-sm text-slate-500">Elegí tu nueva contraseña</p>
      </div>

      <Card className="border-0 shadow-lg">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg font-semibold text-slate-800">Nueva contraseña</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="password">Nueva contraseña</Label>
              <Input
                id="password"
                type="password"
                placeholder="Mínimo 6 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm">Confirmar contraseña</Label>
              <Input
                id="confirm"
                type="password"
                placeholder="Repetí la contraseña"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Guardando..." : "Guardar nueva contraseña"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
