import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const root = process.cwd()
const envPath = resolve(root, '.env.local')
const projectUrl = 'https://gradbvpxnsgsnzvzxfqh.supabase.co'
const keyName = 'VRAL_SUPABASE_PUBLISHABLE_KEY'

function readEnvValue(content, name) {
  const line = content.split(/\r?\n/).find((entry) => entry.trim().startsWith(`${name}=`))
  return line ? line.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '') : ''
}

function isPublishableKey(value) {
  return /^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(value) && !value.includes('REEMPLAZAR')
}

let existing = ''
try { existing = await readFile(envPath, 'utf8') } catch { /* first release build */ }
let key = readEnvValue(existing, keyName)

console.log('\nVRChat Asset Library · Preparación de Proyecto Enlace')
console.log('Este asistente se ejecuta SOLO en el equipo que prepara la versión distribuible.')
console.log('Los usuarios finales no tendrán que introducir URL ni claves.\n')

if (!isPublishableKey(key)) {
  const rl = createInterface({ input: stdin, output: stdout })
  try {
    console.log('Abre Supabase → Project Settings → API Keys y copia la clave Publishable (sb_publishable_...).')
    console.log('No introduzcas una clave sb_secret_ ni service_role.\n')
    key = (await rl.question('Pega aquí la clave pública Publishable: ')).trim()
  } finally {
    rl.close()
  }
}

if (!isPublishableKey(key)) {
  console.error('\n[ERROR] La clave debe comenzar por sb_publishable_ y tener un formato válido.')
  process.exit(1)
}

// Preserve other local environment settings (for example Gemini or local tooling keys).
const lines = existing ? existing.split(/\r?\n/) : []
function upsertEnv(name, value) {
  const index = lines.findIndex((entry) => entry.trim().startsWith(`${name}=`))
  const nextLine = `${name}=${value}`
  if (index >= 0) lines[index] = nextLine
  else lines.push(nextLine)
}
if (!lines.some((line) => line.startsWith('# Proyecto Enlace'))) {
  lines.push('# Proyecto Enlace: valores públicos usados para compilar la aplicación distribuible.')
}
upsertEnv('VRAL_SUPABASE_URL', projectUrl)
upsertEnv(keyName, key)
const output = `${lines.filter((line, index) => index < lines.length - 1 || line.trim()).join('\n').trimEnd()}\n`

await writeFile(envPath, output, { encoding: 'utf8', mode: 0o600 })
console.log('\n[OK] Configuración local guardada en .env.local.')
console.log('[OK] La URL y la clave pública se incluirán en la compilación de escritorio.')
console.log('[OK] .env.local está excluido del ZIP fuente y del control de versiones.')
