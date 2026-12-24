"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useSession } from "@/state/session"
import TutorialPlayer from "./TutorialPlayer"
import { tutorialsFor } from "./tutorialsByRole"

export default function RoleTutorials() {
  const role = useSession().session?.active_role?.code
  const tutorials = tutorialsFor(role)
  if (tutorials.length === 1) return <TutorialPlayer tutorial={tutorials[0]!} />

  return (
    <Tabs key={role} defaultValue={tutorials[0]!.id} className="gap-3">
      <TabsList aria-label="Tutoriales" className="max-sm:h-auto max-sm:w-full max-sm:flex-col">
        {tutorials.map((tutorial) => (
          <TabsTrigger key={tutorial.id} value={tutorial.id} className="px-3 max-sm:min-h-9 max-sm:w-full">
            {tutorial.title}
          </TabsTrigger>
        ))}
      </TabsList>
      {tutorials.map((tutorial) => (
        <TabsContent key={tutorial.id} value={tutorial.id}>
          <TutorialPlayer tutorial={tutorial} />
        </TabsContent>
      ))}
    </Tabs>
  )
}
