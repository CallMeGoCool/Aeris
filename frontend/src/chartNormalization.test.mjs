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
  assert.equal(result.type, 'bar')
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
  ].join('\n')
  const repaired = repairChartJson(source)
  const parsed = JSON.parse(repaired)
  assert.equal(parsed.data.length, 3)
  assert.equal(parsed.data[1].nuclear.value, 8)
  assert.equal(parsed.data[2].nuclear.value, 9)
})


test('repairs comments outside strings while preserving URLs and comment-like text', () => {
  const source = [
    '{',
    '  "type": "line", // chart type',
    '  "source": "https://example.test/a//b",',
    '  "title": "literal // text",',
    '  "data": [{"year":"2024","value":12,}],',
    '}',
  ].join('\n')
  const parsed = JSON.parse(repairChartJson(source))
  assert.equal(parsed.source, 'https://example.test/a//b')
  assert.equal(parsed.title, 'literal // text')
  assert.equal(parsed.data[0].value, 12)
})

test('repairs missing closing delimiters at end of a generated chart payload', () => {
  const source = '{"type":"line","data":[{"label":"A","value":1},{"label":"B","value":2}]'
  assert.deepEqual(JSON.parse(repairChartJson(source)).data, [{ label: 'A', value: 1 }, { label: 'B', value: 2 }])
})

test('normalizes a horizontal bar chart from domain-named dataPoints', () => {
  const result = normalizeChartPayload({
    type: 'bar',
    xAxisLabel: 'Population (in Millions)',
    yAxisLabels: ['State Name'],
    valueUnit: 'Million',
    dataPoints: [{ state: 'Uttar Pradesh', population: 241.5 }, { state: 'Maharashtra', population: 125.7 }],
  })
  assert.equal(result.layout, 'horizontal')
  assert.equal(result.xKey, 'state')
  assert.equal(result.yKey, 'population')
  assert.equal(result.unit, 'Million')
  assert.deepEqual(result.data, [
    { state: 'Uttar Pradesh', population: 241.5 },
    { state: 'Maharashtra', population: 125.7 },
  ])
})

test('infers semantic GDP, life expectancy and population fields for bubble charts', () => {
  const result = normalizeChartPayload({
    type: 'bubble',
    xAxisLabel: 'GDP per Capita (USD)',
    yAxisLabel: 'Life Expectancy (Years)',
    bubbleSizeScale: 'Bubble size represents population in billions',
    dataPoints: [
      { country: 'A', gdpPerCapita: 12000, lifeExpectancy: 72, populationBillions: 1.4 },
      { country: 'B', gdpPerCapita: 45000, lifeExpectancy: 81, populationBillions: 0.3 },
    ],
  })
  assert.equal(result.xKey, 'gdpPerCapita')
  assert.equal(result.yKey, 'lifeExpectancy')
  assert.equal(result.sizeKey, 'populationBillions')
  assert.equal(result.nameKey, 'country')
})

test('normalizes combined charts with left/right axis metadata and semantic series roles', () => {
  const result = normalizeChartPayload({
    type: 'combined',
    dataPoints: [
      { year: '2022', revenue: 120, profitMargin: 12 },
      { year: '2023', revenue: 160, profitMargin: 18 },
    ],
    yAxisLeft: { label: 'Revenue ($M)', unit: 'M', series: ['revenue'] },
    yAxisRight: { label: 'Profit margin (%)', unit: '%', series: ['profitMargin'] },
  })
  assert.equal(result.type, 'composed')
  assert.equal(result.xKey, 'year')
  assert.deepEqual(result.series.map((item) => ({ key: item.key, type: item.type, axis: item.axis })), [
    { key: 'revenue', type: 'bar', axis: 'left' },
    { key: 'profitMargin', type: 'line', axis: 'right' },
  ])
})

test('normalizes radar rows as dimensions with multiple compared entities', () => {
  const result = normalizeChartPayload({
    type: 'radar',
    data: [
      { attribute: 'Battery', Nexus: 95, Veloce: 82, Apex: 75 },
      { attribute: 'Camera', Nexus: 60, Veloce: 90, Apex: 85 },
      { attribute: 'Display', Nexus: 75, Veloce: 88, Apex: 92 },
    ],
  })
  assert.equal(result.xKey, 'attribute')
  assert.deepEqual(result.series.map((item) => item.key), ['Nexus', 'Veloce', 'Apex'])
  assert.equal(result.data[1].Veloce, 90)
})

test('normalizes a single radar object into dimension/value rows', () => {
  const result = normalizeChartPayload({ type: 'radar', data: [{ Battery: 95, Camera: 60, Display: 75 }] })
  assert.deepEqual(result.data, [
    { label: 'Battery', value: 95 },
    { label: 'Camera', value: 60 },
    { label: 'Display', value: 75 },
  ])
  assert.equal(result.xKey, 'label')
})

test('converts sampled multi-signal function data into a line chart', () => {
  const result = normalizeChartPayload({
    type: 'function',
    expression: 'plot(y) where y is piecewise',
    dataPoints: [
      { signalName: 'Signal A', points: [{ x: 0, y: 0 }, { x: 1, y: [0.8] }, { x: 2, y: 0 }] },
      { signalName: 'Signal B', points: [{ x: 0, y: -0.25 }, { x: 1, y: 0.4 }, { x: 2, y: -0.25 }] },
    ],
  })
  assert.equal(result.type, 'line')
  assert.equal(result.xKey, 'x')
  assert.deepEqual(result.series.map((item) => item.name), ['Signal A', 'Signal B'])
  assert.deepEqual(result.data[1], { x: 1, Signal_A: 0.8, Signal_B: 0.4 })
})

test('keeps time/category semantics data-driven rather than forcing time onto either axis', () => {
  const timeOnX = normalizeChartPayload({
    type: 'line',
    data: [{ timestamp: '2024-01', latency: 12 }, { timestamp: '2024-02', latency: 18 }],
  })
  const timeOnY = normalizeChartPayload({
    type: 'bar',
    data: [{ service: 'API', responseTime: 120 }, { service: 'Database', responseTime: 80 }],
  })
  assert.equal(timeOnX.xKey, 'timestamp')
  assert.equal(timeOnX.yKey, 'latency')
  assert.equal(timeOnY.xKey, 'service')
  assert.equal(timeOnY.yKey, 'responseTime')
})

test('recognizes logarithmic axis metadata without changing the data orientation', () => {
  const result = normalizeChartPayload({
    type: 'line',
    xAxisType: 'number',
    yAxisType: 'logarithmic',
    data: [{ wavelength: 1, intensity: 10 }, { wavelength: 2, intensity: 100 }],
  })
  assert.equal(result.xKey, 'wavelength')
  assert.equal(result.yKey, 'intensity')
  assert.equal(result.xAxisType, 'number')
  assert.equal(result.yScale, 'log')
})

test('recognizes additional harmless chart aliases', () => {
  assert.equal(normalizeChartPayload({ type: 'combined', data: [{ year: '2024', revenue: 10 }] }).type, 'composed')
  assert.equal(normalizeChartPayload({ type: 'horizontal-bar', data: [{ state: 'A', value: 2 }] }).layout, 'horizontal')
})


test('maps numeric x/y line coordinates onto their actual axes', () => {
  const result = normalizeChartPayload({
    type: 'line',
    dataPoints: [{ x: 0, y: 0 }, { x: 1, y: 0.8 }, { x: 2, y: 0 }],
  })
  assert.equal(result.xKey, 'x')
  assert.equal(result.yKey, 'y')
  assert.equal(result.xAxisType, 'number')
  assert.equal(result.series[0].key, 'y')
})


test('infers pie/donut label and value fields from arbitrary category rows', () => {
  const result = normalizeChartPayload({
    type: 'pie',
    dataPoints: [{ country: 'India', population: '1400' }, { country: 'China', population: '1410' }],
  })
  assert.equal(result.nameKey, 'country')
  assert.equal(result.valueKey, 'population')
  assert.equal(result.data[0].population, 1400)
})


test('uses axis labels to map numeric independent and dependent variables', () => {
  const result = normalizeChartPayload({
    type: 'line',
    xAxisLabel: 'Wavelength (nm)',
    yAxisLabel: 'Intensity',
    data: [{ wavelength: 400, intensity: 12 }, { wavelength: 500, intensity: 18 }],
  })
  assert.equal(result.xKey, 'wavelength')
  assert.equal(result.yKey, 'intensity')
  assert.equal(result.xAxisType, 'number')
})

test('accepts object axis metadata and series dataKey aliases', () => {
  const result = normalizeChartPayload({
    type: 'composed',
    xAxis: { label: 'Quarter', type: 'category' },
    yAxisLeft: { title: 'Revenue', unit: '$M', series: ['revenue'] },
    yAxisRight: 'Margin (%)',
    data: [{ quarter: 'Q1', revenue: 20, margin: 12 }, { quarter: 'Q2', revenue: 25, margin: 15 }],
    series: [{ name: 'Revenue', dataKey: 'revenue', type: 'bar' }, { name: 'Margin', dataKey: 'margin', type: 'line', yAxisId: 'right' }],
  })
  assert.equal(result.xAxisLabel, 'Quarter')
  assert.equal(result.yAxisRight.label, 'Margin (%)')
  assert.deepEqual(result.series.map((item) => ({ key: item.key, axis: item.axis })), [
    { key: 'revenue', axis: 'left' },
    { key: 'margin', axis: 'right' },
  ])
})

test('preserves independent composed-axis scale and domain metadata', () => {
  const result = normalizeChartPayload({
    type: 'composed',
    data: [{ year: '2024', revenue: 120, users: 24000 }, { year: '2025', revenue: 180, users: 41000 }],
    yAxisLeft: { label: 'Revenue', series: ['revenue'], scale: 'linear', min: 0, max: 200 },
    yAxisRight: { label: 'Users', series: ['users'], scale: 'log', min: 1000 },
  })
  assert.equal(result.series.find((item) => item.key === 'revenue').axis, 'left')
  assert.equal(result.series.find((item) => item.key === 'users').axis, 'right')
  assert.equal(result.yAxisLeft.max, 200)
  assert.equal(result.yAxisRight.scale, 'log')
})


test('normalizes uppercase and mixed-case chart field names without lowercasing user data keys', () => {
  const result = normalizeChartPayload({
    TYPE: 'BAR', TITLE: 'Annual Sales', XAXISLABEL: 'Year', YAXISLABEL: 'Sales',
    DATA: [{ YEAR: '2024', SALES: 120 }, { YEAR: '2025', SALES: 150 }],
  })
  assert.equal(result.type, 'bar')
  assert.equal(result.xAxisLabel, 'Year')
  assert.equal(result.data[0].YEAR, '2024')
  assert.equal(result.data[1].SALES, 150)
})

test('flattens nested company rows into grouped bar series and transfers legend colours', () => {
  const result = normalizeChartPayload({
    type: 'bar',
    data: [
      { year: 2022, companies: [{ name: 'Company A', value: 120 }, { name: 'Company B', value: 100 }, { name: 'Company C', value: 90 }] },
      { year: 2023, companies: [{ name: 'Company A', value: 150 }, { name: 'Company B', value: 140 }, { name: 'Company C', value: 110 }] },
    ],
    legend: [
      { title: 'Company A', color: '#FF6B6B' },
      { title: 'Company B', color: '#4ECDC4' },
      { title: 'Company C', color: '#FFE66D' },
    ],
  })
  assert.deepEqual(result.series.map((item) => item.key), ['Company A', 'Company B', 'Company C'])
  assert.equal(result.data[1]['Company B'], 140)
  assert.equal(result.series[0].color, '#FF6B6B')
})

test('repairs the specific malformed legend colour property', () => {
  const parsed = JSON.parse(repairChartJson('{"legend":[{"text":"Revenue", color}: "#FF5733"}]}'))
  assert.equal(parsed.legend[0].color, '#FF5733')
})

test('adapts dataSeries x/y points and maps axisIndex to independent axes', () => {
  const result = normalizeChartPayload({
    type: 'line',
    chartType: 'combined',
    dataSeries: [
      { type: 'bar', label: 'Revenue (₹ Lakhs)', axisIndex: 0, dataPoints: [{ x: 'Jan', y: 12 }, { x: 'Feb', y: 15 }] },
      { type: 'line', label: 'Customer Count', axisIndex: 1, dataPoints: [{ x: 'Jan', y: 1200 }, { x: 'Feb', y: 1500 }] },
    ],
    axes: [
      { type: 'categorical', label: 'Month' },
      { type: 'linear', orientation: 'vertical_left', min: 0, max: 45, unit: '₹ Lakhs' },
      { type: 'linear', orientation: 'vertical_right', min: 1200, max: 6800, unit: 'Customers' },
    ],
  })
  assert.equal(result.type, 'composed')
  assert.deepEqual(result.data, [{ label: 'Jan', Revenue_Lakhs: 12, Customer_Count: 1200 }, { label: 'Feb', Revenue_Lakhs: 15, Customer_Count: 1500 }])
  assert.deepEqual(result.series.map((item) => item.axis), ['left', 'right'])
  assert.equal(result.yAxisRight.max, 6800)
})


test('repairs a missing comma before a following geometry-style object property', () => {
  const source = '{\n  "shapes": [],\n  "dimensionLabels": []\n  "annotations": []\n}'
  const parsed = JSON.parse(repairChartJson(source))
  assert.deepEqual(parsed.annotations, [])
})


test('normalizes object-form labels for donut and bar charts', () => {
  const donut = normalizeChartPayload({
    type: 'donut',
    labels: [{ name: 'Organic', percentage: 45 }, { name: 'Direct', percentage: 25 }, { name: 'Social', percentage: 20 }, { name: 'Referral', percentage: 10 }],
  })
  assert.deepEqual(donut.data, [
    { label: 'Organic', value: 45 }, { label: 'Direct', value: 25 },
    { label: 'Social', value: 20 }, { label: 'Referral', value: 10 },
  ])
  assert.equal(donut.nameKey, 'label')
  assert.equal(donut.valueKey, 'value')

  const bar = normalizeChartPayload({
    type: 'bar',
    labels: [{ name: 'Q1', value: 120 }, { name: 'Q2', value: 150 }, { name: 'Q3', value: 180 }, { name: 'Q4', value: 210 }],
  })
  assert.equal(bar.xKey, 'label')
  assert.equal(bar.yKey, 'value')
  assert.equal(bar.data[3].value, 210)
})

test('normalizes bubble charts wrapped in a single named dataset', () => {
  const result = normalizeChartPayload({
    type: 'scatter',
    xAxis: { label: 'GDP per capita ($)' },
    yAxis: { label: 'Life expectancy (years)' },
    datasets: [{
      name: 'Country Data',
      data: [
        { country: 'India', gdpPerCapita: 2.5, lifeExpectancy: 68, population: 1428 },
        { country: 'China', gdpPerCapita: 12.5, lifeExpectancy: 78, population: 1410 },
        { country: 'Japan', gdpPerCapita: 34, lifeExpectancy: 84, population: 124 },
      ],
    }],
  })
  // The source explicitly describes a bubble size field, so the chart type is bubble.
  result.type = 'bubble'
  const normalized = normalizeChartPayload(result)
  assert.equal(normalized.xKey, 'gdpPerCapita')
  assert.equal(normalized.yKey, 'lifeExpectancy')
  assert.equal(normalized.sizeKey, 'population')
  assert.equal(normalized.nameKey, 'country')
  assert.equal(normalized.data.length, 3)
})

test('normalizes one-point-per-country bubble series with radius values', () => {
  const result = normalizeChartPayload({
    type: 'bubble',
    series: [
      { name: 'India', dataPoints: [{ x: 2.5, y: 68, radius: 1428 }] },
      { name: 'China', dataPoints: [{ x: 12.5, y: 78, radius: 1410 }] },
      { name: 'Japan', dataPoints: [{ x: 34, y: 84, radius: 124 }] },
    ],
  })
  assert.deepEqual(result.data, [
    { label: 'India', x: 2.5, y: 68, radius: 1428 },
    { label: 'China', x: 12.5, y: 78, radius: 1410 },
    { label: 'Japan', x: 34, y: 84, radius: 124 },
  ])
  assert.equal(result.sizeKey, 'radius')
  assert.equal(result.nameKey, 'label')
})
