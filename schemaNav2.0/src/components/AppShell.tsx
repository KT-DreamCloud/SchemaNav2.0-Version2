import { useCallback, useEffect, useRef, useState } from 'react'
import { SpecEditor, type SpecEditorHandle } from './SpecEditor'
import { SpecPreview } from './SpecPreview'
import { SpecTabs } from './SpecTabs'
import { Toolbar } from './Toolbar'
import { ValidationPanel } from './ValidationPanel'
import { HistorySidebar } from './HistorySidebar'
import { formatDocument, toJson, toYaml } from '../lib/convert'
import { extractSpecMeta } from '../lib/history'
import type { OperationTarget } from '../lib/operation-nav'
import { loadTheme, saveTheme } from '../lib/storage'
import { validateSpec } from '../lib/validate'
import { useSpecs } from '../hooks/useSpecs'
import { useYamlHistory } from '../hooks/useYamlHistory'
import styles from './AppShell.module.css'

const SIDEBAR_KEY = 'schemanav2.historySidebarCollapsed'
const EDITOR_THEME_KEY = 'schemanav2.editorTheme'
/** How long the switching overlay stays up, so panes never flash-swap. */
const SWITCH_MS = 700

export function AppShell() {
  const {
    tabs,
    activeId,
    activeTab,
    setActiveId,
    updateActiveContent,
    newTab,
    closeTab,
    closeAllTabs,
    closeTabsToRight,
    closeTabsToLeft,
    renameTab,
    openFiles,
    openFromHistory,
    exportActive,
    setLanguage,
  } = useSpecs()

  const { frontendHistory, csmHistory, removeEntry, moveEntry, clearHistory } =
    useYamlHistory(activeTab)
  const editorRef = useRef<SpecEditorHandle>(null)

  const [theme, setTheme] = useState<'light' | 'dark'>(loadTheme)
  const [status, setStatus] = useState<string | null>(null)
  const [parsing, setParsing] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [valid, setValid] = useState(false)
  const [previewSpec, setPreviewSpec] = useState<object | null>(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem(SIDEBAR_KEY) === '1'
  })
  const [editorTheme, setEditorTheme] = useState<'light' | 'dark'>(() => {
    return localStorage.getItem(EDITOR_THEME_KEY) === 'light' ? 'light' : 'dark'
  })
  const [editorExpanded, setEditorExpanded] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [switchLabel, setSwitchLabel] = useState('YAML')
  const switchTimer = useRef<number | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const flash = (message: string) => {
    setStatus(message)
    window.setTimeout(() => setStatus(null), 3200)
  }

  const pickFiles = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const beginSwitch = useCallback((label?: string) => {
    setSwitchLabel(label?.trim() || 'YAML')
    setSwitching(true)
    if (switchTimer.current) window.clearTimeout(switchTimer.current)
    switchTimer.current = window.setTimeout(() => setSwitching(false), SWITCH_MS)
  }, [])

  useEffect(() => {
    return () => {
      if (switchTimer.current) window.clearTimeout(switchTimer.current)
    }
  }, [])

  const jumpToOperation = useCallback((target: OperationTarget) => {
    const label = target.operationId
      ? `operationId: ${target.operationId}`
      : `${target.method?.toUpperCase() ?? ''} ${target.path ?? ''}`.trim()

    setEditorExpanded(false)
    window.requestAnimationFrame(() => {
      const found = editorRef.current?.revealOperation(target)
      flash(found ? `Jumped to ${label}` : `Not found in document: ${label}`)
    })
  }, [])

  const tabsRef = useRef(tabs)
  useEffect(() => {
    tabsRef.current = tabs
  }, [tabs])

  // Show the overlay when the selected spec changes, never while typing.
  useEffect(() => {
    const tab = tabsRef.current.find((t) => t.id === activeId)
    beginSwitch(
      tab ? extractSpecMeta(tab.content, tab.name, tab.kind).msName : undefined,
    )
  }, [activeId, beginSwitch])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    saveTheme(theme)
  }, [theme])

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, sidebarCollapsed ? '1' : '0')
  }, [sidebarCollapsed])

  useEffect(() => {
    localStorage.setItem(EDITOR_THEME_KEY, editorTheme)
  }, [editorTheme])

  useEffect(() => {
    if (!activeTab) return
    let cancelled = false
    setParsing(true)
    const handle = window.setTimeout(async () => {
      const result = await validateSpec(activeTab.content, activeTab.language)
      if (cancelled) return
      setParsing(false)
      setValid(result.ok)
      setErrors(result.errors)
      if (result.spec) {
        setPreviewSpec(result.spec)
      } else if (!activeTab.content.trim()) {
        setPreviewSpec(null)
      }
    }, 320)

    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [activeTab?.id, activeTab?.content, activeTab?.language])

  if (!activeTab) return null

  const handleToYaml = () => {
    const result = toYaml(activeTab.content, activeTab.language)
    if (!result.ok) {
      flash(result.error)
      return
    }
    setLanguage('yaml', result.content)
    flash('Converted to YAML')
  }

  const handleToJson = () => {
    const result = toJson(activeTab.content, activeTab.language)
    if (!result.ok) {
      flash(result.error)
      return
    }
    setLanguage('json', result.content)
    flash('Converted to JSON')
  }

  const handleFormat = () => {
    const result = formatDocument(activeTab.content, activeTab.language)
    if (!result.ok) {
      flash(result.error)
      return
    }
    updateActiveContent(result.content)
    flash('Formatted')
  }

  return (
    <div className={styles.app}>
      <Toolbar statusMessage={status} />

      <SpecTabs
        tabs={tabs}
        activeId={activeId}
        onSelect={setActiveId}
        onClose={closeTab}
        onRename={renameTab}
        onNew={newTab}
        onCloseAll={() => {
          closeAllTabs()
          flash('Closed all YAML tabs')
        }}
        onCloseToRight={(id) => {
          closeTabsToRight(id)
          flash('Closed tabs to the right')
        }}
        onCloseToLeft={(id) => {
          closeTabsToLeft(id)
          flash('Closed tabs to the left')
        }}
        fileMenu={{
          language: activeTab.language,
          theme,
          onOpen: pickFiles,
          onExport: () => {
            exportActive()
            flash('Downloaded')
          },
          onToYaml: handleToYaml,
          onToJson: handleToJson,
          onFormat: handleFormat,
          onToggleTheme: () =>
            setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
        }}
      />

      <div
        className={`${styles.workspace} ${
          editorExpanded ? styles.workspaceExpanded : ''
        }`}
      >
        <HistorySidebar
          frontendEntries={frontendHistory}
          csmEntries={csmHistory}
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed((c) => !c)}
          onOpen={(entry) => {
            beginSwitch(entry.msName ?? entry.name)
            openFromHistory(
              entry.name,
              entry.content,
              entry.kind ?? 'frontend',
              entry.pinnedKind ?? false,
            )
          }}
          onOpenFiles={pickFiles}
          onRemove={removeEntry}
          onMove={moveEntry}
          onClear={(kind) => {
            clearHistory(kind)
            flash(
              kind === 'csm' ? 'CSM YAML history cleared' : 'Frontend YAML history cleared',
            )
          }}
        />

        <div className={styles.panes}>
          <section className={styles.left}>
            <SpecEditor
              ref={editorRef}
              key={activeTab.id}
              value={activeTab.content}
              language={activeTab.language}
              editorTheme={editorTheme}
              expanded={editorExpanded}
              onChange={updateActiveContent}
              onToggleEditorTheme={() =>
                setEditorTheme((t) => (t === 'dark' ? 'light' : 'dark'))
              }
              onToggleExpand={() => setEditorExpanded((e) => !e)}
            />
          </section>
          {!editorExpanded && (
            <section className={styles.right}>
              <ValidationPanel ok={valid} errors={errors} parsing={parsing} />
              <div className={styles.previewPane}>
                <SpecPreview
                  spec={previewSpec}
                  onJumpToOperation={jumpToOperation}
                />
              </div>
            </section>
          )}

          <div
            className={`${styles.loader} ${switching ? styles.loaderOn : ''}`}
            aria-hidden={!switching}
          >
            <div className={styles.loaderCard}>
              <span className={styles.spinner} />
              <span className={styles.loaderText}>Loading {switchLabel}…</span>
            </div>
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".yaml,.yml,.json,application/json,text/yaml"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) {
            void openFiles(e.target.files).then(({ opened, focused }) => {
              if (opened && focused) {
                flash(`Opened ${opened}, ${focused} already open`)
              } else if (opened) {
                flash(`Opened ${opened} file${opened === 1 ? '' : 's'}`)
              } else {
                flash('Already open — switched to existing tab')
              }
            })
          }
          e.target.value = ''
        }}
      />
    </div>
  )
}
