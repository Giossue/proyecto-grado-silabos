import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const EXTENSIONS = /\.(ts|tsx|mjs|json|md|css|sql|ya?ml)$/
const NOT_A_PATH = /[\s<>(){}*$]|^https?:|^~|^\/|^node_modules\/|^\.\.?\//

export function referencesIn(text) {
  const found = []
  text.split("\n").forEach((line, index) => {
    for (const match of line.matchAll(/`([^`]+)`/g)) {
      const candidate = match[1].replace(/:\d+(-\d+)?$/, "").replace(/[.,;:]+$/, "")
      if (NOT_A_PATH.test(candidate)) continue
      if (!candidate.includes("/") && !EXTENSIONS.test(candidate)) continue
      if (candidate.includes("/") && !EXTENSIONS.test(candidate) && candidate.endsWith("/") === false && !/^(apps|packages|odd|temp|infra|assets)\//.test(candidate)) continue
      found.push({ line: index + 1, reference: candidate })
    }
  })
  return found
}

export function globPatterns(text) {
  const front = /^---\n([\s\S]*?)\n---/.exec(text)
  if (!front) return []
  return [...front[1].matchAll(/^\s*-\s*"([^"]+)"\s*$/gm)].map((match) => match[1])
}

export function globToRegExp(glob) {
  let source = ""
  for (let i = 0; i < glob.length; i++) {
    const char = glob[i]
    if (char === "*" && glob[i + 1] === "*") {
      source += ".*"
      i += glob[i + 2] === "/" ? 2 : 1
    } else if (char === "*") source += "[^/]*"
    else if (char === "{") source += "(?:"
    else if (char === "}") source += ")"
    else if (char === ",") source += "|"
    else source += char.replace(/[.+?^$()|[\]\\]/g, "\\$&")
  }
  return new RegExp(`^${source}$`)
}

export function brokenReferences(root) {
  const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 }).split("\n").filter(Boolean)
  const names = new Set(tracked.map((file) => basename(file)))
  const rulesDirectory = join(root, ".claude", "rules")
  const rules = existsSync(rulesDirectory) ? readdirSync(rulesDirectory).filter((file) => file.endsWith(".md")).map((file) => `.claude/rules/${file}`) : []
  const documents = ["AGENTS.md", "CLAUDE.md", "apps/web/AGENTS.md", ...rules].filter((file) => existsSync(join(root, file)))
  const problems = []
  for (const document of documents) {
    const text = readFileSync(join(root, document), "utf8")
    const folder = dirname(document)
    for (const { line, reference } of referencesIn(text)) {
      const exists = reference.includes("/")
        ? existsSync(join(root, reference)) || existsSync(join(root, folder, reference))
        : names.has(reference) || existsSync(join(root, reference))
      if (!exists) problems.push(`${document}:${line}  no existe: ${reference}`)
    }
    for (const glob of globPatterns(text)) {
      const pattern = globToRegExp(glob)
      if (!tracked.some((file) => pattern.test(file))) problems.push(`${document}  la ruta «${glob}» no coincide con ningún archivo`)
    }
  }
  return problems
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = brokenReferences(resolve(dirname(fileURLToPath(import.meta.url)), ".."))
  if (problems.length === 0) console.log("Las reglas de los agentes apuntan solo a archivos que existen.")
  else {
    console.log(problems.join("\n"))
    process.exitCode = 1
  }
}
