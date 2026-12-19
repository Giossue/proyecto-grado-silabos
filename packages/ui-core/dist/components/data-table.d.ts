import * as React from "react";
import { type ColumnDef, type ColumnFiltersState, type OnChangeFn, type PaginationState, type SortingState, type Table as TanStackTable, type VisibilityState } from "@tanstack/react-table";
import { Select } from "./select.js";
export { createColumnHelper, flexRender } from "@tanstack/react-table";
export type { ColumnDef, ColumnFiltersState, FilterFn, OnChangeFn, PaginationState, SortingState, Table as TanStackTable, VisibilityState, } from "@tanstack/react-table";
/**
 * Banderas declarativas por columna. Complementan las opciones nativas
 * de TanStack (`enableSorting`, `enableColumnFilter`, `enableHiding`):
 * cuando la opción nativa es `undefined`, se usa el valor del meta.
 */
export interface DataTableColumnMeta<TData> {
    /** Etiqueta legible usada en filtros, columnas y exportación. */
    label?: string;
    /** Permite ordenamiento. Por defecto `true`. */
    sortable?: boolean;
    /** Aparece en el panel de filtros. Por defecto `true` si hay accesor. */
    filterable?: boolean;
    /** Participa en la búsqueda global. Por defecto `true`. */
    searchable?: boolean;
    /** Se incluye al exportar. Por defecto `true`. */
    exportable?: boolean;
    /** Puede ocultarse desde el menú de columnas. Por defecto `true`. */
    hideable?: boolean;
    /** Valor personalizado para la búsqueda global. */
    searchValue?: (row: TData) => unknown;
    /** Valor personalizado para la exportación. */
    exportValue?: (row: TData) => unknown;
}
export type DataTableColumn<TData, TValue = unknown> = ColumnDef<TData, TValue> & {
    meta?: DataTableColumnMeta<TData>;
};
export interface DataTableExportColumn {
    id: string;
    label: string;
}
export interface DataTableExportPayload {
    fileName: string;
    columns: DataTableExportColumn[];
    /** Filas ya resueltas como `etiqueta -> valor` (filtradas y ordenadas). */
    rows: Record<string, unknown>[];
}
/**
 * Estrategia de exportación. El `DataTable` resuelve las filas y columnas
 * y delega la serialización al exportador, por lo que añadir un formato
 * nuevo (PDF, portapapeles, impresión…) es solo implementar `run`.
 */
export interface DataTableExporter {
    id: string;
    label: string;
    description?: string;
    icon?: React.ComponentType<{
        className?: string;
    }>;
    run: (payload: DataTableExportPayload) => void | Promise<void>;
}
export type DataTableExportErrorHandler = (error: unknown, exporter: DataTableExporter) => void;
/** Exportador CSV incluido por defecto (sin dependencias externas). */
export declare const csvDataTableExporter: DataTableExporter;
/**
 * Exportador Excel incluido por defecto. Usa `write-excel-file`, que se
 * descarga solo cuando el usuario exporta.
 */
export declare const excelDataTableExporter: DataTableExporter;
export declare const defaultDataTableExporters: DataTableExporter[];
export interface DataTableControllerOptions<TData> {
    data: TData[];
    columns: ColumnDef<TData, unknown>[];
    pageSize?: number;
    enableSorting?: boolean;
    initialSorting?: SortingState;
    initialFilters?: ColumnFiltersState;
    initialColumnVisibility?: VisibilityState;
    searchColumnId?: string;
    pagination?: PaginationState;
    onPaginationChange?: OnChangeFn<PaginationState>;
    pageCount?: number;
    manualPagination?: boolean;
}
export interface DataTableController<TData> {
    table: TanStackTable<TData>;
    columnDefs: ColumnDef<TData, unknown>[];
    globalFilter: string;
    setGlobalFilter: (value: string) => void;
    searchColumnIds: string[];
}
export declare function useDataTableController<TData>({ data, columns, pageSize, enableSorting, initialSorting, initialFilters, initialColumnVisibility, searchColumnId, pagination: controlledPagination, onPaginationChange, pageCount, manualPagination, }: DataTableControllerOptions<TData>): DataTableController<TData>;
export interface DataTableTextLabels {
    filters: string;
    export: string;
    columns: string;
    previous: string;
    next: string;
    clearFilters: string;
    showAllColumns: string;
    filterPanelTitle: string;
}
export interface DataTableContextValue<TData> {
    table: TanStackTable<TData>;
    columnDefs: ColumnDef<TData, unknown>[];
    globalFilter: string;
    setGlobalFilter: (value: string) => void;
    searchColumnIds: string[];
    searchPlaceholder: string;
    exporters: DataTableExporter[];
    exportFileName: string;
    exportVisibleColumnsOnly: boolean;
    onExportError?: DataTableExportErrorHandler;
    exportingId: string | null;
    runExporter: (exporter: DataTableExporter) => Promise<void>;
    pageSizeOptions: number[];
    totalRowCount: number;
    resolvedPageCount: number;
    isLoading: boolean;
    emptyMessage: string;
    labels: DataTableTextLabels;
    formatRecords: (count: number) => string;
    formatPage: (page: number, pages: number) => string;
    formatPageSize: (size: number) => string;
}
export declare function useDataTable<TData>(): DataTableContextValue<TData>;
declare function DataTableToolbarRoot({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace DataTableToolbarRoot {
    var displayName: string;
}
declare function DataTableSearchRoot({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element | null;
declare namespace DataTableSearchRoot {
    var displayName: string;
}
declare function DataTableFiltersRoot({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element | null;
declare namespace DataTableFiltersRoot {
    var displayName: string;
}
declare function DataTableExportRoot({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element | null;
declare namespace DataTableExportRoot {
    var displayName: string;
}
declare function DataTableColumnsRoot({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element | null;
declare namespace DataTableColumnsRoot {
    var displayName: string;
}
declare function DataTableToolbarActions({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace DataTableToolbarActions {
    var displayName: string;
}
declare function DataTableViewRoot({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace DataTableViewRoot {
    var displayName: string;
}
declare function DataTableSummaryRoot({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace DataTableSummaryRoot {
    var displayName: string;
}
declare function DataTablePageSizeRoot({ className, ...props }: Omit<React.ComponentProps<typeof Select.Trigger>, "children" | "size">): React.JSX.Element;
declare namespace DataTablePageSizeRoot {
    var displayName: string;
}
declare function DataTablePaginationRoot({ className, ...props }: React.ComponentProps<"nav">): React.JSX.Element;
declare namespace DataTablePaginationRoot {
    var displayName: string;
}
declare function DataTableFooterRoot({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace DataTableFooterRoot {
    var displayName: string;
}
export interface DataTableProps<TData, TValue = unknown> {
    columns: DataTableColumn<TData, TValue>[];
    data: TData[];
    /** Búsqueda global (barra superior izquierda). Por defecto `true`. */
    enableSearch?: boolean;
    /** Restringe la búsqueda global a una columna. */
    searchColumnId?: string;
    /** Alias histórico de `searchColumnId`. */
    filterColumn?: string;
    searchPlaceholder?: string;
    /** Botón de filtros por columna. Por defecto `true`. */
    enableFilters?: boolean;
    /** Ordenamiento global. Por defecto `true` (respeta meta por columna). */
    enableSorting?: boolean;
    /** Botón/menú de exportación. Por defecto `true`. */
    enableExport?: boolean;
    /** Estrategias de exportación (CSV y Excel por defecto, extensible). */
    exporters?: DataTableExporter[];
    exportFileName?: string;
    /** Exporta solo columnas visibles. Por defecto `false`. */
    exportVisibleColumnsOnly?: boolean;
    onExportError?: DataTableExportErrorHandler;
    /** Botón mostrar/ocultar columnas. Por defecto `true`. */
    enableColumnVisibility?: boolean;
    initialColumnVisibility?: VisibilityState;
    /** Paginación y pie (resumen + por página + páginas). Por defecto `true`. */
    enablePagination?: boolean;
    pageSize?: number;
    pageSizeOptions?: number[];
    initialSorting?: SortingState;
    initialFilters?: ColumnFiltersState;
    /** Paginación controlada (server-side). */
    pagination?: PaginationState;
    onPaginationChange?: OnChangeFn<PaginationState>;
    pageCount?: number;
    totalRows?: number;
    manualPagination?: boolean;
    emptyMessage?: string;
    isLoading?: boolean;
    className?: string;
    /** Reemplaza la barra superior (`null` la oculta). */
    toolbar?: React.ReactNode;
    /** Reemplaza el pie (`null` lo oculta). */
    footer?: React.ReactNode;
    labels?: Partial<DataTableTextLabels>;
    formatRecords?: (count: number) => string;
    formatPage?: (page: number, pages: number) => string;
    formatPageSize?: (size: number) => string;
}
declare function DataTableRoot<TData, TValue = unknown>({ columns, data, enableSearch, searchColumnId, filterColumn, searchPlaceholder, enableFilters, enableSorting, enableExport, exporters, exportFileName, exportVisibleColumnsOnly, onExportError, enableColumnVisibility, initialColumnVisibility, enablePagination, pageSize, pageSizeOptions, initialSorting, initialFilters, pagination, onPaginationChange, pageCount, totalRows, manualPagination, emptyMessage, isLoading, className, toolbar, footer, labels: labelOverrides, formatRecords, formatPage, formatPageSize, }: DataTableProps<TData, TValue>): React.JSX.Element;
declare namespace DataTableRoot {
    var displayName: string;
}
export declare const DataTable: typeof DataTableRoot & {
    Root: typeof DataTableRoot;
    Toolbar: typeof DataTableToolbarRoot;
    ToolbarActions: typeof DataTableToolbarActions;
    Search: typeof DataTableSearchRoot;
    Filters: typeof DataTableFiltersRoot;
    Export: typeof DataTableExportRoot;
    Columns: typeof DataTableColumnsRoot;
    View: typeof DataTableViewRoot;
    Footer: typeof DataTableFooterRoot;
    Summary: typeof DataTableSummaryRoot;
    PageSize: typeof DataTablePageSizeRoot;
    Pagination: typeof DataTablePaginationRoot;
};
export { DataTableRoot, DataTableToolbarRoot, DataTableToolbarActions, DataTableSearchRoot, DataTableFiltersRoot, DataTableExportRoot, DataTableColumnsRoot, DataTableViewRoot, DataTableFooterRoot, DataTableSummaryRoot, DataTablePageSizeRoot, DataTablePaginationRoot, };
