import type { SpecKind, SpecLanguage, SpecTab } from '../types'

export const STORAGE_KEY = 'schemanav2.specs'
export const THEME_KEY = 'schemanav2.theme'

export type PersistedState = {
  tabs: SpecTab[]
  activeId: string
}

export function loadState(): PersistedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PersistedState
    if (!parsed?.tabs?.length || !parsed.activeId) return null
    return {
      ...parsed,
      tabs: parsed.tabs.map((t) => ({ ...t, kind: t.kind ?? 'frontend' })),
    }
  } catch {
    return null
  }
}

export function saveState(state: PersistedState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

export function loadTheme(): 'light' | 'dark' {
  const value = localStorage.getItem(THEME_KEY)
  return value === 'dark' ? 'dark' : 'light'
}

export function saveTheme(theme: 'light' | 'dark'): void {
  localStorage.setItem(THEME_KEY, theme)
}

export function createId(): string {
  return crypto.randomUUID()
}

export function createTab(
  partial?: Partial<
    Pick<SpecTab, 'name' | 'language' | 'content' | 'kind' | 'pinnedKind'>
  >,
): SpecTab {
  const language: SpecLanguage = partial?.language ?? 'yaml'
  const kind: SpecKind = partial?.kind ?? 'frontend'
  const now = Date.now()
  return {
    id: createId(),
    name: partial?.name ?? (language === 'json' ? 'untitled.json' : 'untitled.yaml'),
    language,
    content: partial?.content ?? '',
    updatedAt: now,
    dirty: false,
    kind,
    pinnedKind: partial?.pinnedKind,
  }
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function extensionFor(language: SpecLanguage): string {
  return language === 'json' ? 'json' : 'yaml'
}

export function mimeFor(language: SpecLanguage): string {
  return language === 'json' ? 'application/json' : 'text/yaml'
}

export function inferLanguage(filename: string): SpecLanguage {
  const lower = filename.toLowerCase()
  if (lower.endsWith('.json')) return 'json'
  return 'yaml'
}
