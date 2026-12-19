/** Las líneas de una devolución de Biblioteca: antes iban en una línea separadas por «; », ahora una por renglón como los comentarios de Coordinación.*/
export const libraryCommentLines = (comment: string): string[] =>
    comment
        .split(/[;\n]/)
        .map((line) => line.trim().replace(/\.$/, '').trim())
        .filter((line) => line !== '');
