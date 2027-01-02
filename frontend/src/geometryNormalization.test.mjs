import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeGeometrySpec } from './geometryNormalization.js'

test('normalizes triangle coordinate aliases, vertex labels, dimensions and a right-angle marker', () => {
  const result = normalizeGeometrySpec({
    title: 'Right triangle',
    shapes: [{ type: 'polygon', x1: 0, y1: 280, x2: 0, y2: 160, x3: 320, y3: 160 }],
    textLabels: [
      { x: 50, y: 280, text: 'A' },
      { x: -30, y: 160, text: 'B' },
      { x: 340, y: 170, text: 'C (top)' },
    ],
    dimensionLabels: [
      { position: 'side_AB', label: 'AB = 3 cm' },
      { position: 'side_BC', label: 'BC = 4 cm' },
      { position: 'hypotenuse_AC', label: 'AC = 5 cm' },
    ],
    annotations: [{ type: 'right_angle_marker', x1: -20, y1: 280, x2: -20, y2: 160 }],
  })
  assert.ok(result)
  assert.deepEqual(result.shapes[0], { type: 'polygon', points: [{ x: 0, y: 280 }, { x: 0, y: 160 }, { x: 320, y: 160 }] })
  assert.deepEqual(result.labels.map((item) => item.text), ['A', 'C (top)', 'B'])
  assert.equal(result.dimensions.length, 3)
  assert.equal(result.rightAngles.length, 1)
  assert.deepEqual({ x: result.rightAngles[0].x, y: result.rightAngles[0].y }, { x: 0, y: 160 })
})

test('does not clamp invalid coordinates or invent geometry labels', () => {
  const result = normalizeGeometrySpec({
    shapes: [{ type: 'polygon', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 100 }] }],
    textLabels: [{ x: -10, y: 20, text: 'A' }, { x: 500, y: 500, text: 'Far away' }],
    dimensionLabels: [{ position: 'side_AB', label: 'AB = 5' }],
  })
  assert.ok(result)
  assert.deepEqual(result.labels, [])
  assert.deepEqual(result.dimensions, [])
})

test('rejects malformed or out-of-bounds polygon geometry', () => {
  assert.equal(normalizeGeometrySpec({ shapes: [{ type: 'polygon', x1: 0, y1: 0, x2: 50, y2: 0 }] }), null)
  assert.equal(normalizeGeometrySpec({ shapes: [{ type: 'polygon', points: [{ x: -1, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }] }] }), null)
})
