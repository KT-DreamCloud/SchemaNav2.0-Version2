import { load } from 'js-yaml'
import type { SpecKind, YamlHistoryEntry } from '../types'
import { createId } from './storage'

export const HISTORY_KEY = 'schemanav2.yamlHistory'
export const HISTORY_LIMIT = 40

export type SpecMeta = {
  msName: string
  msVersion: string
  oasLabel: string | null
}

function simpleHash(input: string): string {
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}

export function fingerprintFor(name: string, content: string): string {
  return `${name}::${content.length}::${simpleHash(content)}`
}

function asString(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return null
}

function parseSpec(content: string): Record<string, unknown> | null {
  try {
    const trimmed = content.trim()
    const parsed = trimmed.startsWith('{') ? JSON.parse(trimmed) : load(trimmed)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

/** CSM service codes look like csGtAccPtnInf — 'cs' followed by camel case. */
const CSM_CODE = /^cs[A-Z][A-Za-z0-9]*$/

/** "Yaml for calling CSM service arAdjBan00" — the phrase and the code after it. */
const CSM_TITLE = /csm[\s_-]*service[\s:-]+([A-Za-z][A-Za-z0-9_]*)/i

/** Trailing sequence numbers (csGtLsSub00) are not part of the service name. */
function stripSequence(code: string): string {
  const stripped = code.replace(/\d+$/, '')
  return stripped.length >= 3 ? stripped : code
}

function firstPathSegment(root: Record<string, unknown>): string | null {
  const paths = root.paths
  if (!paths || typeof paths !== 'object') return null
  for (const path of Object.keys(paths)) {
    const segment = path
      .split('/')
      .filter((s) => s && !s.startsWith('{'))
      .pop()
    if (segment) return segment
  }
  return null
}

function firstOperationTag(root: Record<string, unknown>): string | null {
  const paths = root.paths
  if (!paths || typeof paths !== 'object') return null
  for (const item of Object.values(paths as Record<string, unknown>)) {
    if (!item || typeof item !== 'object') continue
    for (const operation of Object.values(item as Record<string, unknown>)) {
      if (!operation || typeof operation !== 'object') continue
      const tags = (operation as Record<string, unknown>).tags
      if (Array.isArray(tags)) {
        const tag = asString(tags[0])
        if (tag) return tag
      }
    }
  }
  return null
}

/**
 * The CSM service code. A cs-prefixed path or tag is the cleanest source
 * (csGtAccPtnInf); otherwise the code is whatever follows "CSM service" in the
 * title, taken verbatim (arAdjBan00).
 */
function csmServiceName(
  root: Record<string, unknown>,
  fallbackName: string,
): string | null {
  const candidates = [firstPathSegment(root), firstOperationTag(root)]
  for (const candidate of candidates) {
    if (candidate && CSM_CODE.test(candidate)) return stripSequence(candidate)
  }

  const info =
    root.info && typeof root.info === 'object' && !Array.isArray(root.info)
      ? (root.info as Record<string, unknown>)
      : null
  const title = asString(info?.title)
  if (title) {
    const fromPhrase = title.match(CSM_TITLE)?.[1]
    if (fromPhrase) return fromPhrase

    const token = title
      .split(/[\s,:/\\]+/)
      .map((t) => t.replace(/[^A-Za-z0-9]/g, ''))
      .find((t) => CSM_CODE.test(t))
    if (token) return stripSequence(token)
  }

  const base = fallbackName.replace(/\.(ya?ml|json)$/i, '')
  return CSM_CODE.test(base) ? stripSequence(base) : null
}

/** Does this spec look like a backend CSM service rather than a frontend API? */
export function detectSpecKind(content: string, fallbackName: string): SpecKind {
  const root = parseSpec(content)
  if (!root) return 'frontend'

  const info =
    root.info && typeof root.info === 'object' && !Array.isArray(root.info)
      ? (root.info as Record<string, unknown>)
      : null
  // Evidence must come from the spec itself: the "CSM service" phrase in the
  // title, or a cs-prefixed service code in the path, tag or filename. A file
  // merely named "csm" is not enough — that produced false positives.
  const title = asString(info?.title) ?? ''
  if (/csm[\s_-]*service/i.test(title)) return 'csm'
  return csmServiceName(root, fallbackName) ? 'csm' : 'frontend'
}

/**
 * Extract display name + version from OpenAPI YAML/JSON content. CSM specs are
 * labelled with their service code instead of the long info.title.
 */
export function extractSpecMeta(
  content: string,
  fallbackName: string,
  kind: SpecKind = 'frontend',
): SpecMeta {
  const root = parseSpec(content)
  if (!root) {
    return {
      msName: fallbackName.replace(/\.(ya?ml|json)$/i, '') || 'Untitled API',
      msVersion: '—',
      oasLabel: null,
    }
  }

  const info =
    root.info && typeof root.info === 'object' && !Array.isArray(root.info)
      ? (root.info as Record<string, unknown>)
      : null

  const title =
    asString(info?.title) ??
    fallbackName.replace(/\.(ya?ml|json)$/i, '') ??
    'Untitled API'
  const msName =
    kind === 'csm' ? csmServiceName(root, fallbackName) ?? title : title
  const msVersion = asString(info?.version) ?? '—'

  const openapi = asString(root.openapi)
  const swagger = asString(root.swagger)
  let oasLabel: string | null = null
  if (openapi) {
    const parts = openapi.split('.')
    oasLabel =
      parts.length >= 2 ? `OAS ${parts[0]}.${parts[1]}` : `OAS ${openapi}`
  } else if (swagger) {
    oasLabel = `Swagger ${swagger}`
  }

  return { msName, msVersion, oasLabel }
}

/** Identity of a spec for de-duplication: microservice name + version. */
export function specKeyFor(msName: string, msVersion: string): string {
  return `${msName.trim().toLowerCase()}@@${(msVersion || '').trim().toLowerCase()}`
}

export function specKeyForContent(
  content: string,
  fallbackName: string,
  kind: SpecKind = 'frontend',
): string {
  const meta = extractSpecMeta(content, fallbackName, kind)
  return specKeyFor(meta.msName, meta.msVersion)
}

/**
 * Labels are always derived from the stored content, so specs filed before a
 * naming or classification rule existed pick the new rule up on load.
 */
function normalizeEntry(entry: YamlHistoryEntry): YamlHistoryEntry {
  const kind = entry.pinnedKind
    ? entry.kind ?? 'frontend'
    : detectSpecKind(entry.content, entry.name)
  const meta = extractSpecMeta(entry.content, entry.name, kind)
  return {
    ...entry,
    msName: meta.msName,
    msVersion: meta.msVersion,
    oasLabel: meta.oasLabel,
    specKey: specKeyFor(meta.msName, meta.msVersion),
    kind,
  }
}

/** Dedupe identity is scoped per section, so the same spec can sit in both. */
function keyOf(entry: YamlHistoryEntry): string {
  const specKey =
    entry.specKey ?? specKeyFor(entry.msName ?? entry.name, entry.msVersion ?? '')
  return `${entry.kind ?? 'frontend'}::${specKey}`
}

/**
 * Keep one entry per microservice name + version. List order is preserved:
 * a duplicate keeps the slot of its first occurrence so rows never jump.
 */
function dedupeBySpecKey(entries: YamlHistoryEntry[]): YamlHistoryEntry[] {
  const slotByKey = new Map<string, number>()
  const result: YamlHistoryEntry[] = []

  for (const entry of entries) {
    const key = keyOf(entry)
    const slot = slotByKey.get(key)
    if (slot === undefined) {
      slotByKey.set(key, result.length)
      result.push(entry)
    } else if (entry.viewedAt > result[slot].viewedAt) {
      result[slot] = entry
    }
  }

  return result
}

export function loadYamlHistory(): YamlHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as YamlHistoryEntry[]
    if (!Array.isArray(parsed)) return []
    const normalized = parsed
      .filter(
        (e) =>
          e &&
          typeof e.id === 'string' &&
          typeof e.name === 'string' &&
          typeof e.content === 'string' &&
          typeof e.viewedAt === 'number',
      )
      .map(normalizeEntry)
    return dedupeBySpecKey(normalized)
  } catch {
    return []
  }
}

export function saveYamlHistory(entries: YamlHistoryEntry[]): void {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, HISTORY_LIMIT)))
}

/**
 * Push or refresh a YAML view in history. One entry per microservice
 * name + version: re-viewing a spec refreshes it where it already sits, so
 * only genuinely new specs change the list order.
 */
export function upsertYamlHistory(
  entries: YamlHistoryEntry[],
  name: string,
  content: string,
  kind: SpecKind = 'frontend',
): YamlHistoryEntry[] {
  if (!content.trim()) return entries

  const meta = extractSpecMeta(content, name, kind)
  const specKey = specKeyFor(meta.msName, meta.msVersion)
  const key = `${kind}::${specKey}`
  const index = entries.findIndex((e) => keyOf(e) === key)
  const existing = index >= 0 ? entries[index] : undefined

  const next: YamlHistoryEntry = {
    id: existing?.id ?? createId(),
    name,
    content,
    viewedAt: Date.now(),
    fingerprint: fingerprintFor(name, content),
    specKey,
    msName: meta.msName,
    msVersion: meta.msVersion,
    oasLabel: meta.oasLabel,
    kind,
    pinnedKind: existing?.pinnedKind,
  }

  if (existing) {
    if (
      existing.name === next.name &&
      existing.content === next.content &&
      existing.oasLabel === next.oasLabel
    ) {
      return entries
    }
    const updated = entries.slice()
    updated[index] = next
    return updated
  }

  return [next, ...entries].slice(0, HISTORY_LIMIT)
}

/**
 * Move an entry to the other section and pin it there, so auto-detection will
 * not pull it back. It is relabelled for its new section and collapsed into any
 * twin already sitting there.
 */
export function setYamlHistoryKind(
  entries: YamlHistoryEntry[],
  id: string,
  kind: SpecKind,
): YamlHistoryEntry[] {
  const target = entries.find((e) => e.id === id)
  if (!target || (target.kind ?? 'frontend') === kind) return entries

  const meta = extractSpecMeta(target.content, target.name, kind)
  const moved: YamlHistoryEntry = {
    ...target,
    kind,
    pinnedKind: true,
    msName: meta.msName,
    msVersion: meta.msVersion,
    oasLabel: meta.oasLabel,
    specKey: specKeyFor(meta.msName, meta.msVersion),
    viewedAt: Date.now(),
  }

  return dedupeBySpecKey(entries.map((e) => (e.id === id ? moved : e)))
}

export function removeYamlHistoryEntry(
  entries: YamlHistoryEntry[],
  id: string,
): YamlHistoryEntry[] {
  return entries.filter((e) => e.id !== id)
}

export function formatMsLabel(msName: string, msVersion: string): string {
  if (!msVersion || msVersion === '—') return msName
  const version = msVersion.startsWith('v') ? msVersion : `v${msVersion}`
  return `${msName} ${version}`
}
