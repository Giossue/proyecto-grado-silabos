"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import * as React from "react";
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, } from "@tanstack/react-table";
import { IconArrowDown, IconArrowUp, IconColumns3, IconDownload, IconFileSpreadsheet, IconFileTypeCsv, IconFilter, IconSearch, IconSelector, IconX, } from "@tabler/icons-react";
import { cn } from "../lib/utils.js";
import { escapeCsvCell, toExportValue } from "../lib/sanitize.js";
import { Button } from "./button.js";
import { DropdownMenu } from "./dropdown-menu.js";
import { Input } from "./input.js";
import { InputGroup } from "./input-group.js";
import { Select } from "./select.js";
import { Pagination } from "./pagination.js";
import { Popover } from "./popover.js";
import { Skeleton } from "./skeleton.js";
import { Table } from "./table.js";
export { createColumnHelper, flexRender } from "@tanstack/react-table";
function toSearchText(value) {
    if (value === null || value === undefined)
        return "";
    if (value instanceof Date)
        return value.toISOString();
    if (typeof value === "object") {
        try {
            return JSON.stringify(value);
        }
        catch {
            return String(value);
        }
    }
    return String(value);
}
function sanitizeFileName(fileName) {
    return fileName.replace(/[^a-zA-Z0-9-_]+/g, "_") || "tabla";
}
function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
}
function buildCsv(payload) {
    const header = payload.columns.map((column) => escapeCsvCell(column.label));
    const lines = payload.rows.map((row) => payload.columns.map((column) => escapeCsvCell(row[column.label])).join(","));
    return [`\uFEFF${header.join(",")}`, ...lines].join("\r\n");
}
function toExcelCell(value) {
    if (value instanceof Date ||
        typeof value === "number" ||
        typeof value === "boolean") {
        return value;
    }
    return String(toExportValue(value));
}
async function runExcelExport(payload) {
    // Importación diferida: `write-excel-file` viaja en un chunk separado que
    // solo se descarga cuando el usuario elige "Exportar Excel".
    const { default: writeExcelFile } = await import("write-excel-file/universal");
    const header = payload.columns.map((column) => ({
        value: column.label,
        fontWeight: "bold",
    }));
    const rows = payload.rows.map((row) => payload.columns.map((column) => toExcelCell(row[column.label])));
    const blob = await writeExcelFile([header, ...rows], {
        sheet: "Datos",
        dateFormat: "yyyy-mm-dd",
        stickyRowsCount: 1,
    }).toBlob();
    downloadBlob(blob, `${sanitizeFileName(payload.fileName)}.xlsx`);
}
/** Exportador CSV incluido por defecto (sin dependencias externas). */
export const csvDataTableExporter = {
    id: "csv",
    label: "Exportar CSV",
    description: "Valores separados por coma (.csv)",
    icon: IconFileTypeCsv,
    run: (payload) => {
        downloadBlob(new Blob([buildCsv(payload)], { type: "text/csv;charset=utf-8" }), `${sanitizeFileName(payload.fileName)}.csv`);
    },
};
/**
 * Exportador Excel incluido por defecto. Usa `write-excel-file`, que se
 * descarga solo cuando el usuario exporta.
 */
export const excelDataTableExporter = {
    id: "xlsx",
    label: "Exportar Excel",
    description: "Hoja de cálculo (.xlsx)",
    icon: IconFileSpreadsheet,
    run: (payload) => runExcelExport(payload),
};
export const defaultDataTableExporters = [
    csvDataTableExporter,
    excelDataTableExporter,
];
function asAccessorColumn(column) {
    return column;
}
function getColumnMeta(column) {
    return (column.meta ?? {});
}
function getColumnId(column) {
    if (column.id)
        return column.id;
    const accessorKey = asAccessorColumn(column).accessorKey;
    return typeof accessorKey === "string" ? accessorKey : undefined;
}
function getColumnLabel(column) {
    const meta = getColumnMeta(column);
    if (meta.label)
        return meta.label;
    if (typeof column.header === "string")
        return column.header;
    return getColumnId(column) ?? "";
}
function getColumnValue(column, row, index) {
    const accessorColumn = asAccessorColumn(column);
    if (accessorColumn.accessorFn)
        return accessorColumn.accessorFn(row, index);
    if (typeof accessorColumn.accessorKey === "string") {
        return row[accessorColumn.accessorKey];
    }
    const id = column.id;
    if (id && typeof row === "object" && row !== null && id in row) {
        return row[id];
    }
    return undefined;
}
function hasColumnValue(column) {
    const meta = getColumnMeta(column);
    const accessorColumn = asAccessorColumn(column);
    return Boolean(meta.exportValue ?? accessorColumn.accessorFn ?? accessorColumn.accessorKey);
}
function buildExportPayload(table, columnDefs, options) {
    const defsById = new Map(columnDefs.map((def) => [getColumnId(def), def]));
    const columns = [];
    table.getAllLeafColumns().forEach((column) => {
        const def = defsById.get(column.id) ?? column.columnDef;
        const meta = getColumnMeta(def);
        if (meta.exportable === false)
            return;
        if (options.visibleColumnsOnly && !column.getIsVisible())
            return;
        if (!hasColumnValue(def))
            return;
        const label = getColumnLabel(def);
        if (!label)
            return;
        columns.push({ id: column.id, label });
    });
    const rows = table.getSortedRowModel().rows.map((row) => {
        const output = {};
        columns.forEach((column) => {
            const def = defsById.get(column.id);
            const meta = def ? getColumnMeta(def) : undefined;
            const raw = def
                ? (meta?.exportValue?.(row.original) ??
                    getColumnValue(def, row.original, row.index))
                : row.getValue(column.id);
            output[column.label] = toExportValue(raw);
        });
        return output;
    });
    return { fileName: options.fileName, columns, rows };
}
/** Índices de página visibles con elipsis, estilo Filament. */
function getVisiblePageIndexes(pageIndex, pageCount) {
    if (pageCount <= 7) {
        return Array.from({ length: pageCount }, (_, index) => index);
    }
    const window = new Set([
        0,
        pageCount - 1,
        pageIndex - 1,
        pageIndex,
        pageIndex + 1,
    ]);
    const pages = [...window]
        .filter((page) => page >= 0 && page < pageCount)
        .sort((a, b) => a - b);
    const items = [];
    pages.forEach((page, position) => {
        const previous = pages[position - 1];
        if (position > 0 && previous !== undefined && page - previous > 1) {
            items.push(previous === 0 ? "start-ellipsis" : "end-ellipsis");
        }
        items.push(page);
    });
    return items;
}
export function useDataTableController({ data, columns, pageSize = 10, enableSorting = true, initialSorting = [], initialFilters = [], initialColumnVisibility = {}, searchColumnId, pagination: controlledPagination, onPaginationChange, pageCount, manualPagination = false, }) {
    const [sorting, setSorting] = React.useState(initialSorting);
    const [columnFilters, setColumnFilters] = React.useState(initialFilters);
    const [columnVisibility, setColumnVisibility] = React.useState(initialColumnVisibility);
    const [globalFilter, setGlobalFilter] = React.useState("");
    const [internalPagination, setInternalPagination] = React.useState({ pageIndex: 0, pageSize });
    const columnDefs = React.useMemo(() => columns.map((column) => {
        const meta = getColumnMeta(column);
        const accessorColumn = asAccessorColumn(column);
        const hasAccessor = Boolean(accessorColumn.accessorFn ?? accessorColumn.accessorKey);
        return {
            ...column,
            enableSorting: column.enableSorting ?? (enableSorting && meta.sortable !== false),
            enableColumnFilter: column.enableColumnFilter ?? meta.filterable ?? hasAccessor,
            enableHiding: column.enableHiding ?? meta.hideable !== false,
        };
    }), [columns, enableSorting]);
    const columnMeta = React.useMemo(() => new Map(columnDefs
        .map((column) => [getColumnId(column), getColumnMeta(column)])
        .filter((entry) => Boolean(entry[0]))), [columnDefs]);
    const searchColumnIds = React.useMemo(() => {
        const ids = columnDefs
            .filter((column) => {
            const id = getColumnId(column);
            if (!id)
                return false;
            const meta = getColumnMeta(column);
            return meta.searchable !== false || id === searchColumnId;
        })
            .map((column) => getColumnId(column))
            .filter((id) => Boolean(id));
        return searchColumnId ? ids.filter((id) => id === searchColumnId) : ids;
    }, [columnDefs, searchColumnId]);
    const globalFilterFn = React.useCallback((row, _columnId, value) => {
        const query = String(value ?? "")
            .trim()
            .toLowerCase();
        if (!query)
            return true;
        return searchColumnIds.some((id) => {
            const meta = columnMeta.get(id);
            const rawValue = meta?.searchValue
                ? meta.searchValue(row.original)
                : row.getValue(id);
            return toSearchText(rawValue).toLowerCase().includes(query);
        });
    }, [columnMeta, searchColumnIds]);
    const pagination = controlledPagination ?? internalPagination;
    const handlePaginationChange = React.useCallback((updater) => {
        if (!controlledPagination) {
            setInternalPagination((current) => typeof updater === "function" ? updater(current) : updater);
        }
        onPaginationChange?.(updater);
    }, [controlledPagination, onPaginationChange]);
    // Solo sincroniza cuando cambia la prop `pageSize` (control externo).
    // Comparar contra el estado interno revertiría la selección del usuario.
    const pageSizePropRef = React.useRef(pageSize);
    React.useEffect(() => {
        if (controlledPagination)
            return;
        if (pageSizePropRef.current !== pageSize) {
            pageSizePropRef.current = pageSize;
            setInternalPagination({ pageIndex: 0, pageSize });
        }
    }, [controlledPagination, pageSize]);
    const table = useReactTable({
        data,
        columns: columnDefs,
        state: {
            sorting,
            columnFilters,
            columnVisibility,
            globalFilter,
            pagination,
        },
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        onColumnVisibilityChange: setColumnVisibility,
        onGlobalFilterChange: setGlobalFilter,
        onPaginationChange: handlePaginationChange,
        globalFilterFn,
        getCoreRowModel: getCoreRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        manualPagination,
        pageCount: manualPagination ? pageCount : undefined,
        autoResetPageIndex: false,
    });
    return {
        table,
        columnDefs,
        globalFilter,
        setGlobalFilter: (value) => setGlobalFilter(value),
        searchColumnIds,
    };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const DataTableContext = React.createContext(null);
export function useDataTable() {
    const context = React.useContext(DataTableContext);
    if (!context) {
        throw new Error("useDataTable debe usarse dentro de <DataTable>");
    }
    return context;
}
/* ------------------------------------------------------------------ */
/* Subpiezas                                                           */
/* ------------------------------------------------------------------ */
function DataTableToolbarRoot({ className, ...props }) {
    return (_jsx("div", { "data-slot": "data-table-toolbar", className: cn("flex flex-col items-stretch gap-2 lg:flex-row lg:items-center lg:justify-between", className), ...props }));
}
function DataTableSearchRoot({ className, ...props }) {
    const { globalFilter, setGlobalFilter, searchPlaceholder, searchColumnIds } = useDataTable();
    if (searchColumnIds.length === 0)
        return null;
    return (_jsx("div", { "data-slot": "data-table-search", className: cn("min-w-0 flex-1", className), ...props, children: _jsxs(InputGroup, { className: "w-full sm:w-72 lg:w-96", children: [_jsx(InputGroup.Addon, { children: _jsx(IconSearch, { "aria-hidden": true }) }), _jsx(InputGroup.Input, { value: globalFilter, onChange: (event) => setGlobalFilter(event.target.value), placeholder: searchPlaceholder, "aria-label": searchPlaceholder })] }) }));
}
function DataTableFiltersRoot({ className, ...props }) {
    const { table, labels } = useDataTable();
    const filterableColumns = React.useMemo(() => table.getAllLeafColumns().filter((column) => {
        if (!column.getCanFilter())
            return false;
        const accessorColumn = asAccessorColumn(column.columnDef);
        return Boolean(accessorColumn.accessorFn ?? accessorColumn.accessorKey);
    }), [table]);
    const activeFilterCount = table
        .getState()
        .columnFilters.filter(({ value }) => value !== undefined && value !== "").length;
    if (filterableColumns.length === 0)
        return null;
    return (_jsx("div", { "data-slot": "data-table-filters", className: cn(className), ...props, children: _jsxs(Popover, { children: [_jsx(Popover.Trigger, { render: _jsxs(Button, { variant: "outline", size: "sm", className: "w-full sm:w-auto", children: [_jsx(IconFilter, { className: "size-4.5" }), labels.filters, activeFilterCount > 0 ? ` (${activeFilterCount})` : ""] }) }), _jsxs(Popover.Content, { align: "end", className: "w-72 space-y-3", children: [_jsx(Popover.Header, { children: _jsx(Popover.Title, { children: labels.filterPanelTitle }) }), filterableColumns.map((column) => (_jsxs("div", { className: "space-y-1.5", children: [_jsx("label", { className: "text-xs font-medium text-foreground", htmlFor: `${column.id}-filter`, children: getColumnLabel(column.columnDef) }), _jsx(Input, { id: `${column.id}-filter`, value: String(column.getFilterValue() ?? ""), onChange: (event) => column.setFilterValue(event.target.value), placeholder: "Escribe para filtrar...", className: "h-8" })] }, column.id))), activeFilterCount > 0 && (_jsxs(Button, { variant: "ghost", size: "sm", className: "w-full", onClick: () => table.resetColumnFilters(), children: [_jsx(IconX, { className: "size-4.5" }), labels.clearFilters, " (", activeFilterCount, ")"] }))] })] }) }));
}
function DataTableExportRoot({ className, ...props }) {
    const { exporters, labels, exportingId, runExporter, totalRowCount } = useDataTable();
    if (exporters.length === 0)
        return null;
    const isBusy = exportingId !== null;
    const isEmpty = totalRowCount === 0;
    if (exporters.length === 1) {
        const exporter = exporters[0];
        if (!exporter)
            return null;
        const ExportIcon = exporter.icon ?? IconDownload;
        return (_jsx("div", { "data-slot": "data-table-export", className: cn(className), ...props, children: _jsxs(Button, { variant: "outline", size: "sm", className: "w-full sm:w-auto", disabled: isBusy || isEmpty, onClick: () => void runExporter(exporter), children: [_jsx(ExportIcon, { className: "size-4.5" }), exportingId === exporter.id ? "Exportando..." : exporter.label] }) }));
    }
    return (_jsx("div", { "data-slot": "data-table-export", className: cn(className), ...props, children: _jsxs(DropdownMenu, { children: [_jsx(DropdownMenu.Trigger, { render: _jsxs(Button, { variant: "outline", size: "sm", className: "w-full sm:w-auto", disabled: isBusy || isEmpty, children: [_jsx(IconDownload, { className: "size-4.5" }), isBusy ? "Exportando..." : labels.export] }) }), _jsx(DropdownMenu.Content, { align: "end", className: "w-60", children: _jsxs(DropdownMenu.Group, { children: [_jsx(DropdownMenu.Label, { children: labels.export }), _jsx(DropdownMenu.Separator, {}), exporters.map((exporter) => {
                                const ExportIcon = exporter.icon ?? IconDownload;
                                return (_jsxs(DropdownMenu.Item, { disabled: isBusy || isEmpty, onClick: () => void runExporter(exporter), children: [_jsx(ExportIcon, { className: "size-4.5 text-muted-foreground" }), _jsxs("span", { className: "flex flex-col", children: [_jsx("span", { children: exporter.label }), exporter.description && (_jsx("span", { className: "text-xs text-muted-foreground", children: exporter.description }))] })] }, exporter.id));
                            })] }) })] }) }));
}
function DataTableColumnsRoot({ className, ...props }) {
    const { table, labels } = useDataTable();
    const hideableColumns = table
        .getAllLeafColumns()
        .filter((column) => column.getCanHide());
    if (hideableColumns.length === 0)
        return null;
    const hiddenCount = hideableColumns.filter((column) => !column.getIsVisible()).length;
    return (_jsx("div", { "data-slot": "data-table-columns", className: cn(className), ...props, children: _jsxs(DropdownMenu, { children: [_jsx(DropdownMenu.Trigger, { render: _jsxs(Button, { variant: "outline", size: "sm", className: "w-full sm:w-auto", children: [_jsx(IconColumns3, { className: "size-4.5" }), labels.columns, hiddenCount > 0 ? ` (${hiddenCount})` : ""] }) }), _jsx(DropdownMenu.Content, { align: "end", className: "w-56", children: _jsxs(DropdownMenu.Group, { children: [_jsx(DropdownMenu.Label, { children: labels.columns }), _jsx(DropdownMenu.Separator, {}), hideableColumns.map((column) => (_jsx(DropdownMenu.CheckboxItem, { checked: column.getIsVisible(), onCheckedChange: (checked) => column.toggleVisibility(Boolean(checked)), children: getColumnLabel(column.columnDef) || column.id }, column.id))), hiddenCount > 0 && (_jsxs(_Fragment, { children: [_jsx(DropdownMenu.Separator, {}), _jsx(DropdownMenu.Item, { onClick: () => table.resetColumnVisibility(), children: labels.showAllColumns })] }))] }) })] }) }));
}
function DataTableToolbarActions({ className, ...props }) {
    return (_jsx("div", { "data-slot": "data-table-toolbar-actions", className: cn(
        // ms-auto: las acciones quedan a la derecha aunque no haya buscador.
        "flex min-w-0 flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end lg:ms-auto", className), ...props }));
}
function DataTableViewRoot({ className, ...props }) {
    const { table, isLoading, emptyMessage } = useDataTable();
    const pageSize = table.getState().pagination.pageSize;
    const skeletonRows = Math.min(Math.max(pageSize, 1), 8);
    const visibleColumns = table.getVisibleLeafColumns().length;
    return (_jsx("div", { "data-slot": "data-table-view", className: cn("overflow-hidden rounded-lg border bg-card", className), ...props, children: _jsxs(Table, { children: [_jsx(Table.Header, { children: table.getHeaderGroups().map((headerGroup) => (_jsx(Table.Row, { className: "bg-muted/30", children: headerGroup.headers.map((header) => {
                            const canSort = header.column.getCanSort();
                            const sorted = header.column.getIsSorted();
                            return (_jsx(Table.Head, { "aria-sort": sorted === "asc"
                                    ? "ascending"
                                    : sorted === "desc"
                                        ? "descending"
                                        : canSort
                                            ? "none"
                                            : undefined, className: cn(canSort && "cursor-pointer select-none"), onClick: canSort
                                    ? header.column.getToggleSortingHandler()
                                    : undefined, children: _jsxs("span", { className: "flex items-center gap-1.5", children: [header.isPlaceholder
                                            ? null
                                            : flexRender(header.column.columnDef.header, header.getContext()), canSort &&
                                            (sorted === "asc" ? (_jsx(IconArrowUp, { className: "size-3.5 text-foreground" })) : sorted === "desc" ? (_jsx(IconArrowDown, { className: "size-3.5 text-foreground" })) : (_jsx(IconSelector, { className: "size-3.5 text-muted-foreground" })))] }) }, header.id));
                        }) }, headerGroup.id))) }), _jsx(Table.Body, { children: isLoading ? (Array.from({ length: skeletonRows }).map((_, index) => (_jsx(Table.Row, { children: _jsx(Table.Cell, { colSpan: Math.max(visibleColumns, 1), children: _jsx(Skeleton, { className: "h-10 w-full" }) }) }, `skeleton-${index}`)))) : table.getRowModel().rows.length > 0 ? (table.getRowModel().rows.map((row) => (_jsx(Table.Row, { className: "hover:bg-muted/40", children: row.getVisibleCells().map((cell) => (_jsx(Table.Cell, { children: flexRender(cell.column.columnDef.cell, cell.getContext()) }, cell.id))) }, row.id)))) : (_jsx(Table.Row, { children: _jsx(Table.Cell, { colSpan: Math.max(visibleColumns, 1), className: "h-24 text-center whitespace-normal text-muted-foreground", children: emptyMessage }) })) })] }) }));
}
function DataTableSummaryRoot({ className, ...props }) {
    const { totalRowCount, formatRecords } = useDataTable();
    return (_jsx("div", { "data-slot": "data-table-summary", className: cn("text-sm text-muted-foreground", className), ...props, children: formatRecords(totalRowCount) }));
}
function DataTablePageSizeRoot({ className, ...props }) {
    const { table, pageSizeOptions, formatPageSize, isLoading } = useDataTable();
    const currentSize = table.getState().pagination.pageSize;
    const options = Array.from(new Set([...pageSizeOptions, currentSize])).sort((a, b) => a - b);
    const items = options.map((size) => ({
        value: size,
        label: formatPageSize(size),
    }));
    return (_jsxs(Select, { items: items, value: currentSize, disabled: isLoading, onValueChange: (size) => {
            if (size === null)
                return;
            // Vuelve a la primera página: conservar el índice actual podría
            // dejar una página vacía fuera de rango al aumentar el tamaño.
            table.setPagination({ pageIndex: 0, pageSize: size });
        }, children: [_jsx(Select.Trigger, { "data-slot": "data-table-page-size", size: "sm", "aria-label": formatPageSize(currentSize), className: cn(className), ...props, children: _jsx(Select.Value, {}) }), _jsx(Select.Content, { children: items.map((item) => (_jsx(Select.Item, { value: item.value, className: "text-sm", children: item.label }, item.value))) })] }));
}
function DataTablePaginationRoot({ className, ...props }) {
    const { table, resolvedPageCount, labels, isLoading, formatPage } = useDataTable();
    const pageIndex = table.getState().pagination.pageIndex;
    const items = getVisiblePageIndexes(pageIndex, resolvedPageCount);
    return (_jsx(Pagination, { "data-slot": "data-table-pagination", "aria-label": formatPage(pageIndex + 1, resolvedPageCount), className: cn("mx-0 w-auto justify-start", className), ...props, children: _jsxs(Pagination.Content, { className: "flex-wrap gap-1", children: [_jsx(Pagination.Item, { children: _jsx(Pagination.Previous, { size: "sm", text: labels.previous, "aria-label": labels.previous, onClick: () => table.previousPage(), disabled: !table.getCanPreviousPage() || isLoading }) }), items.map((item) => typeof item === "number" ? (_jsx(Pagination.Item, { children: _jsx(Pagination.Link, { size: "icon-sm", isActive: item === pageIndex, "aria-label": formatPage(item + 1, resolvedPageCount), onClick: () => table.setPageIndex(item), disabled: isLoading, children: item + 1 }) }, `page-${item}`)) : (_jsx(Pagination.Item, { children: _jsx(Pagination.Ellipsis, { className: "size-7" }) }, item))), _jsx(Pagination.Item, { children: _jsx(Pagination.Next, { size: "sm", text: labels.next, "aria-label": labels.next, onClick: () => table.nextPage(), disabled: !table.getCanNextPage() || isLoading }) })] }) }));
}
function DataTableFooterRoot({ className, ...props }) {
    const { formatPage, resolvedPageCount, table } = useDataTable();
    const pageIndex = table.getState().pagination.pageIndex;
    return (_jsxs("div", { "data-slot": "data-table-footer", className: cn("flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between", className), ...props, children: [_jsxs("div", { className: "flex min-w-0 flex-wrap items-center gap-2", children: [_jsx(DataTableSummaryRoot, {}), _jsx("span", { "aria-hidden": true, className: "text-sm text-muted-foreground", children: "\u00B7" }), _jsx("span", { className: "text-sm text-muted-foreground", children: formatPage(pageIndex + 1, resolvedPageCount) }), _jsx(DataTablePageSizeRoot, {})] }), _jsx("div", { className: "flex justify-start sm:justify-end", children: _jsx(DataTablePaginationRoot, {}) })] }));
}
const defaultLabels = {
    filters: "Filtrar",
    export: "Exportar",
    columns: "Columnas",
    previous: "Anterior",
    next: "Siguiente",
    clearFilters: "Limpiar filtros",
    showAllColumns: "Mostrar todas",
    filterPanelTitle: "Filtros",
};
function DataTableRoot({ columns, data, enableSearch = true, searchColumnId, filterColumn, searchPlaceholder = "Buscar registros...", enableFilters = true, enableSorting = true, enableExport = true, exporters = defaultDataTableExporters, exportFileName = "tabla", exportVisibleColumnsOnly = false, onExportError, enableColumnVisibility = true, initialColumnVisibility, enablePagination = true, pageSize = 10, pageSizeOptions = [5, 10, 20, 50, 100], initialSorting, initialFilters, pagination, onPaginationChange, pageCount, totalRows, manualPagination = false, emptyMessage = "No se encontraron resultados.", isLoading = false, className, toolbar, footer, labels: labelOverrides, formatRecords = (count) => `${count} registro(s)`, formatPage = (page, pages) => `Página ${page} de ${pages}`, formatPageSize = (size) => `${size} por página`, }) {
    const labels = React.useMemo(() => ({ ...defaultLabels, ...labelOverrides }), [labelOverrides]);
    const [exportingId, setExportingId] = React.useState(null);
    const controller = useDataTableController({
        data,
        columns: columns,
        pageSize,
        enableSorting,
        initialSorting,
        initialFilters,
        initialColumnVisibility,
        searchColumnId: searchColumnId ?? filterColumn,
        pagination,
        onPaginationChange,
        pageCount,
        manualPagination,
    });
    const { table, columnDefs } = controller;
    const resolvedPageCount = manualPagination
        ? Math.max(pageCount ?? 1, 1)
        : Math.max(table.getPageCount(), 1);
    const totalRowCount = manualPagination
        ? (totalRows ?? data.length)
        : table.getFilteredRowModel().rows.length;
    const runExporter = React.useCallback(async (exporter) => {
        setExportingId(exporter.id);
        try {
            const payload = buildExportPayload(table, columnDefs, {
                fileName: exportFileName,
                visibleColumnsOnly: exportVisibleColumnsOnly,
            });
            await exporter.run(payload);
        }
        catch (error) {
            if (onExportError) {
                onExportError(error, exporter);
            }
            else {
                console.error(`[data-table] No se pudo exportar con "${exporter.id}"`, error);
            }
        }
        finally {
            setExportingId(null);
        }
    }, [table, columnDefs, exportFileName, exportVisibleColumnsOnly, onExportError]);
    const contextValue = React.useMemo(() => ({
        table,
        columnDefs,
        globalFilter: controller.globalFilter,
        setGlobalFilter: controller.setGlobalFilter,
        searchColumnIds: enableSearch ? controller.searchColumnIds : [],
        searchPlaceholder,
        exporters: enableExport ? exporters : [],
        exportFileName,
        exportVisibleColumnsOnly,
        onExportError,
        exportingId,
        runExporter,
        pageSizeOptions,
        totalRowCount,
        resolvedPageCount,
        isLoading,
        emptyMessage,
        labels,
        formatRecords,
        formatPage,
        formatPageSize,
    }), [
        table,
        columnDefs,
        controller.globalFilter,
        controller.setGlobalFilter,
        controller.searchColumnIds,
        enableSearch,
        searchPlaceholder,
        enableExport,
        exporters,
        exportFileName,
        exportVisibleColumnsOnly,
        onExportError,
        exportingId,
        runExporter,
        pageSizeOptions,
        totalRowCount,
        resolvedPageCount,
        isLoading,
        emptyMessage,
        labels,
        formatRecords,
        formatPage,
        formatPageSize,
    ]);
    return (_jsx(DataTableContext.Provider, { value: contextValue, children: _jsxs("div", { "data-slot": "data-table", className: cn("space-y-3", className), children: [toolbar === undefined ? (_jsxs(DataTableToolbarRoot, { children: [_jsx(DataTableSearchRoot, {}), _jsxs(DataTableToolbarActions, { children: [enableFilters && _jsx(DataTableFiltersRoot, {}), enableExport && _jsx(DataTableExportRoot, {}), enableColumnVisibility && _jsx(DataTableColumnsRoot, {})] })] })) : (toolbar), _jsx(DataTableViewRoot, {}), enablePagination &&
                    (footer === undefined ? _jsx(DataTableFooterRoot, {}) : footer)] }) }));
}
DataTableRoot.displayName = "DataTable";
DataTableToolbarRoot.displayName = "DataTable.Toolbar";
DataTableToolbarActions.displayName = "DataTable.ToolbarActions";
DataTableSearchRoot.displayName = "DataTable.Search";
DataTableFiltersRoot.displayName = "DataTable.Filters";
DataTableExportRoot.displayName = "DataTable.Export";
DataTableColumnsRoot.displayName = "DataTable.Columns";
DataTableViewRoot.displayName = "DataTable.View";
DataTableFooterRoot.displayName = "DataTable.Footer";
DataTableSummaryRoot.displayName = "DataTable.Summary";
DataTablePageSizeRoot.displayName = "DataTable.PageSize";
DataTablePaginationRoot.displayName = "DataTable.Pagination";
export const DataTable = Object.assign(DataTableRoot, {
    Root: DataTableRoot,
    Toolbar: DataTableToolbarRoot,
    ToolbarActions: DataTableToolbarActions,
    Search: DataTableSearchRoot,
    Filters: DataTableFiltersRoot,
    Export: DataTableExportRoot,
    Columns: DataTableColumnsRoot,
    View: DataTableViewRoot,
    Footer: DataTableFooterRoot,
    Summary: DataTableSummaryRoot,
    PageSize: DataTablePageSizeRoot,
    Pagination: DataTablePaginationRoot,
});
export { DataTableRoot, DataTableToolbarRoot, DataTableToolbarActions, DataTableSearchRoot, DataTableFiltersRoot, DataTableExportRoot, DataTableColumnsRoot, DataTableViewRoot, DataTableFooterRoot, DataTableSummaryRoot, DataTablePageSizeRoot, DataTablePaginationRoot, };
