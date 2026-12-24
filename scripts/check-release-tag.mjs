import { readFile } from 'node:fs/promises'

const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const tag = process.env.GITHUB_REF_NAME || ''
const expected = `v${packageJson.version}`

if (!/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(tag)) {
  console.error(`[ERROR] Etiqueta inválida: ${tag || '(vacía)'}. Usa el formato v${packageJson.version}.`)
  process.exit(1)
}
if (tag !== expected) {
  console.error(`[ERROR] La etiqueta ${tag} no coincide con package.json (${expected}). Actualiza la versión antes de publicar.`)
  process.exit(1)
}
console.log(`[OK] La etiqueta ${tag} coincide con package.json.`)
