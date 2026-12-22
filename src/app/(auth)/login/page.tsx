import { LoginForm } from "./LoginForm"
import { BrandLogo } from "@/components/shared/BrandLogo"

export default function LoginPage() {
  return (
    <div className="w-full max-w-md">
      <div className="mb-8 text-center">
        <h1 className="mb-4">
          <BrandLogo onLight />
        </h1>
        <p className="mt-1 text-sm text-slate-500">Ingresá a tu cuenta para continuar</p>
      </div>
      <LoginForm />
    </div>
  )
}
