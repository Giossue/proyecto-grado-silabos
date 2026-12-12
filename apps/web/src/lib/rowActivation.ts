const INTERACTIVE = 'a,button,input,select,textarea,label,[role="menuitem"],[role="combobox"],[data-slot="table-actions"]';

export const clickableRowClass = 'group/row cursor-pointer';

export const rowLinkClass = 'rounded-xs text-inherit no-underline underline-offset-4 outline-hidden hover:underline group-hover/row:underline focus-visible:underline focus-ring';

export const rowButtonClass = `${rowLinkClass} cursor-pointer text-left`;

export const clickableCardClass = 'group/card cursor-pointer';

export const cardTitleClass = 'underline-offset-4 group-hover/card:underline group-focus-visible/card:underline';

export const activateRow = (event: Event, action: () => void): void => {
  const target = event.target;
  if (target instanceof Element && target.closest(INTERACTIVE) !== null) return;
  action();
};
