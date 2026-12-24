import { Injectable } from "@nestjs/common"
import type { AppSession } from "../../server/auth/types"
import type { PhpArray } from "../../server/http/input"
import { availableScreenHelpFor, screenHelpFor } from "../../server/operations/screenHelp"
import { tutorialMusic } from "../../server/operations/tutorialMusic"

@Injectable()
export class HelpService {
  screen(input: PhpArray): Promise<Response> {
    return screenHelpFor(input)
  }

  available(session: AppSession): Response {
    return availableScreenHelpFor(session)
  }

  tutorialMusic(request: Request): Promise<Response> {
    return tutorialMusic(request)
  }
}
