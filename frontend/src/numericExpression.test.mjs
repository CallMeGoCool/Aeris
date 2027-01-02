import test from 'node:test'
import assert from 'node:assert/strict'
import { compileNumericExpression, normalizeNumericExpression } from './numericExpression.js'

test('accepts equation prefixes, Unicode powers and implicit multiplication', () => {
  const fn = compileNumericExpression('y = x² - 4x + 3')
  assert.equal(fn({ x: 0 }), 3)
  assert.equal(fn({ x: 1 }), 0)
  assert.equal(fn({ x: 3 }), 0)
  assert.equal(fn({ x: 4 }), 3)
})

test('accepts named functions, constants and implicit multiplication by parentheses', () => {
  const fn = compileNumericExpression('f(x) = 2(x + 1) + sin(pi/2)')
  assert.ok(Math.abs(fn({ x: 2 }) - 7) < 1e-10)
})

test('normalizes common mathematical operators', () => {
  assert.equal(normalizeNumericExpression('y = 3x − 2'), '3*x - 2')
})

test('rejects unsupported tokens and unknown variables', () => {
  assert.throws(() => compileNumericExpression('x + window.alert(1)'), /Unsupported expression syntax|Unknown variable/)
  assert.throws(() => compileNumericExpression('x + secret'), /Unknown variable/)
})

test('preserves scientific notation while supporting implicit multiplication', () => {
  const fn = compileNumericExpression('1e-3*x + 2x')
  assert.ok(Math.abs(fn({ x: 2 }) - 4.002) < 1e-10)
})
