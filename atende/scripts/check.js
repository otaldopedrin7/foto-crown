import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'

for (const dir of ['public', 'server', 'tests', 'scripts']) {
  for (const entry of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    execFileSync(process.execPath, ['--check', dir + '/' + entry], { stdio: 'inherit' })
  }
}
