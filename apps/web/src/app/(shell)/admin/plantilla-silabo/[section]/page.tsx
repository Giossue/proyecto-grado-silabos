import { notFound } from "next/navigation"
import { TEMPLATE_PAGES } from "@/lib/templatePages"
import AdminTemplatePage from "../AdminTemplatePage"

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  if (!(TEMPLATE_PAGES as readonly string[]).includes(section)) notFound()
  return <AdminTemplatePage />
}
