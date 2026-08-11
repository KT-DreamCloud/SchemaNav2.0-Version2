import { useEffect, useState } from 'react'
import type { SpecKind, YamlHistoryEntry } from '../types'
import { formatMsLabel } from '../lib/history'
import { ContextMenu, type ContextMenuItem } from './ContextMenu'
import styles from './HistorySidebar.module.css'

type Props = {
  frontendEntries: YamlHistoryEntry[]
  csmEntries: YamlHistoryEntry[]
  onOpen: (entry: YamlHistoryEntry) => void
  onOpenFiles: () => void
  onRemove: (id: string) => void
  onMove: (id: string, kind: SpecKind) => void
  onClear: (kind: SpecKind) => void
  collapsed: boolean
  onToggle: () => void
}

type SectionConfig = {
  kind: SpecKind
  title: string
  hint: string
  empty: string
  entries: YamlHistoryEntry[]
}

type MenuState = { entry: YamlHistoryEntry; x: number; y: number } | null

function HamburgerIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <path
        d="M2 4h12M2 8h12M2 12h12"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <path
        d="M8 3.25v9.5M3.25 8h9.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path
        d="M4 4l8 8M12 4l-8 8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function HistorySidebar({
  frontendEntries,
  csmEntries,
  onOpen,
  onOpenFiles,
  onRemove,
  onMove,
  onClear,
  collapsed,
  onToggle,
}: Props) {
  const [confirmClear, setConfirmClear] = useState<SpecKind | null>(null)
  const [menu, setMenu] = useState<MenuState>(null)

  useEffect(() => {
    if (!confirmClear) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmClear(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [confirmClear])

  if (collapsed) {
    return (
      <aside className={`${styles.sidebar} ${styles.collapsed}`}>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={onToggle}
          title="Show YAML History"
          aria-label="Show YAML History"
        >
          <HamburgerIcon />
        </button>
        <div className={styles.collapsedLabel}>HISTORY YAML</div>
      </aside>
    )
  }

  const sections: SectionConfig[] = [
    {
      kind: 'frontend',
      title: 'Frontend YAML',
      hint: 'Microservice specs',
      empty: 'Open a frontend YAML and it will appear here.',
      entries: frontendEntries,
    },
    {
      kind: 'csm',
      title: 'CSM YAML',
      hint: 'Backend CSM services',
      empty: 'Open a CSM YAML and it will appear here.',
      entries: csmEntries,
    },
  ]

  const clearTitle =
    confirmClear === 'csm' ? 'Clear all CSM YAML history?' : 'Clear all frontend YAML history?'

  return (
    <aside className={styles.sidebar}>
      <div className={styles.header}>
        <div className={styles.titleBlock}>
          <h2 className={styles.title}>
            YAML <em>History</em>
          </h2>
          <p className={styles.subtitle}>Recently viewed</p>
        </div>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={onToggle}
          title="Close YAML History"
          aria-label="Close YAML History"
        >
          <CloseIcon />
        </button>
      </div>

      {sections.map((section) => (
        <section
          key={section.kind}
          className={`${styles.section} ${
            section.kind === 'csm' ? styles.sectionCsm : styles.sectionFrontend
          }`}
        >
          <div className={styles.sectionHeader}>
            <div className={styles.sectionTitleBlock}>
              <h3 className={styles.sectionTitle}>
                <span className={styles.sectionDot} aria-hidden="true" />
                {section.title}
              </h3>
              <span className={styles.count}>
                {section.entries.length} {section.entries.length === 1 ? 'item' : 'items'}
                {' · '}
                {section.hint}
              </span>
            </div>
            <div className={styles.sectionActions}>
              <button
                type="button"
                className={styles.addBtn}
                onClick={onOpenFiles}
                title="Open YAML files — the section is detected from the spec"
                aria-label="Open YAML files"
              >
                <PlusIcon />
              </button>
              {section.entries.length > 0 && (
                <button
                  type="button"
                  className={styles.clearBtn}
                  onClick={() => setConfirmClear(section.kind)}
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className={styles.list}>
            {section.entries.length === 0 ? (
              <p className={styles.empty}>{section.empty}</p>
            ) : (
              section.entries.map((entry) => {
                const msName = entry.msName ?? entry.name
                const msVersion = entry.msVersion ?? '—'
                const label = formatMsLabel(msName, msVersion)
                return (
                  <div
                    key={entry.id}
                    className={styles.item}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      setMenu({ entry, x: e.clientX, y: e.clientY })
                    }}
                  >
                    <button
                      type="button"
                      className={styles.itemMain}
                      onClick={() => onOpen(entry)}
                      title={`Open ${label}`}
                    >
                      <span className={styles.itemName}>{msName}</span>
                      <span className={styles.badges}>
                        {msVersion && msVersion !== '—' && (
                          <span className={styles.badgeVersion}>{msVersion}</span>
                        )}
                        {entry.oasLabel && (
                          <span className={styles.badgeOas}>{entry.oasLabel}</span>
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={styles.removeBtn}
                      aria-label={`Remove ${label} from history`}
                      onClick={() => onRemove(entry.id)}
                    >
                      ×
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </section>
      ))}

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={
            [
              { label: 'Open', onSelect: () => onOpen(menu.entry) },
              { type: 'separator' },
              (menu.entry.kind ?? 'frontend') === 'csm'
                ? {
                    label: 'Move to Frontend YAML',
                    onSelect: () => onMove(menu.entry.id, 'frontend'),
                  }
                : {
                    label: 'Move to CSM YAML',
                    onSelect: () => onMove(menu.entry.id, 'csm'),
                  },
              {
                label: 'Remove from history',
                onSelect: () => onRemove(menu.entry.id),
                danger: true,
              },
            ] as ContextMenuItem[]
          }
          onClose={() => setMenu(null)}
        />
      )}

      {confirmClear && (
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-history-title"
          onClick={() => setConfirmClear(null)}
        >
          <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
            <h3 className={styles.dialogTitle} id="clear-history-title">
              {clearTitle}
            </h3>
            <p className={styles.dialogBody}>
              Open tabs are not affected. This cannot be undone.
            </p>
            <div className={styles.dialogActions}>
              <button
                type="button"
                className={styles.dialogCancel}
                onClick={() => setConfirmClear(null)}
                autoFocus
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.dialogConfirm}
                onClick={() => {
                  onClear(confirmClear)
                  setConfirmClear(null)
                }}
              >
                Clear all
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
