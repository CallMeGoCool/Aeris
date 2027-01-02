export function normalizeNumericExpression(input) {
  if (typeof input !== 'string' || input.length > 300) throw new Error('Expression must be a short text formula.')
  let source = input.trim()
    .replace(/[−–]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/[²³⁴⁵⁶⁷⁸⁹]/g, (value) => '^' + String('²³⁴⁵⁶⁷⁸⁹'.indexOf(value) + 2))
  // Accept common equation notation: y = ..., f(x) = ..., or g = ...
  source = source.replace(/^(?:(?:y|f\s*\(\s*x\s*\)|[a-z]\w*)\s*=\s*)/i, '')
  // Remove a trailing prose explanation only when it is clearly separated.
  source = source.replace(/\s+(?:where|with)\s+(?:x|the variable|for x)\b[\s\S]*$/i, '').trim()
  // Insert explicit multiplication for common mathematical shorthand (4x, 2(x+1), (x+1)(x-1)).
  source = source
    .replace(/(\d|\))\s*(?=[A-Za-z_(])/g, (match, previous, offset, whole) => {
      const next = whole.slice(offset + match.length).match(/^[A-Za-z_]/)?.[0]
      const rest = whole.slice(offset + match.length)
      if ((next === 'e' || next === 'E') && /^[eE][+-]?\d/.test(rest)) return match
      return previous + '*'
    })
    .replace(/\b([A-Za-z_]\w*)\s*(?=\()/g, (match, name) => /^(?:sin|cos|tan|sqrt|abs|ln|log|exp|floor|ceil)$/i.test(name) ? name + '(' : name + '*(')
    .replace(/\)\s*(?=[A-Za-z_])/g, ')*')
  return source
}

export function compileNumericExpression(input, allowed = new Set(['x'])) {
  const source = normalizeNumericExpression(input)
  const tokens = source.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z_][A-Za-z0-9_]*|\*\*|[+\-*/^(),]/g) ?? []
  if (!tokens.length || tokens.length > 120 || tokens.join('').replace(/\s/g, '') !== source.replace(/\s/g, '')) throw new Error('Unsupported expression syntax.')
  let index = 0
  const peek = () => tokens[index]
  const take = () => tokens[index++]
  const functions = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs,
    ln: Math.log, log: Math.log10, exp: Math.exp, floor: Math.floor, ceil: Math.ceil,
  }
  function primary() {
    const token = take()
    if (!token) throw new Error('Incomplete expression.')
    if (token === '(') {
      const value = additive()
      if (take() !== ')') throw new Error('Missing closing parenthesis.')
      return value
    }
    if (/^(?:\d|\.)/.test(token)) {
      const value = Number(token)
      if (!Number.isFinite(value)) throw new Error('Invalid number.')
      return () => value
    }
    if (/^[A-Za-z_]/.test(token)) {
      if (peek() === '(' && functions[token]) {
        take()
        const argument = additive()
        if (take() !== ')') throw new Error('Function calls accept one argument.')
        const fn = functions[token]
        return (variables) => fn(argument(variables))
      }
      if (token === 'pi') return () => Math.PI
      if (token === 'e') return () => Math.E
      if (!allowed.has(token)) throw new Error('Unknown variable: ' + token)
      return (variables) => variables[token] ?? 0
    }
    throw new Error('Unexpected token: ' + token)
  }
  function unary() {
    if (peek() === '+') { take(); return unary() }
    if (peek() === '-') { take(); const value = unary(); return (variables) => -value(variables) }
    return power()
  }
  function power() {
    const left = primary()
    if (peek() === '^' || peek() === '**') {
      take()
      const right = unary()
      return (variables) => Math.pow(left(variables), right(variables))
    }
    return left
  }
  function multiplicative() {
    let left = unary()
    while (peek() === '*' || peek() === '/') {
      const operator = take()
      const previous = left
      const right = unary()
      left = operator === '*' ? (variables) => previous(variables) * right(variables) : (variables) => previous(variables) / right(variables)
    }
    return left
  }
  function additive() {
    let left = multiplicative()
    while (peek() === '+' || peek() === '-') {
      const operator = take()
      const previous = left
      const right = multiplicative()
      left = operator === '+' ? (variables) => previous(variables) + right(variables) : (variables) => previous(variables) - right(variables)
    }
    return left
  }
  const expression = additive()
  if (index !== tokens.length) throw new Error('Unexpected token: ' + peek())
  return expression
}
