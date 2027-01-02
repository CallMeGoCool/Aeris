const CHART_TYPES = new Set([
  'bar', 'column', 'column_chart', 'histogram', 'horizontal_bar', 'horizontal_bars',
  'line', 'spline', 'area', 'stacked_area', 'stackedarea', 'pie', 'donut', 'doughnut',
  'scatter', 'scatterplot', 'bubble', 'radar', 'composed', 'combo', 'combination', 'mixed',
  'venn', 'function', 'timeline', 'calculator', 'converter', 'grouped_bar', 'groupedbar',
  'stacked_bar', 'stackedbar', 'stacked_column',
])

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isNumeric = (value) => typeof value === 'number' && Number.isFinite(value)
const isNumericLike = (value) => isNumeric(value) || typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))
const toChartValue = (value) => {
  if (value === null || value === undefined || value === '') return null
  if (isNumeric(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
  return value
}
const cleanKey = (value, fallback) => {
  const key = String(value ?? fallback).trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^\d/, '_$&').slice(0, 60)
  return key || fallback
}
const uniqueKey = (candidate, used, fallback) => {
  let key = cleanKey(candidate, fallback)
  let suffix = 2
  while (used.has(key)) key = cleanKey(candidate, fallback) + '_' + suffix++
  used.add(key)
  return key
}
const labelAt = (labels, index) => labels?.[index] ?? String(index + 1)

function transposeDatasets(datasets, labels, xKey) {
  const used = new Set([xKey])
  const normalizedSeries = datasets.slice(0, 6).map((dataset, index) => {
    const source = isRecord(dataset) ? dataset : { data: [] }
    const key = uniqueKey(source.key ?? source.id ?? source.label ?? source.name, used, 'series_' + (index + 1))
    const values = Array.isArray(source.data) ? source.data : Array.isArray(source.values) ? source.values : []
    return {
      key,
      name: String(source.name ?? source.label ?? source.key ?? 'Series ' + (index + 1)).slice(0, 80),
      ...(typeof source.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(source.color) ? { color: source.color } : {}),
      ...(source.type === 'bar' || source.type === 'line' || source.type === 'area' ? { type: source.type } : {}),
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
    series: normalizedSeries.map(({ key, name, color, type }) => ({ key, name, ...(color ? { color } : {}), ...(type ? { type } : {}) })),
  }
}


/**
 * Repair a narrow, common chart-JSON slip: one-line year/category rows whose
 * outer object brace is missing. Only closes an object at a clear row/array
 * boundary; it does not attempt to parse JavaScript or guess arbitrary syntax.
 */
export function repairChartJson(source) {
  const lines = String(source ?? '').split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (!/^\s*\{\s*["'](?:year|date|label|name)["']\s*:/.test(line)) continue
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
    if (depth <= 0) continue
    const trailingComma = /,\s*$/.test(line)
    const withoutComma = trailingComma ? line.replace(/,\s*$/, '') : line
    lines[index] = withoutComma + '}'.repeat(Math.min(depth, 3)) + (trailingComma ? ',' : '')
  }
  return lines.join('\n')
}

/**
 * Accept common chart payload conventions and convert them into Aeris' row-based
 * representation. This function is intentionally data-only: it never evaluates
 * expressions or interprets executable content.
 */
export function normalizeChartPayload(value) {
  if (!isRecord(value)) return value
  const spec = { ...value }
  if (spec.type === undefined && (spec.chartType !== undefined || spec.kind !== undefined)) spec.type = spec.chartType ?? spec.kind
  const rawType = String(spec.type ?? spec.chartType ?? spec.kind ?? '').toLowerCase().replace(/[\s-]+/g, '_')
  if (!CHART_TYPES.has(rawType)) return spec

  if (spec.title === undefined && typeof spec.name === 'string') spec.title = spec.name
  if (spec.xAxisLabel === undefined) spec.xAxisLabel = spec.xLabel ?? spec.x_axis_label
  if (spec.yAxisLabel === undefined) spec.yAxisLabel = spec.yLabel ?? spec.y_axis_label
  if (spec.stacked === undefined && (spec.stacking === true || spec.stack === true || /stacked/i.test(String(spec.title ?? '')) || /stacked/.test(rawType))) spec.stacked = true
  if (spec.layout === undefined && /horizontal/.test(rawType)) spec.layout = 'horizontal'

  const nested = isRecord(spec.data) ? spec.data : null
  const labels = Array.isArray(spec.labels) ? spec.labels
    : Array.isArray(spec.categories) ? spec.categories
      : Array.isArray(spec.xValues) ? spec.xValues
        : Array.isArray(spec.x_values) ? spec.x_values
          : Array.isArray(nested?.labels) ? nested.labels : null
  const xKey = cleanKey(spec.xKey ?? spec.x_key ?? 'label', 'label')

  const dataAsSeries = Array.isArray(spec.data) && spec.data.length > 0 && spec.data.length <= 6
    && spec.data.every((item) => isRecord(item) && (Array.isArray(item.values) || Array.isArray(item.data))
      && (typeof item.name === 'string' || typeof item.label === 'string' || typeof item.key === 'string'))
  const datasets = Array.isArray(spec.datasets) ? spec.datasets
    : Array.isArray(nested?.datasets) ? nested.datasets
      : Array.isArray(spec.series) && spec.series.some((item) => isRecord(item) && (Array.isArray(item.data) || Array.isArray(item.values))) ? spec.series
        : dataAsSeries ? spec.data : null

  if (datasets) {
    if (datasets.length < 1 || datasets.length > 6 || !datasets.every((item) => isRecord(item) && (Array.isArray(item.data) || Array.isArray(item.values)))) return spec
    const result = transposeDatasets(datasets, labels, xKey)
    spec.data = result.rows
    spec.series = result.series
    spec.xKey = xKey
    if (spec.type === undefined) spec.type = spec.chartType ?? spec.kind
    delete spec.datasets
    return spec
  }

  if (!Array.isArray(spec.data) && Array.isArray(spec.dataPoints)) {
    spec.data = spec.dataPoints
    spec.xKey = spec.xKey ?? 'x'
    spec.yKey = spec.yKey ?? 'y'
    delete spec.dataPoints
  }

  const rawRows = Array.isArray(spec.data) ? spec.data
    : Array.isArray(spec.values) ? spec.values
      : Array.isArray(spec.yValues) ? spec.yValues
        : Array.isArray(spec.y_values) ? spec.y_values : null

  if (rawRows && rawRows.length > 0 && !isRecord(rawRows[0])) {
    const values = rawRows.map(toChartValue)
    const categoryLabels = labels ?? (Array.isArray(spec.x) ? spec.x : null)
    spec.data = values.map((item, index) => ({ [xKey]: labelAt(categoryLabels, index), value: item }))
    spec.xKey = xKey
    spec.yKey = 'value'
    spec.valueKey = spec.valueKey ?? 'value'
    spec.nameKey = spec.nameKey ?? xKey
    if (spec.type === undefined) spec.type = spec.chartType ?? spec.kind
    return spec
  }

  if (!Array.isArray(spec.data) && isRecord(spec.data)) {
    const entries = Object.entries(spec.data)
    if (entries.length && entries.every(([, item]) => isNumericLike(item) || item === null)) {
      spec.data = entries.map(([label, item]) => ({ [xKey]: label, value: toChartValue(item) }))
      spec.xKey = xKey
      spec.yKey = 'value'
      spec.valueKey = spec.valueKey ?? 'value'
      spec.nameKey = spec.nameKey ?? xKey
      return spec
    }
  }

  if (Array.isArray(spec.x) && Array.isArray(spec.y) && !Array.isArray(spec.data)) {
    const length = Math.max(spec.x.length, spec.y.length)
    spec.data = Array.from({ length }, (_, index) => ({ x: spec.x[index] ?? String(index + 1), y: toChartValue(spec.y[index]) }))
    spec.xKey = 'x'
    spec.yKey = 'y'
    return spec
  }

  if (Array.isArray(spec.data) && spec.data.length && isRecord(spec.data[0])) {
    const nestedColors = {}
    const rows = spec.data.map((sourceRow) => {
      if (!isRecord(sourceRow)) return sourceRow
      const row = { ...sourceRow }
      for (const [key, item] of Object.entries(row)) {
        if (isRecord(item) && isNumericLike(item.value)) {
          row[key] = toChartValue(item.value)
          if (typeof item.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(item.color)) nestedColors[key] = item.color
        }
      }
      return row
    })
    spec.data = rows
    const first = rows[0]
    const keys = Object.keys(first)
    const inferredX = spec.xKey ?? spec.x_key ?? ['label', 'name', 'category', 'date', 'year', 'x'].find((key) => keys.includes(key))
      ?? keys.find((key) => typeof first[key] === 'string')
    const numericKeys = keys.filter((key) => key !== inferredX && rows.some((row) => isRecord(row) && isNumeric(row[key])))
    const inferredY = spec.yKey ?? spec.y_key ?? spec.valueKey ?? ['value', 'count', 'amount', 'total', 'population', 'y'].find((key) => numericKeys.includes(key))
      ?? numericKeys[0]
    if (inferredX) spec.xKey = inferredX
    if (inferredY) {
      spec.yKey = inferredY
      spec.valueKey = spec.valueKey ?? inferredY
      spec.nameKey = spec.nameKey ?? inferredX
      if (!Array.isArray(spec.series) || !spec.series.length) {
        spec.series = numericKeys.map((key) => ({ key, name: key, ...(nestedColors[key] ? { color: nestedColors[key] } : {}) }))
      }
    }
    if (spec.type === undefined) spec.type = spec.chartType ?? spec.kind
  }

  return spec
}

export function looksLikeChartType(value) {
  const type = String(value ?? '').toLowerCase().replace(/[\s-]+/g, '_')
  return CHART_TYPES.has(type)
}
