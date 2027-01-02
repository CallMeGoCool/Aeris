export function normalizeNumericExpression(input: string): string
export function compileNumericExpression(input: string, allowed?: Set<string>): (variables: Record<string, number>) => number
