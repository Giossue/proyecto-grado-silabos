import type { PrismaService } from "../../prisma/prisma.service"
import { aiConfig } from "../ai/config"
import { gatewayFor } from "../ai/gateway"
import { convertFile, gotenbergEnabled, gotenbergSettings } from "../documents/gotenbergConverter"
import { pdfPageTexts } from "../files/pdfText"
import { spreadsheetPages } from "../files/spreadsheetText"
import { appKey } from "../http/config"
import { storageWriter } from "../http/storageWriter"
import { dispatch } from "../queue/dispatch"
import { defineJob } from "../queue/job"
import { createTemplateStore } from "../shared/templateStore"
import { currentTargets } from "./optionBank"
import { failOptionBankProposal, runOptionBankProposal, type ProposalJobDeps } from "./optionBankProposal"
import { createOptionBankProposalStore } from "./optionBankProposalStore"
import { careerSubjects, optionBankFor } from "./optionBankStore"

export type OptionBankProposalData = { proposalId: string }

export function defaultProposalJobDeps(prisma: PrismaService): ProposalJobDeps {
  return {
    store: createOptionBankProposalStore(prisma),
    targets: () => currentTargets(createTemplateStore(prisma)),
    subjects: (careerId) => careerSubjects(prisma, careerId),
    optionBank: (careerId) => optionBankFor(prisma, careerId),
    storage: storageWriter(),
    readPdf: pdfPageTexts,
    readSpreadsheet: spreadsheetPages,
    converterEnabled: () => gotenbergEnabled(gotenbergSettings()),
    convertFile: (content, filename) => convertFile(content, filename),
    gateway: () => gatewayFor(aiConfig()),
    appKey,
    now: () => Math.floor(Date.now() / 1000),
    warn: (message, context) => console.warn(message, context),
  }
}

export function createOptionBankProposalJob(deps: () => ProposalJobDeps) {
  return defineJob<OptionBankProposalData>({
    name: "ProposeOptionBankJob",
    queue: "ia",
    tries: 1,
    timeout: 300,
    uniqueId: (data) => data.proposalId,
    runsOnce: true,
    handle: (data) => runOptionBankProposal(data.proposalId, deps()),
    failed: (data) => failOptionBankProposal(data.proposalId, deps()),
  })
}

export function optionBankProposalJobOn(prisma: PrismaService) {
  return createOptionBankProposalJob(() => defaultProposalJobDeps(prisma))
}

const dispatchedProposalJob = createOptionBankProposalJob(() => {
  throw new Error("ProposeOptionBankJob runs only in the worker, built with optionBankProposalJobOn.")
})

export function dispatchOptionBankProposal(proposalId: string): Promise<string> {
  return dispatch(dispatchedProposalJob, { proposalId })
}
