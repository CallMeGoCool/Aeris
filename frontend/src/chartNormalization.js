const CHART_TYPES = new Set([
  'bar', 'column', 'column_chart', 'histogram', 'horizontal_bar', 'horizontal_bars', 'horizontalbar',
  'line', 'spline', 'step', 'step_line', 'area', 'stacked_area', 'stackedarea', 'pie', 'donut', 'doughnut',
  'scatter', 'scatterplot', 'bubble', 'bubble_chart', 'radar', 'composed', 'combo', 'combination', 'combined', 'mixed',
  'venn', 'function', 'timeline', 'calculator', 'converter', 'grouped_bar', 'groupedbar',
  'stacked_bar', 'stackedbar', 'stacked_column',
])

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isNumeric = (value) => typeof value === 'number' && Number.isFinite(value)
const isNumericLike = (value) => isNumeric(value) || typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))
const toChartValue = (value) => {
  if (value === null || value === undefined || value === '') return null
  if (Array.isArray(value) && value.length === 1) return toChartValue(value[0])
  if (isNumeric(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
  return value
}
const cleanKey = (value, fallback) => {
  const key = String(value ?? fallback).trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^\d/, '_$&').replace(/^_+|_+$/g, '').slice(0, 60)
  return key || fallback
}
const uniqueKey = (candidate, used, fallback) => {
  const base = cleanKey(candidate, fallback)
  let key = base
  let suffix = 2
  while (used.has(key)) key = base + '_' + suffix++
  used.add(key)
  return key
}
const labelAt = (labels, index) => labels?.[index] ?? String(index + 1)
const semanticKey = (key) => String(key).toLowerCase().replace(/[^a-z0-9]/g, '')
const CATEGORY_KEYS = ['label', 'name', 'category', 'date', 'time', 'timestamp', 'year', 'month', 'quarter', 'period', 'week', 'day', 'hour', 'state', 'country', 'region', 'city', 'attribute', 'dimension', 'metric', 'factor', 'skill', 'product', 'productname', 'brand', 'model', 'team', 'company', 'department', 'symbol', 'ticker', 'platform', 'device', 'group', 'id', 'zip', 'postalcode']
const X_SEMANTICS = ['gdppercapita', 'income', 'revenue', 'sales', 'distance', 'temperature', 'time', 'date', 'year', 'month', 'hours', 'age', 'x']
const Y_SEMANTICS = ['lifeexpectancy', 'growthrate', 'profitmargin', 'percentage', 'rate', 'score', 'height', 'speed', 'y']
const SIZE_SEMANTICS = ['population', 'populationbillions', 'size', 'volume', 'magnitude', 'weight', 'radius', 'bubbleSize', 'z']

function keyFromAxisLabel(label, keys) {
  if (typeof label !== 'string' || !label.trim()) return undefined
  const normalized = semanticKey(label)
  return keys.find((key) => semanticKey(key) === normalized)
    ?? keys.find((key) => normalized.includes(semanticKey(key)) && semanticKey(key).length >= 3)
}
function inferCategoryKey(rows, preferred) {
  const keys = Object.keys(rows[0] ?? {})
  if (preferred && keys.includes(preferred)) return preferred
  return keys.find((key) => CATEGORY_KEYS.some((candidate) => semanticKey(candidate) === semanticKey(key)))
    ?? keys.find((key) => rows.some((row) => typeof row[key] === 'string' && !isNumericLike(row[key])))
}
function inferNumericKeys(rows, categoryKey) {
  return Object.keys(rows[0] ?? {}).filter((key) => key !== categoryKey
    && rows.some((row) => isNumericLike(toChartValue(row[key]))))
}
function transposeDatasets(datasets, labels, xKey) {
  const used = new Set([xKey])
  const normalizedSeries = datasets.slice(0, 6).map((dataset, index) => {
    const source = isRecord(dataset) ? dataset : { data: [] }
    const key = uniqueKey(source.key ?? source.id ?? source.label ?? source.name, used, 'series_' + (index + 1))
    const values = Array.isArray(source.data) ? source.data : Array.isArray(source.values) ? source.values : []
    const axis = source.axis ?? source.yAxisId ?? source.yAxis
    return {
      key,
      name: String(source.name ?? source.label ?? source.key ?? 'Series ' + (index + 1)).slice(0, 80),
      ...(typeof source.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(source.color) ? { color: source.color } : {}),
      ...(source.type === 'bar' || source.type === 'line' || source.type === 'area' ? { type: source.type } : {}),
      ...(axis === 'right' || axis === 'y2' || axis === 2 ? { axis: 'right' } : {}),
      values,
    }
  })
  const length = Math.max(labels?.length ?? 0, ...normalizedSeries.map((item) => item.values.length))
  const rows = Array.from({ length }, (_, index) => {
    const row = { [xKey]: labelAt(labels, index) }
    for (const item of normalizedSeries) row[item.key] = toChartValue(item.values[index])
    return row
  })
  return {
    rows,
    series: normalizedSeries.map(({ key, name, color, type, axis }) => ({ key, name, ...(color ? { color } : {}), ...(type ? { type } : {}), ...(axis ? { axis } : {}) })),
  }
}


function canonicalizeFields(record, aliases) {
  if (!isRecord(record)) return record
  const result = { ...record }
  const keys = Object.keys(record)
  for (const [alias, canonical] of Object.entries(aliases)) {
    const found = keys.find((key) => key.toLowerCase().replace(/[^a-z0-9]/g, '') === alias)
    if (found && result[canonical] === undefined) result[canonical] = record[found]
  }
  return result
}
function canonicalizeChartSpec(source) {
  const spec = canonicalizeFields(source, {
    type: 'type', kind: 'kind', charttype: 'chartType', title: 'title', data: 'data', labels: 'labels', values: 'values', datasets: 'datasets', series: 'series', axes: 'axes', legend: 'legend', datapoints: 'dataPoints', dataseries: 'dataSeries', expressions: 'expressions', rangexmin: 'rangeXMin', rangexmax: 'rangeXMax',
    xaxislabel: 'xAxisLabel', yaxislabel: 'yAxisLabel', xaxis: 'xAxis', yaxis: 'yAxis',
    xkey: 'xKey', ykey: 'yKey', sizekey: 'sizeKey', namekey: 'nameKey',
    valuekey: 'valueKey', yaxisleft: 'yAxisLeft', yaxisright: 'yAxisRight',
    xaxisleft: 'xAxisLeft', xaxisright: 'xAxisRight', yaxislabels: 'yAxisLabels',
    xaxislabels: 'xAxisLabels', xvalues: 'xValues', yvalues: 'yValues',
  })
  if (isRecord(spec.data)) spec.data = canonicalizeFields(spec.data, { labels: 'labels', datasets: 'datasets' })
  for (const axisName of ['xAxis', 'yAxis', 'yAxisLeft', 'yAxisRight']) {
    if (isRecord(spec[axisName])) spec[axisName] = canonicalizeFields(spec[axisName], {
      label: 'label', title: 'title', name: 'name', type: 'type', scale: 'scale',
      min: 'min', max: 'max', unit: 'unit', key: 'key', dataKey: 'dataKey', series: 'series',
    })
  }
  if (Array.isArray(spec.series)) spec.series = spec.series.map((item) => canonicalizeFields(item, {
    datakey: 'key', axisindex: 'axisIndex', yaxisid: 'yAxisId', label: 'label', type: 'type', name: 'name', color: 'color',
  }))
  if (Array.isArray(spec.axes)) spec.axes = spec.axes.map((item) => canonicalizeFields(item, {
    type: 'type', orientation: 'orientation', position: 'position', label: 'label', title: 'title', unit: 'unit', min: 'min', max: 'max',
  }))
  if (Array.isArray(spec.legend)) spec.legend = spec.legend.map((item) => canonicalizeFields(item, {
    name: 'name', label: 'label', title: 'title', text: 'text', color: 'color',
  }))
  if (Array.isArray(spec.dataSeries)) spec.dataSeries = spec.dataSeries.map((item) => canonicalizeFields(item, {
    datapoints: 'dataPoints', signalname: 'signalName', label: 'label', name: 'name', color: 'color',
    axisindex: 'axisIndex', yaxisid: 'yAxisId',
  }))
  return spec
}
function normalizeBubbleSeries(spec) {
  if (spec.type !== 'bubble' || !Array.isArray(spec.series) || spec.series.length < 1 || spec.series.length > 6) return false
  if (!spec.series.every((item) => isRecord(item) && Array.isArray(item.dataPoints) && item.dataPoints.length === 1)) return false
  const rows = []
  const series = []
  for (let index = 0; index < spec.series.length; index += 1) {
    const item = spec.series[index]
    const point = item.dataPoints[0]
    if (!isRecord(point) || !isNumericLike(point.x) || !isNumericLike(point.y)) return false
    const radius = point.radius ?? point.size ?? point.z
    if (!isNumericLike(radius)) return false
    const label = String(item.name ?? item.label ?? 'Point ' + (index + 1)).slice(0, 80)
    rows.push({ label, x: toChartValue(point.x), y: toChartValue(point.y), radius: toChartValue(radius) })
    series.push({ key: cleanKey(label, 'point_' + (index + 1)), name: label })
  }
  spec.data = rows
  spec.xKey = 'x'
  spec.yKey = 'y'
  spec.sizeKey = 'radius'
  spec.nameKey = 'label'
  spec.series = series
  delete spec.datasets
  return true
}

function normalizeLabelObjectRows(spec, labels) {
  if (!Array.isArray(labels) || !labels.length || !labels.every(isRecord)) return false
  if (!['bar', 'pie', 'donut'].includes(spec.type)) return false
  const rows = []
  for (const item of labels) {
    const label = item.name ?? item.label ?? item.category
    const value = spec.type === 'pie' || spec.type === 'donut'
      ? item.percentage ?? item.value ?? item.count
      : item.value ?? item.count ?? item.amount ?? item.percentage
    if ((typeof label !== 'string' && typeof label !== 'number') || !isNumericLike(value)) return false
    rows.push({ label: String(label).slice(0, 100), value: toChartValue(value) })
  }
  spec.data = rows
  spec.xKey = 'label'
  spec.yKey = 'value'
  spec.nameKey = 'label'
  spec.valueKey = 'value'
  return true
}

function normalizeDataSeries(spec) {
  if (!Array.isArray(spec.dataSeries) || spec.dataSeries.length < 1 || spec.dataSeries.length > 6) return false
  const allPoints = spec.dataSeries.map((item) => item?.dataPoints)
  if (!allPoints.every((points) => Array.isArray(points) && points.length > 0 && points.length <= 1000
    && points.every((point) => isRecord(point) && point.x !== undefined && isNumericLike(point.y)))) return false
  const labels = []
  for (const points of allPoints) for (const point of points) {
    const key = String(point.x)
    if (!labels.includes(key)) labels.push(key)
  }
  const usedKeys = new Set(['label'])
  const series = spec.dataSeries.map((item, index) => {
    const key = uniqueKey(item.key ?? item.name ?? item.label, usedKeys, 'series_' + (index + 1))
    const axisIndex = item.axisIndex
    const axis = axisIndex === 1 || axisIndex === 2 || item.yAxisId === 'right' || item.yAxisId === 'y2' ? 'right'
      : axisIndex === 0 || axisIndex === -1 || item.yAxisId === 'left' || item.yAxisId === 'y1' ? 'left' : undefined
    const type = item.type === 'column' ? 'bar' : item.type
    return {
      key, name: String(item.name ?? item.label ?? item.signalName ?? key).slice(0, 80),
      ...(type === 'bar' || type === 'line' || type === 'area' ? { type } : {}),
      ...(axis ? { axis } : {}),
      ...(typeof item.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(item.color) ? { color: item.color } : {}),
      points: item.dataPoints,
    }
  })
  const rows = labels.map((label) => {
    const row = { label }
    for (let index = 0; index < series.length; index += 1) {
      const point = series[index].points.find((item) => String(item.x) === label)
      row[series[index].key] = point ? toChartValue(point.y) : null
    }
    return row
  })
  spec.data = rows
  spec.series = series.map(({ key, name, type, axis, color }) => ({ key, name, ...(type ? { type } : {}), ...(axis ? { axis } : {}), ...(color ? { color } : {}) }))
  spec.xKey = 'label'
  delete spec.dataSeries
  return true
}
function flattenNestedCategoryRows(spec) {
  if (!Array.isArray(spec.data) || !spec.data.length || !spec.data.every((row) => isRecord(row))) return false
  const xKey = spec.xKey ?? spec.x_key ?? Object.keys(spec.data[0]).find((key) => CATEGORY_KEYS.includes(semanticKey(key)))
  if (!xKey || !spec.data.every((row) => Array.isArray(row.companies) && row.companies.length > 0
    && row.companies.every((item) => isRecord(item) && typeof item.name === 'string' && isNumericLike(item.value)))) return false
  const names = [...new Set(spec.data.flatMap((row) => row.companies.map((item) => item.name)))].slice(0, 6)
  if (names.length < 2 || names.length > 6) return false
  const colors = new Map()
  const rows = spec.data.map((row) => {
    const next = { [xKey]: row[xKey] }
    for (const company of row.companies) {
      if (names.includes(company.name)) {
        next[company.name] = toChartValue(company.value)
        if (typeof company.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(company.color)) colors.set(company.name, company.color)
      }
    }
    return next
  })
  spec.data = rows
  spec.xKey = xKey
  spec.series = names.map((name) => ({ key: name, name, ...(colors.has(name) ? { color: colors.get(name) } : {}) }))
  delete spec.companies
  return true
}
function normalizeAxesArray(spec) {
  if (!Array.isArray(spec.axes)) return
  for (const axis of spec.axes) {
    if (!isRecord(axis)) continue
    const label = axis.label ?? axis.title ?? axis.name ?? axis.unit
    const orientation = String(axis.orientation ?? axis.position ?? '').toLowerCase()
    const axisType = String(axis.type ?? '').toLowerCase()
    if (/categorical|category|xaxis/.test(axisType) || /horizontal|bottom/.test(orientation)) {
      if (label && spec.xAxisLabel === undefined) spec.xAxisLabel = label
      continue
    }
    const target = /right|secondary|vertical_right/.test(orientation) ? 'yAxisRight' : /left|primary|vertical_left/.test(orientation) ? 'yAxisLeft' : null
    if (target) {
      spec[target] = {
        ...(isRecord(spec[target]) ? spec[target] : {}),
        ...(label ? { label } : {}),
        ...(axis.unit ? { unit: axis.unit } : {}),
        ...(isNumeric(axis.min) ? { min: axis.min } : {}),
        ...(isNumeric(axis.max) ? { max: axis.max } : {}),
      }
    }
  }
}
function applyLegendColors(spec) {
  if (!Array.isArray(spec.legend) || !Array.isArray(spec.series)) return
  const colors = new Map()
  for (const item of spec.legend) {
    if (!isRecord(item)) continue
    const name = item.name ?? item.label ?? item.title ?? item.text
    if (typeof name === 'string' && typeof item.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(item.color)) colors.set(semanticKey(name), item.color)
  }
  spec.series = spec.series.map((item) => {
    const color = colors.get(semanticKey(item.name ?? item.key))
    return color && !item.color ? { ...item, color } : item
  })
}

function stripJsonComments(source) {
  let output = ''
  let inString = false
  let escaped = false
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    const next = source[index + 1]
    if (inString) {
      output += character
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') inString = false
      continue
    }
    if (character === '"') {
      inString = true
      output += character
      continue
    }
    if (character === '/' && next === '/') {
      while (index < source.length && source[index] !== '\n') index += 1
      output += '\n'
      continue
    }
    if (character === '/' && next === '*') {
      index += 2
      while (index < source.length && !(source[index] === '*' && source[index + 1] === '/')) index += 1
      index += 1
      output += ' '
      continue
    }
    output += character
  }
  return output
}

/**
 * Conservative JSON repair for generated chart payloads. Comments are removed
 * only outside quoted strings; trailing commas and an unambiguous extra quote
 * after a numeric primitive are repaired. Missing closing delimiters are added
 * only when the input ends with a valid, properly nested open-delimiter stack.
 */
export function repairChartJson(source) {
  let text = stripJsonComments(String(source ?? ''))
  // Close a missing brace on a clearly delimited, one-line category/date row.
  const lines = text.split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (!/^\s*\{\s*["'](?:year|date|timestamp|time|month|label|name|state|category|attribute|dimension|region|country|service|product)["']\s*:/.test(line)) continue
    const next = lines.slice(index + 1).find((item) => item.trim())
    if (!next || !/^\s*(?:\{|\])/.test(next)) continue
    let depth = 0
    let inString = false
    let escaped = false
    for (const character of line) {
      if (inString) {
        if (escaped) escaped = false
        else if (character === '\\') escaped = true
        else if (character === '"') inString = false
      } else if (character === '"') inString = true
      else if (character === '{') depth += 1
      else if (character === '}') depth -= 1
    }
    if (depth > 0) {
      const comma = /,\s*$/.test(line)
      lines[index] = (comma ? line.replace(/,\s*$/, '') : line) + '}'.repeat(Math.min(depth, 3)) + (comma ? ',' : '')
    }
  }
  text = lines.join('\n')
    // Repair only the recurring `color}:` typo and a missing comma before a new object property.
    .replace(/,\s*color\s*}\s*:/gi, ', \"color\":')
    .replace(/([}\]])(\s*\n[ \t]*\"[^\"]+\"[ \t]*:)/g, '$1,$2')
    .replace(/(:\s*-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)"(?=\s*[,}\]])/g, '$1')
    .replace(/,\s*([}\]])/g, '$1')

  const stack = []
  let inString = false
  let escaped = false
  let mismatch = false
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (inString) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') inString = false
      continue
    }
    if (character === '"') inString = true
    else if (character === '{' || character === '[') stack.push(character)
    else if (character === '}' || character === ']') {
      const expected = character === '}' ? '{' : '['
      if (stack.pop() !== expected) { mismatch = true; break }
    }
  }
  if (!inString && !mismatch && stack.length && stack.length <= 12) {
    text += stack.reverse().map((item) => item === '{' ? '}' : ']').join('')
  }
  return text
}

function normalizeSampledSeries(points) {
  if (!Array.isArray(points) || points.length < 1 || points.length > 6) return null
  const series = []
  const xValues = []
  for (let index = 0; index < points.length; index += 1) {
    const item = points[index]
    if (!isRecord(item) || !Array.isArray(item.points)) return null
    const key = cleanKey(item.key ?? item.signalName ?? item.name ?? item.label, 'series_' + (index + 1))
    const values = new Map()
    for (const point of item.points.slice(0, 500)) {
      if (!isRecord(point) || !isNumericLike(point.x)) continue
      const y = toChartValue(point.y)
      if (!isNumericLike(y)) continue
      const x = Number(point.x)
      if (!Number.isFinite(x)) continue
      values.set(x, Number(y))
      if (!xValues.includes(x)) xValues.push(x)
    }
    if (values.size) series.push({ key, name: String(item.name ?? item.signalName ?? item.label ?? key).slice(0, 80), values })
  }
  if (!series.length || !xValues.length) return null
  xValues.sort((a, b) => a - b)
  const rows = xValues.map((x) => {
    const row = { x }
    for (const item of series) row[item.key] = item.values.has(x) ? item.values.get(x) : null
    return row
  })
  return { rows, series: series.map(({ key, name }) => ({ key, name })), xKey: 'x' }
}

function inferBubbleAxes(spec, rows, categoryKey, numericKeys) {
  const keys = Object.keys(rows[0] ?? {})
  const findFromLabel = (label) => {
    if (typeof label !== 'string') return undefined
    const normalized = semanticKey(label)
    return keys.find((key) => semanticKey(key) === normalized)
      ?? keys.find((key) => normalized.includes(semanticKey(key)) || semanticKey(key).includes(normalized))
  }
  const bySemantic = (candidates) => numericKeys.find((key) => candidates.includes(semanticKey(key)))
  const xKey = spec.xKey ?? findFromLabel(spec.xAxisLabel) ?? bySemantic(X_SEMANTICS) ?? numericKeys[0]
  const yKey = spec.yKey ?? findFromLabel(spec.yAxisLabel) ?? bySemantic(Y_SEMANTICS) ?? numericKeys.find((key) => key !== xKey)
  const sizeDescription = String(spec.bubbleSizeScale ?? spec.sizeDescription ?? '').toLowerCase()
  const sizeKey = spec.sizeKey ?? bySemantic(SIZE_SEMANTICS)
    ?? numericKeys.find((key) => key !== xKey && key !== yKey && sizeDescription.includes(key.toLowerCase()))
    ?? numericKeys.find((key) => key !== xKey && key !== yKey)
  if (xKey) spec.xKey = xKey
  if (yKey) spec.yKey = yKey
  if (sizeKey) spec.sizeKey = sizeKey
  if (!spec.xAxisLabel && xKey) spec.xAxisLabel = xKey
  if (!spec.yAxisLabel && yKey) spec.yAxisLabel = yKey
  const pointLabelKey = CATEGORY_KEYS.find((key) => keys.includes(key) && ![xKey, yKey, sizeKey].includes(key))
    ?? (categoryKey && ![xKey, yKey, sizeKey].includes(categoryKey) ? categoryKey : undefined)
  if (pointLabelKey && !spec.nameKey) spec.nameKey = pointLabelKey
}

function normalizeAxisMetadata(spec) {
  const xAxis = isRecord(spec.xAxis) ? spec.xAxis : {}
  const yAxis = isRecord(spec.yAxis) ? spec.yAxis : {}
  if (typeof spec.xAxis === 'string' && spec.xAxisLabel === undefined) spec.xAxisLabel = spec.xAxis
  if (typeof spec.yAxis === 'string' && spec.yAxisLabel === undefined) spec.yAxisLabel = spec.yAxis
  if (spec.xAxisLabel === undefined) spec.xAxisLabel = spec.xLabel ?? spec.x_axis_label ?? xAxis.label ?? xAxis.title ?? xAxis.name
  if (spec.yAxisLabel === undefined) spec.yAxisLabel = spec.yLabel ?? spec.y_axis_label ?? yAxis.label ?? yAxis.title ?? yAxis.name
  if (spec.xAxisType === undefined) spec.xAxisType = xAxis.type
  if (spec.yAxisType === undefined) spec.yAxisType = yAxis.type
  if (spec.xScale === undefined) spec.xScale = xAxis.scale
  if (spec.yScale === undefined) spec.yScale = yAxis.scale
  if (spec.yAxisLeft === undefined && spec.yAxisLeftLabel !== undefined) spec.yAxisLeft = { label: spec.yAxisLeftLabel, unit: spec.yAxisLeftUnit }
  if (spec.yAxisRight === undefined && spec.yAxisRightLabel !== undefined) spec.yAxisRight = { label: spec.yAxisRightLabel, unit: spec.yAxisRightUnit }
  for (const key of ['yAxisLeft', 'yAxisRight']) {
    if (typeof spec[key] === 'string') spec[key] = { label: spec[key] }
    else if (isRecord(spec[key])) spec[key] = { ...spec[key], label: spec[key].label ?? spec[key].title ?? spec[key].axisLabel ?? spec[key].name }
  }
  if (spec.unit === undefined) spec.unit = spec.valueUnit ?? spec.value_unit
  if (spec.layout === undefined) {
    const orientation = String(spec.orientation ?? spec.direction ?? '').toLowerCase()
    const yLooksCategorical = typeof spec.yAxisLabel === 'string' && /state|country|category|name|region|city|product|team|service|department/i.test(spec.yAxisLabel)
    const xLooksNumeric = typeof spec.xAxisLabel === 'string' && /population|value|amount|revenue|sales|count|score|percentage|percent|rate|million|billion|\$|%/i.test(spec.xAxisLabel)
    if (/horizontal|landscape/.test(orientation) || spec.yAxisLabels !== undefined || spec.y_axis_labels !== undefined || yLooksCategorical && xLooksNumeric) spec.layout = 'horizontal'
  }
  if (spec.layout === undefined && /horizontal/.test(String(spec.type))) spec.layout = 'horizontal'
  if (spec.yAxisLabel === undefined) {
    const labels = spec.yAxisLabels ?? spec.y_axis_labels
    if (Array.isArray(labels)) spec.yAxisLabel = labels.join(' · ')
    else if (typeof labels === 'string') spec.yAxisLabel = labels
  }
  if (spec.xAxisType === undefined) spec.xAxisType = spec.x_axis_type
  if (spec.yAxisType === undefined) spec.yAxisType = spec.y_axis_type
  if (spec.xAxisType === 'numeric' || spec.xAxisType === 'value') spec.xAxisType = 'number'
  if (spec.yAxisType === 'numeric' || spec.yAxisType === 'value') spec.yAxisType = 'number'
  const scaleName = (value) => /log/i.test(String(value)) ? 'log' : undefined
  if (spec.xScale === undefined) spec.xScale = spec.xAxisScale ?? scaleName(spec.xAxisType)
  if (spec.yScale === undefined) spec.yScale = spec.yAxisScale ?? scaleName(spec.yAxisType)
}

function normalizeChartRows(spec, rows, labels, xKey) {
  if (!rows.length) return
  const first = rows[0]
  if (!isRecord(first)) return
  const keys = Object.keys(first)
  if (spec.xKey && !keys.includes(spec.xKey)) delete spec.xKey
  if (spec.yKey && !keys.includes(spec.yKey)) delete spec.yKey
  if (spec.sizeKey && !keys.includes(spec.sizeKey)) delete spec.sizeKey
  if (Array.isArray(spec.series)) spec.series = spec.series.filter((item) => isRecord(item) && keys.includes(item.key))
  const categoryAxisLabel = spec.layout === 'horizontal' ? spec.yAxisLabel : spec.xAxisLabel
  const categoryFromLabel = keyFromAxisLabel(categoryAxisLabel, keys)
  const categoryKey = inferCategoryKey(rows, spec.xKey ?? spec.x_key ?? categoryFromLabel ?? xKey)
  const numericKeys = inferNumericKeys(rows, categoryKey)
  if (spec.type === 'bubble') {
    // Include every numeric field: an axis label may have caused the X field
    // to be selected as categoryKey, but it remains a numeric coordinate.
    inferBubbleAxes(spec, rows, categoryKey, inferNumericKeys(rows, undefined))
    return
  }
  if (spec.type === 'pie' || spec.type === 'donut') {
    if (!spec.nameKey || !keys.includes(spec.nameKey)) spec.nameKey = categoryKey ?? keys.find((key) => typeof first[key] === 'string') ?? 'label'
    if (!spec.valueKey || !keys.includes(spec.valueKey)) spec.valueKey = numericKeys[0] ?? 'value'
    return
  }
  if (categoryKey && !spec.xKey) spec.xKey = categoryKey
  if (!categoryKey && ['line', 'area', 'composed'].includes(spec.type) && numericKeys.length >= 2) {
    spec.xKey = spec.xKey ?? numericKeys[0]
    spec.yKey = spec.yKey ?? numericKeys[1]
    if (!Array.isArray(spec.series) || !spec.series.length) {
      spec.series = numericKeys.slice(1, 7).map((key) => ({ key, name: key }))
    }
  }
  const xValues = spec.xKey ? rows.map((row) => row[spec.xKey]) : []
  if (spec.xAxisType === undefined && xValues.length && xValues.every((item) => isNumericLike(item))) spec.xAxisType = 'number'
  if (spec.type === 'scatter') {
    if (!spec.xKey && numericKeys.length >= 2) spec.xKey = numericKeys[0]
    if (!spec.yKey && numericKeys.length >= 2) spec.yKey = numericKeys[1]
    return
  }
  if (spec.type === 'radar') {
    const dimension = categoryKey ?? ['attribute', 'dimension', 'metric', 'factor', 'skill'].find((key) => Object.keys(first).includes(key))
    if (dimension && !spec.xKey) spec.xKey = dimension
  }
  if (!spec.yKey) {
    const valueAxisLabel = spec.layout === 'horizontal' ? spec.xAxisLabel : spec.yAxisLabel
    const labelMatch = keyFromAxisLabel(valueAxisLabel, numericKeys)
    const preferred = ['value', 'count', 'amount', 'total', 'population', 'revenue', 'sales', 'y']
    spec.yKey = labelMatch ?? preferred.find((key) => numericKeys.includes(key)) ?? numericKeys[0]
  }
  if (numericKeys.length > 1 && (!Array.isArray(spec.series) || !spec.series.length)) {
    spec.series = numericKeys.slice(0, 6).map((key) => ({ key, name: key }))
  } else if (spec.yKey && (!Array.isArray(spec.series) || !spec.series.length)) {
    spec.series = [{ key: spec.yKey, name: spec.yAxisLabel ?? spec.unit ?? spec.yKey }]
  }
  if (spec.type === 'composed' && (isRecord(spec.yAxisLeft) || isRecord(spec.yAxisRight))) {
    const left = isRecord(spec.yAxisLeft) ? spec.yAxisLeft : {}
    const right = isRecord(spec.yAxisRight) ? spec.yAxisRight : {}
    const leftKeys = [left.key, left.dataKey, ...(Array.isArray(left.series) ? left.series : [])].filter((item) => typeof item === 'string')
    const rightKeys = [right.key, right.dataKey, ...(Array.isArray(right.series) ? right.series : [])].filter((item) => typeof item === 'string')
    spec.series = (spec.series ?? []).map((item) => ({
      ...item,
      ...(leftKeys.includes(item.key) ? { axis: 'left' } : {}),
      ...(rightKeys.includes(item.key) ? { axis: 'right' } : {}),
    }))
  }
}

export function normalizeChartPayload(value) {
  if (!isRecord(value)) return value
  const spec = canonicalizeChartSpec(value)
  // A specific combined-chart declaration wins over a generic fallback type.
  const declaredChartType = String(spec.chartType ?? '').toLowerCase().replace(/[\s-]+/g, '_')
  if (['combined', 'combo', 'combination', 'mixed'].includes(declaredChartType)) spec.type = declaredChartType
  if (spec.type === undefined && (spec.chartType !== undefined || spec.kind !== undefined)) spec.type = spec.chartType ?? spec.kind
  const rawType = String(spec.type ?? spec.chartType ?? spec.kind ?? '').toLowerCase().replace(/[\s-]+/g, '_')
  if (!CHART_TYPES.has(rawType)) return spec
  spec.type = rawType
  const aliases = {
    column: 'bar', column_chart: 'bar', histogram: 'bar', horizontal_bar: 'bar', horizontal_bars: 'bar', horizontalbar: 'bar',
    grouped_bar: 'bar', groupedbar: 'bar', stacked_bar: 'bar', stackedbar: 'bar', stacked_column: 'bar',
    doughnut: 'donut', spline: 'line', step: 'line', step_line: 'line', scatterplot: 'scatter', bubble_chart: 'bubble',
    stacked_area: 'area', stackedarea: 'area', combo: 'composed', combination: 'composed', combined: 'composed', mixed: 'composed',
  }
  if (aliases[rawType]) spec.type = aliases[rawType]
  if (spec.type === 'scatter' && (spec.sizeKey !== undefined || spec.sizeScale !== undefined || spec.bubbleSizeScale !== undefined)) spec.type = 'bubble'
  if (/^horizontal/.test(rawType)) spec.layout = 'horizontal'
  if (/^stacked/.test(rawType)) spec.stacked = true
  if (spec.title === undefined && typeof spec.name === 'string') spec.title = spec.name
  if (spec.stacked === undefined && (spec.stacking === true || spec.stack === true || /stacked/i.test(String(spec.title ?? '')) || /stacked/.test(rawType))) spec.stacked = true
  normalizeAxisMetadata(spec)
  normalizeAxesArray(spec)
  normalizeDataSeries(spec)
  normalizeBubbleSeries(spec)

  const nested = isRecord(spec.data) ? spec.data : null
  const labels = Array.isArray(spec.labels) ? spec.labels
    : Array.isArray(spec.categories) ? spec.categories
      : Array.isArray(spec.xValues) ? spec.xValues
        : Array.isArray(spec.x_values) ? spec.x_values
          : Array.isArray(nested?.labels) ? nested.labels : null
  const xKey = cleanKey(spec.xKey ?? spec.x_key ?? 'label', 'label')
  if (!Array.isArray(spec.data)) normalizeLabelObjectRows(spec, labels)
  const dataAsSeries = Array.isArray(spec.data) && spec.data.length > 0 && spec.data.length <= 6
    && spec.data.every((item) => isRecord(item) && (Array.isArray(item.values) || Array.isArray(item.data))
      && (typeof item.name === 'string' || typeof item.label === 'string' || typeof item.key === 'string'))
  const datasets = Array.isArray(spec.datasets) ? spec.datasets
    : Array.isArray(nested?.datasets) ? nested.datasets
      : Array.isArray(spec.series) && spec.series.some((item) => isRecord(item) && (Array.isArray(item.data) || Array.isArray(item.values))) ? spec.series
        : dataAsSeries ? spec.data : null

  if (datasets && spec.type === 'bubble' && datasets.length === 1 && Array.isArray(datasets[0]?.data)
    && datasets[0].data.length > 0 && datasets[0].data.every((row) => isRecord(row))) {
    spec.data = datasets[0].data
    delete spec.datasets
  } else if (datasets) {
    if (datasets.length < 1 || datasets.length > 6 || !datasets.every((item) => isRecord(item) && (Array.isArray(item.data) || Array.isArray(item.values)))) return spec
    const result = transposeDatasets(datasets, labels, xKey)
    spec.data = result.rows
    spec.series = result.series
    spec.xKey = xKey
  }

  if (!Array.isArray(spec.data) && Array.isArray(spec.dataPoints)) {
    const sampled = normalizeSampledSeries(spec.dataPoints)
    if (sampled && (spec.type === 'function' || spec.type === 'line' || spec.type === 'area' || spec.type === 'composed')) {
      spec.data = sampled.rows
      spec.series = sampled.series
      spec.xKey = sampled.xKey
      spec.type = spec.type === 'function' ? 'line' : spec.type
    } else {
      spec.data = spec.dataPoints
      delete spec.dataPoints
    }
  } else if (Array.isArray(spec.dataPoints)) {
    // A dataPoints list of named x/y curves is a multi-series line payload.
    const sampled = normalizeSampledSeries(spec.dataPoints)
    if (sampled) {
      spec.data = sampled.rows
      spec.series = sampled.series
      spec.xKey = sampled.xKey
      if (spec.type === 'function') spec.type = 'line'
    }
  }
  delete spec.dataPoints

  if (Array.isArray(spec.data) && spec.data.length > 0 && isRecord(spec.data[0])) {
    flattenNestedCategoryRows(spec)
    const first = spec.data[0]
    if (Array.isArray(spec.series)) {
      spec.series = spec.series.map((item) => {
        if (!isRecord(item)) return item
        const key = item.key ?? item.dataKey ?? (typeof item.name === 'string' && Object.prototype.hasOwnProperty.call(first, item.name) ? item.name : undefined)
        const axis = item.axis ?? item.yAxisId ?? item.yAxis
        const type = item.type === 'column' ? 'bar' : item.type
        return { ...item, ...(key ? { key } : {}), ...(axis === 'right' || axis === 'y2' || axis === 2 ? { axis: 'right' } : axis === 'left' || axis === 'y1' || axis === 1 ? { axis: 'left' } : {}), ...(type ? { type } : {}) }
      })
    }
    // Normalize common {label,value}, {date,value}, and domain-specific row shapes.
    if (spec.type === 'function' && spec.data.some((row) => isRecord(row) && (row.label !== undefined || row.date !== undefined) && isNumericLike(row.value))) {
      spec.type = 'line'
    }
    const nestedColors = {}
    const rows = spec.data.map((sourceRow) => {
      if (!isRecord(sourceRow)) return sourceRow
      const row = { ...sourceRow }
      for (const [key, item] of Object.entries(row)) {
        if (isRecord(item) && isNumericLike(item.value)) {
          row[key] = toChartValue(item.value)
          if (typeof item.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(item.color)) nestedColors[key] = item.color
        } else if (typeof item === 'string' && isNumericLike(item)
          && !CATEGORY_KEYS.includes(key.toLowerCase()) && key !== spec.xKey && key !== spec.x_key) {
          row[key] = toChartValue(item)
        }
      }
      return row
    })
    spec.data = rows
    normalizeChartRows(spec, rows, labels, xKey)
    if (Object.keys(nestedColors).length && Array.isArray(spec.series)) {
      spec.series = spec.series.map((item) => ({ ...item, ...(nestedColors[item.key] ? { color: nestedColors[item.key] } : {}) }))
    }
    if (spec.type === 'composed' && Array.isArray(spec.series)) {
      const left = isRecord(spec.yAxisLeft) ? spec.yAxisLeft : {}
      const right = isRecord(spec.yAxisRight) ? spec.yAxisRight : {}
      spec.series = spec.series.map((item) => {
        const name = semanticKey(item.key + ' ' + (item.name ?? ''))
        const rightHint = [right.key, right.dataKey, ...(Array.isArray(right.series) ? right.series : [])].some((key) => typeof key === 'string' && (key === item.key || semanticKey(key) === name))
          || /margin|percentage|percent|rate|ratio|growth/.test(name)
        const leftHint = [left.key, left.dataKey, ...(Array.isArray(left.series) ? left.series : [])].some((key) => typeof key === 'string' && (key === item.key || semanticKey(key) === name))
        const seriesType = item.type ?? (/margin|percent|percentage|rate|ratio|growth/.test(name) ? 'line' : 'bar')
        return { ...item, type: seriesType, axis: item.axis ?? (rightHint ? 'right' : leftHint ? 'left' : 'left') }
      })
    }
  }

  if (Array.isArray(spec.data) && spec.data.length > 0 && !isRecord(spec.data[0])) {
    const values = spec.data.map(toChartValue)
    spec.data = values.map((item, index) => ({ [xKey]: labelAt(labels, index), value: item }))
    spec.xKey = xKey
    spec.yKey = 'value'
    spec.valueKey = 'value'
    spec.nameKey = xKey
    spec.series = [{ key: 'value', name: spec.yAxisLabel ?? spec.unit ?? 'Value' }]
  } else if (!Array.isArray(spec.data) && Array.isArray(spec.values)) {
    const values = spec.values.map(toChartValue)
    spec.data = values.map((item, index) => ({ [xKey]: labelAt(labels, index), value: item }))
    spec.xKey = xKey
    spec.yKey = 'value'
    spec.valueKey = 'value'
    spec.nameKey = xKey
  } else if (!Array.isArray(spec.data) && Array.isArray(spec.yValues)) {
    const values = spec.yValues.map(toChartValue)
    spec.data = values.map((item, index) => ({ [xKey]: labelAt(labels, index), value: item }))
    spec.xKey = xKey
    spec.yKey = 'value'
    spec.valueKey = 'value'
  } else if (!Array.isArray(spec.data) && Array.isArray(spec.y_values)) {
    const values = spec.y_values.map(toChartValue)
    spec.data = values.map((item, index) => ({ [xKey]: labelAt(labels, index), value: item }))
    spec.xKey = xKey
    spec.yKey = 'value'
    spec.valueKey = 'value'
  } else if (!Array.isArray(spec.data) && isRecord(spec.data)) {
    const entries = Object.entries(spec.data)
    if (entries.length && entries.every(([, item]) => isNumericLike(item) || item === null)) {
      spec.data = entries.map(([label, item]) => ({ [xKey]: label, value: toChartValue(item) }))
      spec.xKey = xKey
      spec.yKey = 'value'
      spec.valueKey = 'value'
      spec.nameKey = xKey
    }
  }

  if (!Array.isArray(spec.data) && Array.isArray(spec.x) && Array.isArray(spec.y)) {
    const length = Math.max(spec.x.length, spec.y.length)
    spec.data = Array.from({ length }, (_, index) => ({ x: toChartValue(spec.x[index]), y: toChartValue(spec.y[index]) }))
    spec.xKey = 'x'
    spec.yKey = 'y'
  }

  if (Array.isArray(spec.data) && spec.data.length && isRecord(spec.data[0])) {
    normalizeChartRows(spec, spec.data, labels, xKey)
  }
  if (spec.type === 'radar' && Array.isArray(spec.data) && spec.data.length === 1 && !spec.xKey) {
    const row = spec.data[0]
    const entries = Object.entries(row).filter(([, item]) => isNumericLike(item))
    if (entries.length > 1) {
      spec.data = entries.map(([label, item]) => ({ label, value: Number(item) }))
      spec.xKey = 'label'
      spec.yKey = 'value'
      spec.series = [{ key: 'value', name: spec.title ?? 'Value' }]
    }
  }
  applyLegendColors(spec)
  if (spec.type === 'bubble' && spec.sizeKey === undefined && typeof spec.bubbleSizeScale === 'string') {
    const key = Object.keys(spec.data?.[0] ?? {}).find((item) => /population|size|volume|weight/i.test(item))
    if (key) spec.sizeKey = key
  }
  return spec
}

export function looksLikeChartType(value) {
  const type = String(value ?? '').toLowerCase().replace(/[\s-]+/g, '_')
  return CHART_TYPES.has(type)
}
