import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it } from "vitest"
import { brokenReferences, globPatterns, globToRegExp, referencesIn } from "../../../../scripts/revisarReglas.mjs"

const REPOSITORY = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..")
const scratch: string[] = []

afterEach(() => {
  for (const directory of scratch.splice(0)) rmSync(directory, { recursive: true, force: true })
})

function repositoryWith(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "reglas-"))
  scratch.push(root)
  execFileSync("git", ["init", "-q"], { cwd: root })
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), content)
  }
  execFileSync("git", ["add", "-A"], { cwd: root })
  return root
}

describe("the instructions the agents read", () => {
  it("only name files and paths that exist in this repository", () => {
    expect(brokenReferences(REPOSITORY)).toEqual([])
  })

  it("report a path, a file name and a rule path that no longer match anything, with the line", () => {
    const root = repositoryWith({
      "a/real.ts": "x",
      "AGENTS.md": "# R\nVer `a/real.ts`, `a/falta.ts` y `faltante.tsx`.\n",
      ".claude/rules/x.md": '---\npaths:\n  - "b/**"\n---\nTexto\n',
    })

    expect(brokenReferences(root)).toEqual(["AGENTS.md:2  no existe: a/falta.ts", "AGENTS.md:2  no existe: faltante.tsx", '.claude/rules/x.md  la ruta «b/**» no coincide con ningún archivo'])
  })

  it("accept a bare file name when it exists somewhere in the repository and ignore commands, placeholders, line numbers and addresses", () => {
    const root = repositoryWith({
      "apps/web/src/lib/rowActivation.ts": "x",
      "AGENTS.md": "`rowActivation.ts` `pnpm test` `apps/web/src/lib/rowActivation.ts:12` `<archivo>` `https://example.com/a.ts` `SAME_FIELDS`\n",
    })

    expect(brokenReferences(root)).toEqual([])
  })

  it("read the references of a line and the rule paths of a front matter", () => {
    expect(referencesIn("uno `a/b.ts:3` dos `c.md,`")).toEqual([
      { line: 1, reference: "a/b.ts" },
      { line: 1, reference: "c.md" },
    ])
    expect(globPatterns('---\npaths:\n  - "a/**"\n  - "b/*.ts"\n---\n')).toEqual(["a/**", "b/*.ts"])
    expect(globToRegExp("a/**/*.{ts,tsx}").test("a/b/c.tsx")).toBe(true)
    expect(globToRegExp("a/*.ts").test("a/b/c.ts")).toBe(false)
  })
})
