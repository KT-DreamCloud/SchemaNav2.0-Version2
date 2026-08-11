import { parseDocument } from './convert'
import type { SpecLanguage } from '../types'

export type ValidationResult = {
  ok: boolean
  spec: object | null
  errors: string[]
}

function collectStructuralIssues(root: Record<string, unknown>): string[] {
  const errors: string[] = []
  const version = root.openapi ?? root.swagger

  if (typeof version !== 'string' || !version.trim()) {
    errors.push('Missing or invalid "openapi" / "swagger" version string.')
  }

  if (!root.info || typeof root.info !== 'object' || Array.isArray(root.info)) {
    errors.push('Missing "info" object.')
  } else {
    const info = root.info as Record<string, unknown>
    if (typeof info.title !== 'string') errors.push('info.title is required.')
    if (typeof info.version !== 'string') errors.push('info.version is required.')
  }

  if (root.paths === undefined) {
    errors.push('Missing "paths" object (can be empty {}).')
  } else if (typeof root.paths !== 'object' || Array.isArray(root.paths)) {
    errors.push('"paths" must be an object.')
  }

  return errors
}

export async function validateSpec(
  content: string,
  language: SpecLanguage,
): Promise<ValidationResult> {
  if (!content.trim()) {
    return { ok: false, spec: null, errors: ['Document is empty.'] }
  }

  let parsed: unknown
  try {
    parsed = parseDocument(content, language)
  } catch (err) {
    return {
      ok: false,
      spec: null,
      errors: [err instanceof Error ? err.message : String(err)],
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, spec: null, errors: ['Root value must be an object.'] }
  }

  const root = parsed as Record<string, unknown>
  if (!('openapi' in root) && !('swagger' in root)) {
    return {
      ok: false,
      spec: parsed as object,
      errors: ['Missing "openapi" or "swagger" field.'],
    }
  }

  const errors = collectStructuralIssues(root)
  return {
    ok: errors.length === 0,
    spec: parsed as object,
    errors,
  }
}
