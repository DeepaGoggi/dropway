import { chromium,devices } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'

const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',woff2:'font/woff2'}
const server=createServer(async (req,res)=>{
  const name=req.url==='/'?'index.html':req.url.slice(1)
  if(!/^[a-z]+\.[a-z0-9]+$/.test(name)) return res.writeHead(404).end()
  try {res.writeHead(200,{'Content-Type':types[name.split('.')[1]]}).end(await readFile('docs/'+name))}
  catch {res.end()}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const url=process.env.TEST_URL || 'http://127.0.0.1:'+server.address().port+'/'
await mkdir('.tmp',{recursive:true})
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH})
try {
  const a=await browser.newPage({viewport:{width:1440,height:930}})
  const b=await browser.newPage({...devices['iPhone 13'],defaultBrowserType:undefined,deviceScaleFactor:1})
  for(const p of [a,b]){
    p.setDefaultTimeout(24000)
    p.on('pageerror',err=>console.error('Page error',err))
    p.on('console',m=>{if(m.type()==='error')console.log('browser:',m.text().slice(0,200))})
  }
  await a.goto(url)
  await a.waitForSelector('#presence.online')
  await a.screenshot({path:'.tmp/desktop.png',fullPage:true})
  const code=(await a.innerText('#code')).replace(' ','')
  await a.click('#qr')
  await a.waitForSelector('dialog img')
  await b.goto(url+'#'+code)
  await a.getByRole('button',{name:'Accept',exact:true}).click()
  await b.getByText(/Connected to/).waitFor()
  console.log('Paired via QR link')
  await a.click('#leave')
  await b.waitForSelector('#join')
  await b.screenshot({path:'.tmp/mobile.png',fullPage:true})
  await a.fill('#target',await b.innerText('#code'))
  await a.click('#connect')
  await b.getByRole('button',{name:'Accept',exact:true}).click()
  await a.getByText(/Connected to/).waitFor()
  console.log('Paired via code')
  const payload=randomBytes(2*1024*1024+77)
  const text='Hello from PC 👋\nनमस्ते'
  await a.click('#text')
  await a.fill('textarea',text)
  await b.setInputFiles('#picker',[{name:'sample.apk',mimeType:'application/octet-stream',buffer:payload},{name:'empty.txt',mimeType:'text/plain',buffer:Buffer.alloc(0)}])
  await a.click('#message button')
  await b.locator('.file-name',{hasText:'Hello from PC'}).waitFor()
  await b.locator('.info',{hasText:'Hello from PC'}).click()
  assert.equal(await b.locator('pre').textContent(),text)
  await b.click('#close')
  await a.locator('.item:has-text("empty.txt") small:has-text("Received")').waitFor()
  const download=a.waitForEvent('download')
  await a.locator('.item:has-text("sample.apk") [aria-label="Download"]').click()
  assert.deepEqual(Buffer.compare(await readFile(await (await download).path()),payload),0)
  console.log('Passed bidirectional text, multi-file, zero-byte and binary comparison')
  if(await a.locator('#folder').innerText()==='Choose folder'){
    await a.evaluate(()=>{window.showDirectoryPicker=()=>navigator.storage.getDirectory()})
    await a.click('#folder')
    await a.getByText('Manage').waitFor()
    const file={name:'image.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')}
    await b.setInputFiles('#picker',[file,file])
    await a.locator('small:has-text("Saved")').nth(1).waitFor()
    const sizes=await a.evaluate(async()=>{const dir=await navigator.storage.getDirectory();const sizes=[];for await (const h of dir.values()) sizes.push((await h.getFile()).size);return sizes})
    assert.deepEqual(sizes,[file.buffer.length,file.buffer.length])
    console.log('Passed writes to browser test directory with duplicate filenames')
  }
  await a.screenshot({path:'.tmp/sent.png',fullPage:true})
} catch(e){
  for (const [i,c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({path:'.tmp/fail'+i+'.png',fullPage:true})
  throw e
} finally {
  await browser.close()
  server.close()
}
