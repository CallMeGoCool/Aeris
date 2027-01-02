import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeChartPayload, repairChartJson } from './chartNormalization.js'

test('normalizes the reported labels + primitive data bar chart', () => {
  const result = normalizeChartPayload({
    type: 'bar',
    labels: ['1996', '2005', '2010'],
    data: [37.9, 41.8, 47.6],
  })
  assert.deepEqual(result.data, [
    { label: '1996', value: 37.9 },
    { label: '2005', value: 41.8 },
    { label: '2010', value: 47.6 },
  ])
  assert.equal(result.xKey, 'label')
  assert.equal(result.yKey, 'value')
})

test('normalizes categories + values aliases', () => {
  const result = normalizeChartPayload({ chartType: 'column', categories: ['A', 'B'], values: [2, 5] })
  assert.deepEqual(result.data, [{ label: 'A', value: 2 }, { label: 'B', value: 5 }])
  assert.equal(result.type, 'column')
})

test('normalizes Chart.js-style nested datasets', () => {
  const result = normalizeChartPayload({
    type: 'line',
    data: { labels: ['Jan', 'Feb'], datasets: [{ label: 'Sales', data: [4, 8] }, { label: 'Costs', data: [2, 3] }] },
  })
  assert.deepEqual(result.data, [{ label: 'Jan', Sales: 4, Costs: 2 }, { label: 'Feb', Sales: 8, Costs: 3 }])
  assert.deepEqual(result.series.map((item) => item.key), ['Sales', 'Costs'])
})

test('normalizes root datasets with uneven lengths without dropping categories', () => {
  const result = normalizeChartPayload({
    type: 'bar', labels: ['A', 'B', 'C'],
    datasets: [{ label: 'One', data: [1, 2] }, { label: 'Two', data: [3, 4, 5] }],
  })
  assert.equal(result.data.length, 3)
  assert.equal(result.data[2].One, null)
  assert.equal(result.data[2].Two, 5)
})

test('infers keys from row-oriented data', () => {
  const result = normalizeChartPayload({ type: 'line', data: [{ year: '2020', population: 100 }, { year: '2021', population: 110 }] })
  assert.equal(result.xKey, 'year')
  assert.equal(result.yKey, 'population')
  assert.equal(result.series[0].key, 'population')
})

test('normalizes x/y coordinate arrays', () => {
  const result = normalizeChartPayload({ type: 'scatter', x: [1, 2], y: [3, 5] })
  assert.deepEqual(result.data, [{ x: 1, y: 3 }, { x: 2, y: 5 }])
  assert.equal(result.xKey, 'x')
  assert.equal(result.yKey, 'y')
})

test('normalizes a category-to-value object', () => {
  const result = normalizeChartPayload({ type: 'pie', data: { Cats: 4, Dogs: 3 } })
  assert.deepEqual(result.data, [{ label: 'Cats', value: 4 }, { label: 'Dogs', value: 3 }])
  assert.equal(result.nameKey, 'label')
  assert.equal(result.valueKey, 'value')
})

test('leaves non-chart objects untouched', () => {
  const source = { title: 'not a chart', nested: { ok: true } }
  assert.deepEqual(normalizeChartPayload(source), source)
})


test('normalizes area data expressed as named series with values arrays', () => {
  const result = normalizeChartPayload({
    type: 'area',
    xAxisLabel: 'Year (Jan)',
    yAxisLabel: 'Percentage Share',
    data: [
      { name: 'Solar PV', values: [5, 8, 12] },
      { name: 'Wind Energy', values: [4, 7, 12] },
      { name: 'Hydro Power', values: [90, 95, 100] },
    ],
  })
  assert.deepEqual(result.series.map((item) => item.name), ['Solar PV', 'Wind Energy', 'Hydro Power'])
  assert.deepEqual(result.data[1], { label: '2', Solar_PV: 8, Wind_Energy: 7, Hydro_Power: 95 })
})

test('normalizes scatter dataPoints into x/y rows', () => {
  const result = normalizeChartPayload({
    type: 'scatter',
    dataPoints: [{ x: 4, y: 92 }, { x: 8, y: 85 }],
    xAxisLabel: 'Hours Studied',
    yAxisLabel: 'Examination Score (%)',
  })
  assert.deepEqual(result.data, [{ x: 4, y: 92 }, { x: 8, y: 85 }])
  assert.equal(result.xKey, 'x')
  assert.equal(result.yKey, 'y')
})

test('flattens nested value/color cells into grouped or stacked series', () => {
  const result = normalizeChartPayload({
    type: 'bar',
    title: 'Electricity generation mix (stacked)',
    data: [
      { year: '2017', coal: { value: 598, color: '#3b4ca8' }, hydro: { value: 74, color: '#f1c40f' }, solar: { value: 3.6, color: '#e74c3c' } },
      { year: '2018', coal: { value: 645, color: '#3b4ca8' }, hydro: { value: 82, color: '#f1c40f' }, solar: { value: 7.9, color: '#e74c3c' } },
    ],
  })
  assert.deepEqual(result.data[0], { year: '2017', coal: 598, hydro: 74, solar: 3.6 })
  assert.deepEqual(result.series.map((item) => item.key), ['coal', 'hydro', 'solar'])
  assert.equal(result.series[0].color, '#3b4ca8')
  assert.equal(result.stacked, true)
})

test('repairs missing outer braces on one-line year rows without altering complete rows', () => {
  const source = [
    '{',
    '  "data": [',
    '    {"year":"2017","coal":{"value":598},"nuclear":{"value":8}},',
    '    {"year":"2018","coal":{"value":645},"nuclear":{"value":8},',
    '    {"year":"2019","coal":{"value":654},"nuclear":{"value":9}',
    '  ]',
    '}',
  ].join('\\n')
  const repaired = repairChartJson(source)
  const parsed = JSON.parse(repaired)
  assert.equal(parsed.data.length, 3)
  assert.equal(parsed.data[1].nuclear.value, 8)
  assert.equal(parsed.data[2].nuclear.value, 9)
})
