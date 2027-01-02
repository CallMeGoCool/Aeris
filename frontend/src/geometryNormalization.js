const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
export function safeGeometryColor(value) {
  return typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : '#8b7cff'
}
function validCoordinate(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1000
}
export function normalizeGeometrySpec(value) {
  if (!isRecord(value)) return null
  const source = value
  if (typeof source.title === 'string' && source.title.length > 160) return null
  const width = source.width ?? 640
  const height = source.height ?? 400
  if (typeof width !== 'number' || !Number.isFinite(width) || width < 100 || width > 1000) return null
  if (typeof height !== 'number' || !Number.isFinite(height) || height < 100 || height > 1000) return null
  if (!Array.isArray(source.shapes) || source.shapes.length < 1 || source.shapes.length > 100) return null

  const shapes = []
  for (const raw of source.shapes) {
    if (!isRecord(raw)) return null
    const item = raw
    const type = String(item.type ?? '').toLowerCase()
    const label = typeof item.label === 'string' && item.label.length <= 80 ? item.label : undefined
    const color = typeof item.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(item.color) ? item.color : undefined
    if (type === 'point' && validCoordinate(item.x) && validCoordinate(item.y)) shapes.push({ type, x: item.x, y: item.y, ...(label ? { label } : {}), ...(color ? { color } : {}) })
    else if (type === 'line' && [item.x1, item.y1, item.x2, item.y2].every(validCoordinate)) shapes.push({ type, x1: item.x1, y1: item.y1, x2: item.x2, y2: item.y2, ...(label ? { label } : {}), ...(color ? { color } : {}) })
    else if (type === 'circle' && validCoordinate(item.cx) && validCoordinate(item.cy) && typeof item.r === 'number' && Number.isFinite(item.r) && item.r > 0 && item.r <= 500) shapes.push({ type, cx: item.cx, cy: item.cy, r: item.r, ...(label ? { label } : {}), ...(color ? { color } : {}) })
    else if (type === 'rect' && validCoordinate(item.x) && validCoordinate(item.y) && typeof item.width === 'number' && item.width > 0 && item.width <= 1000 && typeof item.height === 'number' && item.height > 0 && item.height <= 1000) shapes.push({ type, x: item.x, y: item.y, width: item.width, height: item.height, ...(label ? { label } : {}), ...(color ? { color } : {}) })
    else if (type === 'polygon') {
      let points = item.points
      if (!Array.isArray(points)) {
        const coordinatePairs = []
        for (let index = 1; index <= 50; index += 1) {
          const x = item['x' + index], y = item['y' + index]
          if (x === undefined && y === undefined) break
          if (!validCoordinate(x) || !validCoordinate(y)) return null
          coordinatePairs.push({ x, y })
        }
        points = coordinatePairs
      }
      if (!Array.isArray(points) || points.length < 3 || points.length > 50 ||
        !points.every((point) => isRecord(point) && validCoordinate(point.x) && validCoordinate(point.y))) return null
      shapes.push({ type, points, ...(label ? { label } : {}), ...(color ? { color } : {}) })
    } else return null
  }

  const labels = []
  const polygon = shapes.find((shape) => shape.type === 'polygon')
  const vertices = polygon?.points ?? []
  const vertexNames = new Map()
  if (Array.isArray(source.textLabels)) {
    for (const raw of source.textLabels.slice(0, 100)) {
      if (!isRecord(raw)) continue
      const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 40) : ''
      if (!text || !validCoordinate(raw.x) || !validCoordinate(raw.y)) continue
      let x = raw.x, y = raw.y
      if (vertices.length) {
        const nearest = vertices.map((point) => ({ point, distance: Math.hypot(point.x - x, point.y - y) })).sort((left, right) => left.distance - right.distance)[0]
        if (nearest.distance > 60) continue
        x = nearest.point.x
        y = nearest.point.y
        vertexNames.set(text.match(/^[A-Za-z]/)?.[0].toUpperCase() ?? text, { x, y })
      }
      labels.push({ x, y, text })
    }
  }

  const dimensionSources = Array.isArray(source.dimensionLabels) ? source.dimensionLabels.slice(0, 50) : []
  const dimensionPairs = dimensionSources.map((raw) => {
    if (!isRecord(raw)) return null
    const text = typeof raw.label === 'string' ? raw.label.trim().slice(0, 80) : ''
    const pair = String(raw.position ?? '').match(/([A-Za-z])([A-Za-z])$/)
    return text && pair ? { text, a: pair[1].toUpperCase(), b: pair[2].toUpperCase() } : null
  }).filter(Boolean)

  if (vertices.length === 3 && vertexNames.size > 0 && dimensionPairs.length) {
    const needed = [...new Set(dimensionPairs.flatMap((item) => [item.a, item.b]))]
    const unassigned = vertices.filter((point) => ![...vertexNames.values()].some((known) => known.x === point.x && known.y === point.y))
    for (const name of needed) {
      if (vertexNames.has(name)) continue
      const point = unassigned.shift()
      if (point) {
        vertexNames.set(name, point)
        labels.push({ x: point.x, y: point.y, text: name })
      }
    }
  }

  const dimensions = []
  for (const item of dimensionPairs) {
    const first = vertexNames.get(item.a), second = vertexNames.get(item.b)
    if (first && second) dimensions.push({ x1: first.x, y1: first.y, x2: second.x, y2: second.y, text: item.text })
  }

  const rightAngles = []
  const hasRightAngleIntent = Array.isArray(source.annotations) && source.annotations.some((item) =>
    isRecord(item) && String(item.type ?? '').toLowerCase() === 'right_angle_marker')
  if (hasRightAngleIntent && vertices.length >= 3) {
    for (let index = 0; index < vertices.length; index += 1) {
      const current = vertices[index], previous = vertices[(index + vertices.length - 1) % vertices.length], next = vertices[(index + 1) % vertices.length]
      const ax = previous.x - current.x, ay = previous.y - current.y
      const bx = next.x - current.x, by = next.y - current.y
      const al = Math.hypot(ax, ay), bl = Math.hypot(bx, by)
      if (!al || !bl || Math.abs((ax * bx + ay * by) / (al * bl)) > 0.04) continue
      rightAngles.push({ x: current.x, y: current.y, ux: ax / al, uy: ay / al, vx: bx / bl, vy: by / bl })
      break
    }
  }
  return { ...(typeof source.title === 'string' ? { title: source.title } : {}), width, height, shapes, labels, dimensions, rightAngles }
}
