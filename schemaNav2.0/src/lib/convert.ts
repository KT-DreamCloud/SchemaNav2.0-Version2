import { load, dump } from 'js-yaml'
import type { SpecLanguage } from '../types'

export type ConvertResult =
  | { ok: true; content: string; language: SpecLanguage }
  | { ok: false; error: string }

export function parseDocument(content: string, language: SpecLanguage): unknown {
  if (language === 'json') {
    return JSON.parse(content)
  }
  return load(content)
}

export function toYaml(content: string, from: SpecLanguage): ConvertResult {
  try {
    const doc = parseDocument(content, from)
    const next = dump(doc, {
      lineWidth: 100,
      noRefs: true,
      sortKeys: false,
    })
    return { ok: true, content: next, language: 'yaml' }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export function toJson(content: string, from: SpecLanguage): ConvertResult {
  try {
    const doc = parseDocument(content, from)
    const next = JSON.stringify(doc, null, 2) + '\n'
    return { ok: true, content: next, language: 'json' }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export function formatDocument(content: string, language: SpecLanguage): ConvertResult {
  if (language === 'json') {
    return toJson(content, 'json')
  }
  return toYaml(content, 'yaml')
}

export function withMatchingExtension(name: string, language: SpecLanguage): string {
  const base = name.replace(/\.(ya?ml|json)$/i, '')
  return `${base}.${language === 'json' ? 'json' : 'yaml'}`
}
