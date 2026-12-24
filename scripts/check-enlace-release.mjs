import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const envPath = resolve(process.cwd(), '.env.local')
let content = ''
try { content = await readFile(envPath, 'utf8') } catch { /* GitHub Actions supplies the values through repository secrets. */ }

function read(name) {
  const fromProcess = process.env[name]
  if (typeof fromProcess === 'string' && fromProcess.trim()) return fromProcess.trim()
  const line = content.split(/\r?\n/).find((entry) => entry.trim().startsWith(`${name}=`))
  return line ? line.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '') : ''
}

const url = read('VRAL_SUPABASE_URL') || 'https://gradbvpxnsgsnzvzxfqh.supabase.co'
const key = read('VRAL_SUPABASE_PUBLISHABLE_KEY')
if (url !== 'https://gradbvpxnsgsnzvzxfqh.supabase.co') {
  console.error('[ERROR] La URL de Supabase no coincide con el proyecto configurado para Proyecto Enlace.')
  process.exit(1)
}
if (!/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key) || key.includes('REEMPLAZAR')) {
  console.error('[ERROR] Falta una clave sb_publishable_ válida. En local usa .env.local; en GitHub crea el secreto Actions VRAL_SUPABASE_PUBLISHABLE_KEY. No uses sb_secret_ ni service_role.')
  process.exit(1)
}
console.log('[OK] Configuración pública de Proyecto Enlace validada. La clave no se mostrará.')
