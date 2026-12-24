const INTERACTIVE = 'a,button,input,select,textarea,label,[role="menuitem"],[role="combobox"],[data-slot="table-actions"]';

/** With the cursor anywhere on the row, all its text is underlined like its link. Chips, switches and action buttons are inline blocks, so the underline skips them. */
export const clickableRowClass = 'group/row cursor-pointer [&>td]:underline-offset-4 hover:[&>td]:underline hover:[&>td]:text-primary-readable';

export const rowLinkClass = 'rounded-xs text-inherit no-underline underline-offset-4 outline-hidden hover:underline hover:text-primary-readable group-hover/row:underline group-hover/row:text-primary-readable focus-visible:underline focus-visible:text-primary-readable focus-ring';

export const rowButtonClass = `${rowLinkClass} cursor-pointer text-left`;

export const clickableCardClass = 'group/card cursor-pointer';

export const highlightCardClass = 'transition-[box-shadow] duration-250 hover:ring-primary-readable hover:shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary-readable)_15%,transparent)]';

export const highlightItemClass = 'transition-[box-shadow] duration-250 hover:shadow-[inset_0_0_0_1px_var(--primary-readable),inset_0_0_0_3px_color-mix(in_oklab,var(--primary-readable)_15%,transparent)]';

export const highlightBoxClass = 'hover:border-primary-readable hover:shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary-readable)_15%,transparent)]';

export const cardTitleClass = 'transition-colors duration-250 group-hover/card:text-primary-readable group-focus-visible/card:text-primary-readable';

export const activateRow = (event: Event, action: () => void): void => {
  const target = event.target;
  if (target instanceof Element && target.closest(INTERACTIVE) !== null) return;
  action();
};
