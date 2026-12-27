import { build } from 'esbuild'
import { copyFileSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'

const { metafile } = await build({
  entryPoints: ['src/app.js'], bundle: true, minify: true, target: 'es2020',
  outfile: 'docs/app.js', metafile: true, legalComments: 'inline'
})
for (const font of ['inter','manrope']) {
  copyFileSync('node_modules/@fontsource-variable/'+font+'/files/'+font+'-latin-wght-normal.woff2','docs/'+font+'.woff2')
}
const deps = new Set(['@fontsource-variable/manrope','@fontsource-variable/inter'])
for (const path of Object.keys(metafile.inputs)) {
  const name = path.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]
  if (name) deps.add(name)
}
let licenses = ''
for (const dep of deps) {
  const dir = 'node_modules/'+dep+'/'
  const license = readdirSync(dir).find(n=>/^licen[sc]e(\..+)?$/i.test(n))
  if (license) licenses += dep+'\n\n'+readFileSync(dir+license,'utf8')+'\n\n'
  else console.warn('Missing license', dep)
}
writeFileSync('docs/credits.txt', licenses)
