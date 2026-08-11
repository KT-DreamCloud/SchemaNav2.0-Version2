import { useState } from 'react'
import type { SpecTab } from '../types'
import { extractSpecMeta } from '../lib/history'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'
import styles from './SpecTabs.module.css'

export type FileMenuActions = {
  language: 'yaml' | 'json'
  theme: 'light' | 'dark'
  onOpen: () => void
  onExport: () => void
  onToYaml: () => void
  onToJson: () => void
  onFormat: () => void
  onToggleTheme: () => void
}

type Props = {
  tabs: SpecTab[]
  activeId: string
  onSelect: (id: string) => void
  onClose: (id: string) => void
  onRename: (id: string, name: string) => void
  onNew: () => void
  onCloseAll: () => void
  onCloseToRight: (id: string) => void
  onCloseToLeft: (id: string) => void
  fileMenu: FileMenuActions
}

type MenuState =
  | { kind: 'tab'; tabId: string; x: number; y: number }
  | { kind: 'strip'; x: number; y: number }
  | null

function tabLabel(tab: SpecTab): {
  msName: string
  msVersion: string | null
  fileName: string
  full: string
} {
  const meta = extractSpecMeta(tab.content, tab.name, tab.kind)
  const msName = meta.msName || 'Untitled API'
  const msVersion = meta.msVersion && meta.msVersion !== '—' ? meta.msVersion : null
  const section = tab.kind === 'csm' ? 'CSM' : 'Frontend'
  return {
    msName,
    msVersion,
    fileName: tab.name,
    full: `${msName}${msVersion ? ` ${msVersion}` : ''} · ${tab.name} · ${section}`,
  }
}

export function SpecTabs({
  tabs,
  activeId,
  onSelect,
  onClose,
  onRename,
  onNew,
  onCloseAll,
  onCloseToRight,
  onCloseToLeft,
  fileMenu,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [menu, setMenu] = useState<MenuState>(null)

  const startRename = (tab: SpecTab) => {
    setEditingId(tab.id)
    setDraft(tab.name)
  }

  const commitRename = () => {
    if (editingId && draft.trim()) {
      onRename(editingId, draft.trim())
    }
    setEditingId(null)
  }

  const buildTabMenu = (tabId: string): ContextMenuItem[] => {
    const index = tabs.findIndex((t) => t.id === tabId)
    const tab = tabs[index]
    const hasRight = index >= 0 && index < tabs.length - 1
    const hasLeft = index > 0

    return [
      { label: 'Rename file…', onSelect: () => tab && startRename(tab) },
      { type: 'separator' },
      { label: 'Close this YAML', onSelect: () => onClose(tabId) },
      {
        label: 'Close to the Left',
        onSelect: () => onCloseToLeft(tabId),
        disabled: !hasLeft,
      },
      {
        label: 'Close to the Right',
        onSelect: () => onCloseToRight(tabId),
        disabled: !hasRight,
      },
      { label: 'Close All YAML', onSelect: onCloseAll, danger: true },
    ]
  }

  const buildStripMenu = (): ContextMenuItem[] => [
    { label: 'New YAML', onSelect: onNew },
    { label: 'Open YAML…', onSelect: fileMenu.onOpen },
    { label: 'Save / Export', onSelect: fileMenu.onExport },
    { type: 'separator' },
    {
      label: 'Convert to YAML',
      onSelect: fileMenu.onToYaml,
      disabled: fileMenu.language === 'yaml',
    },
    {
      label: 'Convert to JSON',
      onSelect: fileMenu.onToJson,
      disabled: fileMenu.language === 'json',
    },
    { label: 'Format document', onSelect: fileMenu.onFormat },
    { type: 'separator' },
    {
      label: fileMenu.theme === 'dark' ? 'Light appearance' : 'Dark appearance',
      onSelect: fileMenu.onToggleTheme,
    },
    { label: 'Close All YAML', onSelect: onCloseAll, danger: true },
  ]

  return (
    <div
      className={styles.strip}
      onContextMenu={(e) => {
        e.preventDefault()
        setMenu({ kind: 'strip', x: e.clientX, y: e.clientY })
      }}
    >
      <div className={styles.tabs}>
        {tabs.map((tab) => {
          const active = tab.id === activeId
          const label = tabLabel(tab)
          return (
            <div
              key={tab.id}
              className={`${styles.tab} ${active ? styles.active : ''}`}
              onClick={() => onSelect(tab.id)}
              onDoubleClick={() => startRename(tab)}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onSelect(tab.id)
                setMenu({ kind: 'tab', tabId: tab.id, x: e.clientX, y: e.clientY })
              }}
              title={`${label.full} — right-click for options`}
            >
              {editingId === tab.id ? (
                <input
                  className={styles.rename}
                  value={draft}
                  autoFocus
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename()
                    if (e.key === 'Escape') setEditingId(null)
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <span className={styles.label}>
                  {tab.dirty ? '• ' : ''}
                  {tab.kind === 'csm' && <span className={styles.kindTag}>CSM</span>}
                  <span className={styles.msName}>{label.msName}</span>
                  {label.msVersion && (
                    <span className={styles.msVersion}>{label.msVersion}</span>
                  )}
                </span>
              )}
              <button
                type="button"
                className={styles.close}
                aria-label={`Close ${label.full}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onClose(tab.id)
                }}
              >
                ×
              </button>
            </div>
          )
        })}
      </div>
      <button type="button" className={styles.add} onClick={onNew} title="New tab">
        +
      </button>

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menu.kind === 'tab' ? buildTabMenu(menu.tabId) : buildStripMenu()}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  )
}
