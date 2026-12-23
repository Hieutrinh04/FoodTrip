// The icon package's index re-exports about 4,500 files. Node loads them
// synchronously, which on a slow or virus-scanned disk blocks the process past
// Vite's 60 s module timeout. Import only the icons a component names; the
// components still render the real icons.
const NAMED = /import\s*\{([^}]*)\}\s*from\s*(['"])@phosphor-icons\/react\2/g

export function perIconImports(code) {
  return code.replace(NAMED, (_, names) => names.split(',').map((n) => n.trim()).filter(Boolean).map((spec) => {
    const file = spec.split(/\s+as\s+/)[0].replace(/(.)Icon$/, '$1')
    return `import { ${spec} } from '@phosphor-icons/react/${file}'`
  }).join(';'))
}

export const perIconPlugin = {
  name: 'test-per-icon-imports',
  enforce: 'pre',
  transform(code, id) {
    if (!/\.jsx?(\?|$)/.test(id) || id.includes('node_modules') || !code.includes('@phosphor-icons/react')) return null
    return { code: perIconImports(code), map: null }
  },
}
