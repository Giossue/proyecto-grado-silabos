import ExcelJS from "exceljs"

/** The text of an .xlsx workbook, one page per sheet: the sheet name, then each row with its filled cells joined by « | ». */
export async function spreadsheetPages(content: Buffer): Promise<string[]> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(content as unknown as ArrayBuffer)
  return workbook.worksheets.map((sheet) => {
    const rows: string[] = []
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = []
      row.eachCell({ includeEmpty: false }, (cell) => {
        const text = cell.text.replace(/\s+/g, " ").trim()
        if (text !== "") cells.push(text)
      })
      if (cells.length > 0) rows.push(cells.join(" | "))
    })
    return rows.length === 0 ? "" : [`Hoja: ${sheet.name}`, ...rows].join("\n")
  })
}
