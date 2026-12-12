import { build } from 'esbuild'
import { readFile,writeFile } from 'node:fs/promises'

await build({
 entryPoints:['src/main.tsx'], bundle:true, minify:true, outfile:'docs/reader.js',
 target:'es2020', charset:'utf8', format:'iife', jsx:'automatic', legalComments:'none',
 define:{'process.env.NODE_ENV':'"production"'}
})
const licenses=await Promise.all(['react','react-dom','scheduler','lucide-react'].map(async name=>name+'\n\n'+await readFile('node_modules/'+name+'/LICENSE','utf8')))
await writeFile('docs/credits.txt',licenses.join('\n\n'))
