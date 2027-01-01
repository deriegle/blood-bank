import { load, report } from './catalog.mjs'
import { baseRows, markUnknowns, checkUnknowns } from './unknowns.mjs'

const [mode, flag, ref] = process.argv.slice(2)
if (mode && mode !== 'check') throw new Error('Expected check')
if (flag && (flag !== '--base' || !ref)) throw new Error('Expected --base <trusted Git ref>')
const data = load()
if (mode === 'check') checkUnknowns(markUnknowns(data.rows, baseRows(ref || 'origin/main')))
report(data)
