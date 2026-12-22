import Image from "next/image"
import { cn } from "@/lib/utils"

interface BrandLogoProps {
  /** El logo tiene letras blancas: sobre fondos claros necesita la placa oscura. */
  onLight?: boolean
  className?: string
}

export function BrandLogo({ onLight = false, className }: BrandLogoProps) {
  const logo = (
    <Image
      src="/funnelflow-logo.png"
      alt="Funnel Flow"
      width={642}
      height={151}
      loading="eager"
      className={cn("h-9 w-auto", className)}
    />
  )
  if (!onLight) return logo
  return <div className="inline-flex rounded-xl bg-[#000321] px-6 py-4">{logo}</div>
}
