import Image from "next/image"
import { cn } from "cn"

export function EmptyArt({ className }: { className?: string }) {
  return <Image src="/vacio.svg" width={129} height={126} unoptimized alt="" data-empty-art className={cn("h-28 w-auto", className)} />
}
