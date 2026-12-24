import { afterEach, describe, expect, it } from 'vitest'
import { gzipSync } from 'node:zlib'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { inspectUnityPackage, resolveUnityPackageCompatibleBaseIds } from '../src/main/services/unitypackage-importer'

const temporaryFiles: string[] = []

afterEach(() => {
  for (const file of temporaryFiles.splice(0)) {
    try { fs.rmSync(file, { force: true }) } catch { /* cleanup best-effort */ }
  }
})

function tarMember(name: string, data: string | Buffer): Buffer {
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8')
  const header = Buffer.alloc(512)
  const write = (offset: number, length: number, value: string) => header.write(value.slice(0, length), offset, length, 'utf8')
  write(0, 100, name)
  write(100, 8, '0000644\0')
  write(108, 8, '0000000\0')
  write(116, 8, '0000000\0')
  write(124, 12, `${payload.length.toString(8).padStart(11, '0')}\0`)
  write(136, 12, '00000000000\0')
  header.fill(32, 148, 156)
  header[156] = '0'.charCodeAt(0)
  write(257, 6, 'ustar\0')
  write(263, 2, '00')
  let checksum = 0
  for (const byte of header) checksum += byte
  write(148, 8, `${checksum.toString(8).padStart(6, '0')}\0 `)
  const padding = Buffer.alloc((512 - (payload.length % 512)) % 512)
  return Buffer.concat([header, payload, padding])
}

function createUnityPackage(filePath: string): void {
  const members = [
    tarMember('0123456789abcdef0123456789abcdef/pathname', 'Assets/Example Outfit/Shinano/Dress.prefab'),
    tarMember('0123456789abcdef0123456789abcdef/asset.meta', 'fileFormatVersion: 2\nguid: 0123456789abcdef0123456789abcdef\n'),
    tarMember('fedcba9876543210fedcba9876543210/pathname', 'Assets/Example Outfit/Shinano/Textures/Dress_BaseColor.png'),
    tarMember('fedcba9876543210fedcba9876543210/asset.meta', 'fileFormatVersion: 2\n'),
    tarMember('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/pathname', 'Assets/Example Outfit/README.txt'),
    tarMember('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/asset', 'Requires Poiyomi Toon Shader 9.0')
  ]
  const archive = gzipSync(Buffer.concat([...members, Buffer.alloc(1024)]))
  fs.writeFileSync(filePath, archive)
  temporaryFiles.push(filePath)
}

describe('UnityPackage importer', () => {
  it('inspects UnityPackage pathname records without extracting package content', () => {
    const filePath = path.join(os.tmpdir(), `vral-${Date.now()}.unitypackage`)
    createUnityPackage(filePath)
    const result = inspectUnityPackage(filePath)
    expect(result.preview.fileName).toContain('.unitypackage')
    expect(result.preview.pathCount).toBe(3)
    expect(result.preview.samplePaths).toContain('Assets/Example Outfit/Shinano/Dress.prefab')
    expect(result.preview.extensionCounts.some((item) => item.extension === '.prefab')).toBe(true)
    expect(result.evidenceText).toContain('asset.meta')
    expect(result.evidenceText).toContain('Poiyomi Toon Shader')
  })

  it('links one detected asset to multiple existing and package-created bases', () => {
    const resolved = resolveUnityPackageCompatibleBaseIds({ baseIds: [2, 3, 3, -1], baseCandidateIds: ['base-a', 'base-b'] }, new Map([['base-a', 8], ['base-b', 9]]))
    expect(resolved).toEqual([2, 3, 8, 9])
  })

  it('rejects files that are not valid UnityPackage TAR archives', () => {
    const filePath = path.join(os.tmpdir(), `vral-invalid-${Date.now()}.unitypackage`)
    fs.writeFileSync(filePath, Buffer.from('not a unity package archive'))
    temporaryFiles.push(filePath)
    expect(() => inspectUnityPackage(filePath)).toThrow(/no se pudo abrir|pathname/i)
  })
})
