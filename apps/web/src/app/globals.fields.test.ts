// @vitest-environment node
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(path.join(__dirname, "globals.css"), "utf8")
const teacherForm = readFileSync(path.join(__dirname, "../components/domain/syllabus/SyllabusTeacherForm.tsx"), "utf8")
const FIELDS = ":is([data-slot='input'], [data-slot='textarea'], [data-slot='select-trigger'], [data-slot='native-select'], [data-slot='input-group'], [data-slot='button'][data-variant='outline'])"

describe("campos y botones con borde iguales a las tablas y tarjetas", () => {
  it("llevan el borde y la sombra de las tablas, y el borde no cambia al pasar el cursor", () => {
    const rule = css.slice(css.indexOf(`${FIELDS} {`))
    expect(rule.startsWith(FIELDS)).toBe(true)
    const body = rule.slice(0, rule.indexOf("}"))
    expect(body).toContain("--input: var(--surface-ring);")
    expect(body).toContain("--input-hover: var(--surface-ring);")
    expect(body).toContain("box-shadow: var(--shadow-surface-value);")
  })

  it("con el cursor encima de un campo enfocado sigue el borde del foco", () => {
    const states = css.slice(css.indexOf("@utility field-states {"))
    const hover = states.slice(states.indexOf("&:hover"), states.indexOf("{", states.indexOf("&:hover")))
    expect(hover).toContain(":focus-visible")
    expect(hover).toContain("[aria-expanded='true']")
  })

  it("el formulario del docente conserva su borde propio y sin sombra", () => {
    expect(teacherForm).toContain("[--input:var(--border)]")
    expect(teacherForm).toContain("[&_:is([data-slot=input],[data-slot=textarea],[data-slot=select-trigger],[data-slot=popover-trigger],.free-text-editor)]:shadow-none")
  })
})
