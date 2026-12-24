"use client"

import { ChevronDown } from "lucide-react"
import { HEADER_USER_CLASSES } from "@/components/HeaderShapes"
import { UserInfo } from "@/components/UserInfo"
import { UserMenuContent } from "@/components/UserMenuContent"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { sessionUser } from "@/lib/sessionUser"
import { useSession } from "@/state/session"

export function NavUser() {
  const user = sessionUser(useSession().session)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={HEADER_USER_CLASSES}
          data-user-menu=""
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 max-sm:[&>[data-user-text]]:sr-only">
            <UserInfo user={user} showFullName />
            <ChevronDown className="max-sm:hidden" data-icon="inline-end" aria-hidden="true" />
          </div>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-72 max-w-(--radix-dropdown-menu-content-available-width) rounded-md"
        side="bottom"
        align="end"
        sideOffset={4}
      >
        <UserMenuContent user={user} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
