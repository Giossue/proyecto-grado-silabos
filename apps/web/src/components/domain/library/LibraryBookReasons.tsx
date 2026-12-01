"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import type { LibraryBook } from "@silabos/shared/lib/libraryBooks"
import { OTHER_REASON, type LibraryBookComment } from "@silabos/shared/schemas/library"

type Reason = { code: string; label: string }
type BookErrors = { reasons?: string[]; other?: string[] }

type LibraryBookReasonsProps = {
  books: LibraryBook[]
  reasons: Reason[]
  value: LibraryBookComment[]
  errors: (position: number) => BookErrors
  onChange: (next: LibraryBookComment[]) => void
}

const bookId = (book: LibraryBook): string => `library-book-${book.field}-${book.index}`

const details = (book: LibraryBook): string => [book.author, ...(book.title ? [] : [book.year, book.publisher])].filter(Boolean).join(" · ")

const sameBook = (book: LibraryBook) => (entry: LibraryBookComment): boolean => entry.field === book.field && entry.index === book.index

export function LibraryBookReasons({ books, reasons, value, errors, onChange }: LibraryBookReasonsProps) {
  const groups = [...new Set(books.map((book) => book.label))]

  const toggleBook = (book: LibraryBook, checked: boolean): void => {
    onChange(checked ? [...value, { field: book.field, index: book.index, reasons: [] }] : value.filter((entry) => !sameBook(book)(entry)))
  }

  const updateBook = (book: LibraryBook, change: Partial<LibraryBookComment>): void => {
    onChange(value.map((entry) => (sameBook(book)(entry) ? { ...entry, ...change } : entry)))
  }

  return (
    <div className="flex flex-col gap-4">
      {groups.map((label) => (
        <div key={label} className="flex flex-col gap-3" role="group" aria-label={`Libros de ${label}`}>
          <p className="text-sm font-semibold">{label}</p>
          {books
            .filter((book) => book.label === label)
            .map((book) => {
              const id = bookId(book)
              const position = value.findIndex(sameBook(book))
              const entry = position === -1 ? null : value[position]!
              const bookErrors = position === -1 ? {} : errors(position)
              const chosen = entry?.reasons ?? []
              return (
                <div key={id} className="flex flex-col gap-2">
                  <div className="flex items-start gap-2 text-sm">
                    <Checkbox id={id} className="mt-0.5" checked={entry !== null} onCheckedChange={(checked) => toggleBook(book, checked === true)} />
                    <label htmlFor={id}>
                      {book.index + 1}. {book.title || "Sin título"}
                      {details(book) ? <span className="text-muted-foreground"> · {details(book)}</span> : null}
                    </label>
                  </div>
                  {entry ? (
                    <Field className="pl-6" data-invalid={(bookErrors.reasons?.length ?? 0) > 0}>
                      <div className="flex flex-col gap-2" role="group" aria-label={`Motivos del libro ${book.index + 1} de ${label}`}>
                        {reasons.map((reason) => (
                          <div key={reason.code} className="flex items-center gap-2 text-sm">
                            <Checkbox
                              id={`${id}-${reason.code}`}
                              checked={chosen.includes(reason.code)}
                              onCheckedChange={(checked) =>
                                updateBook(book, { reasons: checked === true ? [...chosen, reason.code] : chosen.filter((code) => code !== reason.code) })
                              }
                            />
                            <label htmlFor={`${id}-${reason.code}`}>{reason.label}</label>
                          </div>
                        ))}
                      </div>
                      <FieldError errors={bookErrors.reasons} />
                      {chosen.includes(OTHER_REASON) ? (
                        <Field data-invalid={(bookErrors.other?.length ?? 0) > 0}>
                          <FieldLabel htmlFor={`${id}-other`} required>
                            Otro motivo
                          </FieldLabel>
                          <Textarea id={`${id}-other`} value={entry.other ?? ""} rows={2} maxLength={1000} onChange={(event) => updateBook(book, { other: event.target.value })} />
                          <FieldError errors={bookErrors.other} />
                        </Field>
                      ) : null}
                    </Field>
                  ) : null}
                </div>
              )
            })}
        </div>
      ))}
    </div>
  )
}
