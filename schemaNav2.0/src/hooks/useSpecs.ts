import { useCallback, useEffect, useMemo, useState } from 'react'
import { SAMPLE_SPEC_NAME, SAMPLE_SPEC_YAML } from '../lib/sample-spec'
import {
  createTab,
  downloadFile,
  extensionFor,
  inferLanguage,
  loadState,
  mimeFor,
  saveState,
} from '../lib/storage'
import { withMatchingExtension } from '../lib/convert'
import { detectSpecKind, specKeyFor, specKeyForContent } from '../lib/history'
import type { SpecKind, SpecLanguage, SpecTab } from '../types'

/** Tabs are unique per section: the same spec may be open as frontend and CSM. */
function tabKey(tab: Pick<SpecTab, 'content' | 'name' | 'kind'>): string {
  return `${tab.kind}::${specKeyForContent(tab.content, tab.name, tab.kind)}`
}

/**
 * A spec's section follows its content, so opening from either half of the
 * sidebar files it correctly. Only a hand-picked section (pinnedKind) sticks.
 */
function reclassifyTabs(tabs: SpecTab[]): SpecTab[] {
  let changed = false
  const next = tabs.map((tab) => {
    if (tab.pinnedKind || !tab.content.trim()) return tab
    const kind = detectSpecKind(tab.content, tab.name)
    if (kind === tab.kind) return tab
    changed = true
    return { ...tab, kind }
  })
  return changed ? next : tabs
}

/**
 * Keep one tab per microservice name + version. The tab being viewed always
 * wins so a de-duplication pass never closes what the user is looking at;
 * otherwise the most recently updated copy survives. Blank tabs are ignored.
 */
function dedupeTabs(tabs: SpecTab[], activeId?: string): SpecTab[] {
  const byKey = new Map<string, SpecTab>()
  const kept = new Set<string>()

  for (const tab of tabs) {
    if (!tab.content.trim()) {
      kept.add(tab.id)
      continue
    }

    const key = tabKey(tab)
    const existing = byKey.get(key)
    if (!existing) {
      byKey.set(key, tab)
      continue
    }

    const winner =
      existing.id === activeId
        ? existing
        : tab.id === activeId || tab.updatedAt >= existing.updatedAt
          ? tab
          : existing
    byKey.set(key, winner)
  }

  for (const tab of byKey.values()) kept.add(tab.id)
  return tabs.filter((t) => kept.has(t.id))
}

function initialState(): { tabs: SpecTab[]; activeId: string } {
  const saved = loadState()
  if (saved) {
    const tabs = dedupeTabs(reclassifyTabs(saved.tabs), saved.activeId)
    if (tabs.length) {
      const activeId = tabs.some((t) => t.id === saved.activeId)
        ? saved.activeId
        : tabs[0].id
      return { tabs, activeId }
    }
  }
  const tab = createTab({
    name: SAMPLE_SPEC_NAME,
    language: 'yaml',
    content: SAMPLE_SPEC_YAML,
  })
  return { tabs: [tab], activeId: tab.id }
}

export function useSpecs() {
  const [{ tabs, activeId }, setState] = useState(initialState)

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeId) ?? tabs[0],
    [tabs, activeId],
  )

  useEffect(() => {
    saveState({
      tabs: tabs.map((t) => ({ ...t, dirty: false })),
      activeId,
    })
  }, [tabs, activeId])

  // Prune duplicates live. Debounced so the parse only runs once typing
  // settles, and the active tab always survives.
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setState((s) => {
        const reclassified = reclassifyTabs(s.tabs)
        const deduped = dedupeTabs(reclassified, s.activeId)
        if (reclassified === s.tabs && deduped.length === s.tabs.length) return s
        const activeId = deduped.some((t) => t.id === s.activeId)
          ? s.activeId
          : deduped[0].id
        return { tabs: deduped, activeId }
      })
    }, 600)

    return () => window.clearTimeout(handle)
  }, [tabs])

  const setActiveId = useCallback((id: string) => {
    setState((s) => ({ ...s, activeId: id }))
  }, [])

  const updateActiveContent = useCallback((content: string) => {
    setState((s) => ({
      ...s,
      tabs: s.tabs.map((t) =>
        t.id === s.activeId
          ? { ...t, content, dirty: true, updatedAt: Date.now() }
          : t,
      ),
    }))
  }, [])

  const updateActiveMeta = useCallback(
    (patch: Partial<Pick<SpecTab, 'name' | 'language' | 'content'>>) => {
      setState((s) => ({
        ...s,
        tabs: s.tabs.map((t) => {
          if (t.id !== s.activeId) return t
          const next = { ...t, ...patch, dirty: true, updatedAt: Date.now() }
          if (patch.language && !patch.name) {
            next.name = withMatchingExtension(t.name, patch.language)
          }
          return next
        }),
      }))
    },
    [],
  )

  const newTab = useCallback(() => {
    setState((s) => {
      // Unique title so a second blank tab is not treated as a duplicate.
      const used = new Set(s.tabs.map(tabKey))
      let counter = 1
      let title = 'New API'
      while (used.has(`frontend::${specKeyFor(title, '0.1.0')}`)) {
        counter += 1
        title = `New API ${counter}`
      }

      const tab = createTab({
        name: counter === 1 ? 'untitled.yaml' : `untitled-${counter}.yaml`,
        language: 'yaml',
        content: `openapi: 3.0.3\ninfo:\n  title: ${title}\n  version: 0.1.0\npaths: {}\n`,
      })
      return { tabs: [...s.tabs, tab], activeId: tab.id }
    })
  }, [])

  const closeTab = useCallback((id: string) => {
    setState((s) => {
      if (s.tabs.length === 1) {
        const tab = createTab({
          name: SAMPLE_SPEC_NAME,
          language: 'yaml',
          content: SAMPLE_SPEC_YAML,
        })
        return { tabs: [tab], activeId: tab.id }
      }
      const nextTabs = s.tabs.filter((t) => t.id !== id)
      const nextActive =
        s.activeId === id
          ? nextTabs[Math.max(0, s.tabs.findIndex((t) => t.id === id) - 1)]?.id ??
            nextTabs[0].id
          : s.activeId
      return { tabs: nextTabs, activeId: nextActive }
    })
  }, [])

  const closeAllTabs = useCallback(() => {
    const tab = createTab({
      name: SAMPLE_SPEC_NAME,
      language: 'yaml',
      content: SAMPLE_SPEC_YAML,
    })
    setState({ tabs: [tab], activeId: tab.id })
  }, [])

  const closeTabsToRight = useCallback((id: string) => {
    setState((s) => {
      const index = s.tabs.findIndex((t) => t.id === id)
      if (index < 0 || index === s.tabs.length - 1) return s
      const tabs = s.tabs.slice(0, index + 1)
      const activeStillOpen = tabs.some((t) => t.id === s.activeId)
      return { tabs, activeId: activeStillOpen ? s.activeId : id }
    })
  }, [])

  const closeTabsToLeft = useCallback((id: string) => {
    setState((s) => {
      const index = s.tabs.findIndex((t) => t.id === id)
      if (index <= 0) return s
      const tabs = s.tabs.slice(index)
      const activeStillOpen = tabs.some((t) => t.id === s.activeId)
      return { tabs, activeId: activeStillOpen ? s.activeId : id }
    })
  }, [])

  const renameTab = useCallback((id: string, name: string) => {
    setState((s) => ({
      ...s,
      tabs: s.tabs.map((t) =>
        t.id === id ? { ...t, name, dirty: true, updatedAt: Date.now() } : t,
      ),
    }))
  }, [])

  const openFiles = useCallback(
    async (files: FileList | File[]): Promise<{ opened: number; focused: number }> => {
      const list = Array.from(files)
      const loaded: { name: string; content: string }[] = []
      for (const file of list) {
        loaded.push({ name: file.name, content: await file.text() })
      }
      if (!loaded.length) return { opened: 0, focused: 0 }

      let opened = 0
      let focused = 0

      setState((s) => {
        const tabs = [...s.tabs]
        let activeId = s.activeId

        for (const file of loaded) {
          const fileKind = detectSpecKind(file.content, file.name)
          const key = tabKey({ ...file, kind: fileKind })
          const existing = tabs.find((t) => tabKey(t) === key)
          if (existing) {
            activeId = existing.id
            focused += 1
            continue
          }
          const tab = createTab({
            name: file.name,
            language: inferLanguage(file.name),
            content: file.content,
            kind: fileKind,
          })
          tabs.push(tab)
          activeId = tab.id
          opened += 1
        }

        return { tabs, activeId }
      })

      return { opened, focused }
    },
    [],
  )

  const openFromHistory = useCallback(
    (
      name: string,
      content: string,
      kind: SpecKind = 'frontend',
      pinnedKind = false,
    ): { focused: boolean } => {
      const key = tabKey({ name, content, kind })
      const alreadyOpen = tabs.find((t) => tabKey(t) === key)

      if (alreadyOpen) {
        setState((s) => ({ ...s, activeId: alreadyOpen.id }))
        return { focused: true }
      }

      const tab = createTab({ name, language: 'yaml', content, kind, pinnedKind })
      setState((s) => ({ tabs: [...s.tabs, tab], activeId: tab.id }))
      return { focused: false }
    },
    [tabs],
  )

  const exportActive = useCallback(() => {
    if (!activeTab) return
    downloadFile(
      activeTab.name || `spec.${extensionFor(activeTab.language)}`,
      activeTab.content,
      mimeFor(activeTab.language),
    )
    setState((s) => ({
      ...s,
      tabs: s.tabs.map((t) =>
        t.id === s.activeId ? { ...t, dirty: false } : t,
      ),
    }))
  }, [activeTab])

  const markClean = useCallback(() => {
    setState((s) => ({
      ...s,
      tabs: s.tabs.map((t) =>
        t.id === s.activeId ? { ...t, dirty: false } : t,
      ),
    }))
  }, [])

  const setLanguage = useCallback((language: SpecLanguage, content: string) => {
    setState((s) => ({
      ...s,
      tabs: s.tabs.map((t) =>
        t.id === s.activeId
          ? {
              ...t,
              language,
              content,
              name: withMatchingExtension(t.name, language),
              dirty: true,
              updatedAt: Date.now(),
            }
          : t,
      ),
    }))
  }, [])

  return {
    tabs,
    activeId,
    activeTab,
    setActiveId,
    updateActiveContent,
    updateActiveMeta,
    newTab,
    closeTab,
    closeAllTabs,
    closeTabsToRight,
    closeTabsToLeft,
    renameTab,
    openFiles,
    openFromHistory,
    exportActive,
    markClean,
    setLanguage,
  }
}
