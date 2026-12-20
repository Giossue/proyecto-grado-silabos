"use client"

import { Button } from "@/components/ui/button"
import { toast } from "@/lib/toast"

/** Página de prueba: dispara cada tipo de aviso para ver sus colores y su línea de tiempo. Se borra al terminar. */
export default function ToastDemoPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-3 p-8">
      <h1 className="text-xl font-semibold">Avisos de prueba</h1>
      <p className="text-sm text-muted-foreground">Cada botón muestra un aviso. Ponga el cursor encima de uno para pausarlo.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => toast.success("Sílabo enviado correctamente")}>Éxito</Button>
        <Button onClick={() => toast.info("El proceso quedó en cola")}>Información</Button>
        <Button onClick={() => toast.warning("Faltan 3 campos por completar")}>Advertencia (10 s)</Button>
        <Button onClick={() => toast.error("No se pudo guardar el sílabo")}>Error (10 s)</Button>
        <Button variant="outline" onClick={() => toast.loading("Generando el documento")}>Cargando</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => toast.success("Guardado")}>Repetir «Guardado» (reinicia la línea)</Button>
        <Button variant="outline" onClick={() => toast.success("Corto, 2 s", { duration: 2000 })}>Éxito de 2 s</Button>
        <Button
          variant="outline"
          onClick={() => {
            toast.success("Sílabo firmado y finalizado")
            toast.info("El PDF se está generando")
            toast.warning("La fecha cae fuera del periodo")
            toast.error("El certificado está vencido")
          }}
        >
          Los cuatro a la vez
        </Button>
        <Button variant="ghost" onClick={() => toast.dismiss()}>Cerrar todos</Button>
      </div>
    </div>
  )
}
