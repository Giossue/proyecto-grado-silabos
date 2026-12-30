import { describe, expect, it } from "vitest"
import { ASSISTANT_MODELS, ASSISTANT_PROVIDERS, assistantChoiceFrom, assistantModelIds, assistantProviderFrom, assistantReasoningLevels } from "./assistantProviders"

describe("the AI of the teacher assistant", () => {
  it("is the saved one, or DeepSeek when nothing valid is saved", () => {
    expect(assistantProviderFrom("gemini")).toBe("gemini")
    for (const value of [undefined, null, "", "otro", 1, ["gemini"]]) expect(assistantProviderFrom(value), JSON.stringify(value)).toBe("deepseek")
  })

  it("starts with the model and the reasoning it was tested with", () => {
    expect(assistantChoiceFrom()).toEqual({ provider: "deepseek", model: "deepseek-flash", reasoning: "low" })
    expect(assistantChoiceFrom({ model: "deepseek-v4-pro" })).toEqual({ provider: "deepseek", model: "deepseek-v4-pro", reasoning: "high" })
    expect(assistantChoiceFrom({ provider: "gemini" })).toEqual({ provider: "gemini", model: "gemini-helium", reasoning: "low" })
  })

  it("keeps what was saved, and drops a model of the other AI or a reasoning the model does not take", () => {
    expect(assistantChoiceFrom({ provider: "gemini", model: "gemini-4-neon", reasoning: "xhigh" })).toEqual({ provider: "gemini", model: "gemini-4-neon", reasoning: "xhigh" })
    expect(assistantChoiceFrom({ provider: "gemini", model: "deepseek-flash", reasoning: "none" })).toEqual({ provider: "gemini", model: "gemini-helium", reasoning: "low" })
    expect(assistantChoiceFrom({ provider: "gemini", model: "gemini-4-neon", reasoning: "minimal" }).reasoning).toBe("low")
    expect(assistantChoiceFrom({ model: "modelo-retirado", reasoning: "max" })).toEqual({ provider: "deepseek", model: "deepseek-flash", reasoning: "max" })
  })

  it("offers the models of one AI and the levels of one model, or all of them while there is none", () => {
    expect(assistantModelIds("gemini")).toEqual(["gemini-helium", "gemini-4-neon"])
    expect(assistantModelIds()).toHaveLength(4)
    expect(assistantReasoningLevels("deepseek-flash")).toEqual(["none", "low", "high", "max"])
    expect(assistantReasoningLevels("otro")).toHaveLength(7)
  })

  it("starts every model with a level it takes, and no two models share an id", () => {
    const models = ASSISTANT_PROVIDERS.flatMap((provider) => ASSISTANT_MODELS[provider])
    for (const { id, reasoning, usualReasoning } of models) expect(reasoning, id).toContain(usualReasoning)
    expect(new Set(models.map(({ id }) => id)).size).toBe(models.length)
  })
})
