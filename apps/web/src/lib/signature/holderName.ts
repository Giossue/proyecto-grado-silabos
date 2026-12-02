const words = (name: string): string[] =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('es')
    .split(/\s+/)
    .filter(Boolean)
    .sort();

export function sameHolderName(holder: string, user: string): boolean {
  const left = words(holder);
  const right = words(user);
  return left.length > 0 && left.length === right.length && left.every((word, index) => word === right[index]);
}
