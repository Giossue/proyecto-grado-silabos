import type { TablerIcon } from "@tabler/icons-react"

export type NavigableHref = string | { url: string };

export type BreadcrumbItem = {
    title: string;
    href?: NavigableHref;
};

export type NavItem = {
    title: string;
    href: NavigableHref;
    icon?: TablerIcon;
    isActive?: boolean;
    /** Other address prefixes that belong to this entry. */
    activeUrls?: string[];
    badge?: number;
    items?: NavItem[];
};
