// @vitest-environment node
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(path.join(__dirname, "globals.css"), "utf8")
const teacherForm = readFileSync(path.join(__dirname, "../components/domain/syllabus/SyllabusTeacherForm.tsx"), "utf8")
const BUTTONS = ":is([data-slot='button'], [data-slot$='-trigger']):is([data-variant='outline'], [data-variant='destructive-outline'])"
const FIELDS = ":is([data-slot='input'], [data-slot='textarea'], [data-slot='select-trigger'], [data-slot='native-select'], [data-slot='input-group'])"

const body = (selector: string): string => {
  const rule = css.slice(css.indexOf(`${selector} {`))
  expect(rule.startsWith(selector)).toBe(true)
  return rule.slice(0, rule.indexOf("}"))
}

describe("campos distintos de los botones", () => {
  it("los botones outline llevan el borde de las tablas, sin sombra y sin cambiar al pasar el cursor", () => {
    expect(body(BUTTONS)).toContain("--input: var(--surface-ring);")
    expect(body(BUTTONS)).toContain("--input-hover: var(--surface-ring);")
    expect(body(BUTTONS)).not.toContain("box-shadow")
  })

  it("los campos conservan el borde oscuro, sin sombra y sin cambiar al pasar el cursor", () => {
    expect(body(FIELDS)).toContain("--input-hover: var(--input);")
    expect(body(FIELDS)).not.toContain("--surface-ring")
    expect(body(FIELDS)).not.toContain("box-shadow")
  })

  it("con el cursor encima de un campo enfocado sigue el borde del foco", () => {
    const states = css.slice(css.indexOf("@utility field-states {"))
    const hover = states.slice(states.indexOf("&:hover"), states.indexOf("{", states.indexOf("&:hover")))
    expect(hover).toContain(":focus-visible")
    expect(hover).toContain("[aria-expanded='true']")
  })

  it("el formulario del docente usa el mismo borde en todas las respuestas y sin sombra", () => {
    const answers = "[&_:is([data-slot=input],[data-slot=textarea],[data-slot=select-trigger],[data-slot=popover-trigger],.free-text-editor)]:"
    expect(teacherForm).toContain(`${answers}border-input`)
    expect(teacherForm).toContain(`${answers}shadow-none`)
    expect(teacherForm).not.toContain("[--input:var(--border)]")
  })
})
