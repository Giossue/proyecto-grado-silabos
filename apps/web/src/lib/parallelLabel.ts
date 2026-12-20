/** «Paralelo A» (o «Paralelos A, B»), como en las tarjetas y en el sílabo del docente. */
export const parallelLabel = (syllabus: { parallels: string[] }): string =>
  syllabus.parallels.length === 0 ? "" : `${syllabus.parallels.length === 1 ? "Paralelo" : "Paralelos"} ${syllabus.parallels.join(", ")}`
