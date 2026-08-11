import React, { type ComponentType, type MouseEvent } from 'react'
import type { OperationTarget } from './operation-nav'

export type JumpToOperation = (target: OperationTarget) => void

type ImmutableLike = {
  get?: (key: string) => unknown
  getIn?: (path: string[]) => unknown
}

function asImmutable(value: unknown): ImmutableLike | null {
  if (!value || typeof value !== 'object') return null
  const candidate = value as ImmutableLike
  return typeof candidate.get === 'function' ? candidate : null
}

function readString(source: ImmutableLike | null, key: string): string | null {
  const value = source?.get?.(key)
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function readNested(
  source: ImmutableLike | null,
  path: string[],
): string | null {
  const value = source?.getIn?.(path)
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/**
 * Swagger UI 5 hands OperationSummary an `operationProps` map; older shapes used
 * `operation`. Both are read so the button survives either.
 */
function readTarget(props: Record<string, unknown>): OperationTarget | null {
  const source =
    asImmutable(props.operationProps) ?? asImmutable(props.operation)
  if (!source) return null

  const operationId =
    readString(source, 'operationId') ??
    readNested(source, ['op', 'operationId']) ??
    readString(source, 'originalOperationId') ??
    readNested(source, ['op', '__originalOperationId'])
  const path = readString(source, 'path')
  const method = readString(source, 'method')

  if (!operationId && !path) return null
  return { operationId, path, method }
}

function jumpIcon() {
  return React.createElement(
    'svg',
    { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
    React.createElement('path', {
      d: 'M6 3H3.5A1.5 1.5 0 0 0 2 4.5v8A1.5 1.5 0 0 0 3.5 14h8a1.5 1.5 0 0 0 1.5-1.5V10M10 2h4v4M7 9l7-7',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.4,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
  )
}

/**
 * Swagger UI plugin: adds a button at the end of each operation row that jumps
 * the YAML editor to that endpoint's operationId.
 */
export function createOperationIdPointerPlugin(onJump: JumpToOperation) {
  return function OperationIdPointerPlugin() {
    return {
      wrapComponents: {
        OperationSummary:
          (Original: ComponentType<Record<string, unknown>>) =>
          function OperationSummaryWithPointer(props: Record<string, unknown>) {
            const target = readTarget(props)
            const label = target?.operationId
              ? `Go to operationId: ${target.operationId}`
              : `Go to ${target?.method?.toUpperCase() ?? ''} ${target?.path ?? ''}`.trim()

            return React.createElement(
              'div',
              { className: 'sn-op-summary' },
              React.createElement(Original, props),
              target
                ? React.createElement(
                    'button',
                    {
                      type: 'button',
                      className: 'sn-jump-op-btn',
                      title: label,
                      'aria-label': label,
                      onClick: (e: MouseEvent) => {
                        e.preventDefault()
                        e.stopPropagation()
                        onJump(target)
                      },
                    },
                    jumpIcon(),
                  )
                : null,
            )
          },
      },
    }
  }
}
