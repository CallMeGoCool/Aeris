export type GeometryShape =
  | { type: 'point'; x: number; y: number; label?: string; color?: string }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; label?: string; color?: string }
  | { type: 'circle'; cx: number; cy: number; r: number; label?: string; color?: string }
  | { type: 'rect'; x: number; y: number; width: number; height: number; label?: string; color?: string }
  | { type: 'polygon'; points: Array<{ x: number; y: number }>; label?: string; color?: string }
export type GeometrySpec = {
  title?: string
  width: number
  height: number
  shapes: GeometryShape[]
  labels: Array<{ x: number; y: number; text: string }>
  dimensions: Array<{ x1: number; y1: number; x2: number; y2: number; text: string }>
  rightAngles: Array<{ x: number; y: number; ux: number; uy: number; vx: number; vy: number }>
}
export function normalizeGeometrySpec(value: unknown): GeometrySpec | null
export function safeGeometryColor(value: unknown): string
