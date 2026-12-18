import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const versions = new Set()
for (const file of readdirSync('supabase/migrations').sort()) {
  const version = file.match(/^(\d{14})_[a-z0-9_]+\.sql$/)?.[1]
  assert(version && !versions.has(version), 'Invalid or duplicate migration ' + file)
  assert(readFileSync('supabase/migrations/' + file,'utf8').trim(), 'Empty migration ' + file)
  versions.add(version)
}
assert(versions.size >= 10)
console.log(versions.size, 'migration files validated')
for (const [slug, src] of Object.entries({'meta-ads':'meta','creative-analysis':'ai',operations:'operations'})) {
  const dest = 'supabase/functions/' + slug
  mkdirSync(dest, {recursive:true})
  const files = readdirSync(src).filter(f => /\.(ts|mjs)$/.test(f)).map(f => src + '/' + f)
  if (slug === 'operations') files.push('engine.mjs','strategy.mjs')
  for (const file of files) {
    const code = readFileSync(file,'utf8').replaceAll('from "../engine.mjs"', 'from "./engine.mjs"').replaceAll('from "../strategy.mjs"', 'from "./strategy.mjs"')
    for (const [,dep] of code.matchAll(/from ["'](\.[^"']+)["']/g)) {
      assert(files.some(f => resolve(dest,f.split('/').pop()) === resolve(dest,dep)), 'Missing import ' + dep)
    }
    writeFileSync(dest + '/' + file.split('/').pop(), code)
  }
  console.log(slug, files)
}
