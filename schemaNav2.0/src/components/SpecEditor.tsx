import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import type { editor as MonacoEditor } from 'monaco-editor'
import type { SpecLanguage } from '../types'
import { findOperationLocation, type OperationTarget } from '../lib/operation-nav'
import styles from './SpecEditor.module.css'

export type SpecEditorHandle = {
  revealOperation: (target: OperationTarget) => boolean
}

type Props = {
  value: string
  language: SpecLanguage
  editorTheme: 'light' | 'dark'
  expanded: boolean
  onChange: (value: string) => void
  onToggleEditorTheme: () => void
  onToggleExpand: () => void
}

export const SpecEditor = forwardRef<SpecEditorHandle, Props>(
  function SpecEditor(
    {
      value,
      language,
      editorTheme,
      expanded,
      onChange,
      onToggleEditorTheme,
      onToggleExpand,
    },
    ref,
  ) {
    const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null)
    const valueRef = useRef(value)
    const languageRef = useRef(language)

    useEffect(() => {
      valueRef.current = value
    }, [value])

    useEffect(() => {
      languageRef.current = language
    }, [language])

    useImperativeHandle(ref, () => ({
      revealOperation(target: OperationTarget) {
        const editor = editorRef.current
        if (!editor) return false

        const loc = findOperationLocation(
          valueRef.current,
          target,
          languageRef.current,
        )
        if (!loc) return false

        const range = {
          startLineNumber: loc.lineNumber,
          startColumn: loc.columnStart,
          endLineNumber: loc.lineNumber,
          endColumn: loc.columnEnd,
        }

        editor.revealLineInCenter(loc.lineNumber)
        editor.setSelection(range)
        editor.focus()
        return true
      },
    }))

    const handleMount: OnMount = (editor) => {
      editorRef.current = editor
    }

    return (
      <div className={styles.wrap} data-editor-theme={editorTheme}>
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={onToggleExpand}
            title={expanded ? 'Restore split view' : 'Expand editor'}
            aria-label={expanded ? 'Restore split view' : 'Expand editor'}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              {expanded ? (
                <path
                  d="M9.5 2.5v4h4M6.5 13.5v-4h-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <path
                  d="M10 2.5h3.5V6M6 13.5H2.5V10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          </button>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={onToggleEditorTheme}
            title="Toggle editor theme"
            aria-label="Toggle editor theme"
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <circle
                cx="8"
                cy="8"
                r="3"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              <path
                d="M8 1v1.6M8 13.4V15M1 8h1.6M13.4 8H15M3.05 3.05l1.13 1.13M11.82 11.82l1.13 1.13M12.95 3.05l-1.13 1.13M4.18 11.82l-1.13 1.13"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <Editor
          height="100%"
          language={language === 'json' ? 'json' : 'yaml'}
          theme={editorTheme === 'dark' ? 'vs-dark' : 'light'}
          value={value}
          onChange={(next) => onChange(next ?? '')}
          onMount={handleMount}
          options={{
            fontSize: 13,
            minimap: { enabled: false },
            wordWrap: 'on',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            renderWhitespace: 'selection',
            padding: { top: 8 },
          }}
        />
      </div>
    )
  },
)
