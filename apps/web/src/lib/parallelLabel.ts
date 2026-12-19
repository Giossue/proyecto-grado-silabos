/** «Paralelo: A · Matutina», como en las tarjetas y en el sílabo del docente. */
export const parallelLabel = (syllabus: { parallels: string[]; shift?: string | null }): string =>
  syllabus.parallels.length === 0
    ? ""
    : `${syllabus.parallels.length === 1 ? "Paralelo" : "Paralelos"}: ${syllabus.parallels.join(", ")}${syllabus.shift ? ` · ${syllabus.shift}` : ""}`
