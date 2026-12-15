export function referencesIn(text: string): { line: number; reference: string }[]
export function globPatterns(text: string): string[]
export function globToRegExp(glob: string): RegExp
export function brokenReferences(root: string): string[]
