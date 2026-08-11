import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  loadYamlHistory,
  removeYamlHistoryEntry,
  saveYamlHistory,
  setYamlHistoryKind,
  upsertYamlHistory,
} from '../lib/history'
import type { SpecKind, SpecTab, YamlHistoryEntry } from '../types'

const RECORD_DEBOUNCE_MS = 800

export function useYamlHistory(activeTab: SpecTab | undefined) {
  const [history, setHistory] = useState<YamlHistoryEntry[]>(() => loadYamlHistory())
  const lastRecorded = useRef<string | null>(null)

  useEffect(() => {
    saveYamlHistory(history)
  }, [history])

  const recordView = useCallback(
    (name: string, content: string, kind: SpecKind = 'frontend') => {
      setHistory((prev) => upsertYamlHistory(prev, name, content, kind))
    },
    [],
  )

  // Record YAML tabs when viewed / content settles
  useEffect(() => {
    if (!activeTab || activeTab.language !== 'yaml') return
    if (!activeTab.content.trim()) return

    const handle = window.setTimeout(() => {
      // Avoid redundant writes for identical fingerprints in quick succession
      const fingerprint = `${activeTab.kind}::${activeTab.name}::${activeTab.content}`
      if (lastRecorded.current === fingerprint) return
      lastRecorded.current = fingerprint
      recordView(activeTab.name, activeTab.content, activeTab.kind)
    }, RECORD_DEBOUNCE_MS)

    return () => window.clearTimeout(handle)
  }, [
    activeTab?.id,
    activeTab?.name,
    activeTab?.language,
    activeTab?.content,
    activeTab?.kind,
    recordView,
  ])

  const frontendHistory = useMemo(
    () => history.filter((e) => (e.kind ?? 'frontend') === 'frontend'),
    [history],
  )
  const csmHistory = useMemo(
    () => history.filter((e) => e.kind === 'csm'),
    [history],
  )

  const removeEntry = useCallback((id: string) => {
    setHistory((prev) => removeYamlHistoryEntry(prev, id))
  }, [])

  const moveEntry = useCallback((id: string, kind: SpecKind) => {
    setHistory((prev) => setYamlHistoryKind(prev, id, kind))
    lastRecorded.current = null
  }, [])

  const clearHistory = useCallback((kind?: SpecKind) => {
    setHistory((prev) =>
      kind ? prev.filter((e) => (e.kind ?? 'frontend') !== kind) : [],
    )
    lastRecorded.current = null
  }, [])

  return {
    history,
    frontendHistory,
    csmHistory,
    recordView,
    removeEntry,
    moveEntry,
    clearHistory,
  }
}
