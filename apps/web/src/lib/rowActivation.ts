const INTERACTIVE = 'a,button,input,select,textarea,label,[role="menuitem"],[role="combobox"],[data-slot="table-actions"]';

export const clickableRowClass = 'group/row cursor-pointer';

export const rowLinkClass = 'rounded-xs text-inherit no-underline underline-offset-4 outline-hidden hover:underline hover:text-primary-readable group-hover/row:underline group-hover/row:text-primary-readable focus-visible:underline focus-visible:text-primary-readable focus-ring';

export const rowButtonClass = `${rowLinkClass} cursor-pointer text-left`;

export const clickableCardClass = 'group/card cursor-pointer';

export const cardTitleClass = 'underline-offset-4 group-hover/card:underline group-hover/card:text-primary-readable group-focus-visible/card:underline group-focus-visible/card:text-primary-readable';

export const activateRow = (event: Event, action: () => void): void => {
  const target = event.target;
  if (target instanceof Element && target.closest(INTERACTIVE) !== null) return;
  action();
};
