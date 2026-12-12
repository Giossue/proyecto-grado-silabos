import { freeTextPlain, renderFreeText, type RenderOptions } from "@/components/domain/syllabus/freeTextRender"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const spans = (cell: DocumentNode) => ({ colSpan: Number(cell.attrs?.colspan ?? 1), rowSpan: Number(cell.attrs?.rowspan ?? 1) })

const cellContent = (cell: DocumentNode, options: RenderOptions) => (cell.content ?? []).map((child, index) => <div key={index}>{renderFreeText(child, options)}</div>)

export const appTableOptions = (label: string): RenderOptions => ({
  node: (node, options) => {
    if (node.type !== "table") return undefined
    const rows = node.content ?? []
    const firstBodyRow = rows.findIndex((row) => !(row.content ?? []).every((cell) => cell.type === "tableHeader"))
    const headCount = firstBodyRow === -1 ? rows.length : firstBodyRow

    return (
      <Table label={label}>
        {headCount > 0 ? (
          <TableHeader>
            {rows.slice(0, headCount).map((row, rowIndex) => (
              <TableRow key={rowIndex}>
                {(row.content ?? []).map((cell, index) => (
                  <TableHead key={index} className="py-3" {...spans(cell)}>
                    {cellContent(cell, options)}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
        ) : null}
        <TableBody>
          {rows.slice(headCount).map((row, rowIndex) => (
            <TableRow key={rowIndex}>
              {(row.content ?? []).map((cell, index) => (
                <TableCell key={index} {...spans(cell)}>
                  {freeTextPlain(cell).trim() === "" ? <span className="text-muted-foreground">—</span> : cellContent(cell, options)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    )
  },
})
