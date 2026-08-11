export type OperationIdLocation = {
  lineNumber: number
  columnStart: number
  columnEnd: number
}

/** What an endpoint's jump button knows about the operation it points at. */
export type OperationTarget = {
  operationId?: string | null
  path?: string | null
  method?: string | null
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function locate(line: string, index: number, needle: string): OperationIdLocation {
  const at = line.indexOf(needle)
  return {
    lineNumber: index + 1,
    columnStart: at >= 0 ? at + 1 : 1,
    columnEnd: at >= 0 ? at + needle.length + 1 : line.length + 1,
  }
}

/** Find the line of an operationId in YAML or JSON source. */
export function findOperationIdLocation(
  content: string,
  operationId: string,
  language: 'yaml' | 'json',
): OperationIdLocation | null {
  const lines = content.split(/\r?\n/)
  const escaped = escapeRegExp(operationId)

  const patterns =
    language === 'json'
      ? [
          new RegExp(`"operationId"\\s*:\\s*"${escaped}"`),
          new RegExp(`'operationId'\\s*:\\s*'${escaped}'`),
        ]
      : [
          new RegExp(`^\\s*operationId\\s*:\\s*["']?${escaped}["']?\\s*$`),
          new RegExp(`"operationId"\\s*:\\s*"${escaped}"`),
        ]

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    for (const pattern of patterns) {
      if (pattern.test(line)) return locate(line, i, operationId)
    }
  }

  return null
}

/**
 * Fallback for operations without an operationId: land on the method under the
 * path, or on the path itself.
 */
export function findPathLocation(
  content: string,
  path: string,
  method?: string | null,
): OperationIdLocation | null {
  const lines = content.split(/\r?\n/)
  const escaped = escapeRegExp(path)
  const pathPattern = new RegExp(`^\\s*["']?${escaped}["']?\\s*:`)

  for (let i = 0; i < lines.length; i += 1) {
    if (!pathPattern.test(lines[i])) continue
    if (!method) return locate(lines[i], i, path)

    const methodPattern = new RegExp(`^\\s*["']?${escapeRegExp(method)}["']?\\s*:`, 'i')
    // Stop at the next path entry so a method is not matched in a later block.
    for (let j = i + 1; j < lines.length; j += 1) {
      const line = lines[j]
      if (!line.trim()) continue
      if (methodPattern.test(line)) return locate(line, j, method)
      if (/^\s*["']?\//.test(line)) break
    }
    return locate(lines[i], i, path)
  }

  return null
}

export function findOperationLocation(
  content: string,
  target: OperationTarget,
  language: 'yaml' | 'json',
): OperationIdLocation | null {
  if (target.operationId) {
    const byId = findOperationIdLocation(content, target.operationId, language)
    if (byId) return byId
  }
  return target.path ? findPathLocation(content, target.path, target.method) : null
}
