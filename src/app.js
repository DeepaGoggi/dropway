import QRCode from 'qrcode'
import {createElement, CircleHelp, Monitor, Smartphone, QrCode, Copy, ArrowRight, Files, Type, Plus, Send, ChevronDown, ChevronRight, FolderOpen, ShieldCheck, X, Download, File, FileText, RotateCcw, Images, Film, Eye} from 'lucide'
import {createLink} from './link'
import {transfers} from './transfers'

const $ = selector => document.querySelector(selector)
const node = (tag,text,cls) => {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  if (cls) el.className = cls
  return el
}
const ua = navigator.userAgent
const device = /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' :
  /iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints>1) ? 'iPad' :
  /Windows/.test(ua) ? 'Windows PC' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux PC' : 'This device'
const mobile = ['iPhone','iPad','Android'].includes(device)
const offerGallery = mobile || matchMedia('(pointer: coarse)').matches
$('#device').textContent = device
const icons = {CircleHelp,Monitor:mobile?Smartphone:Monitor,QrCode,Copy,ArrowRight,Files,Type,Plus,Send,ChevronDown,ChevronRight,FolderOpen,ShieldCheck,X}
document.querySelectorAll('[data-i]').forEach(i => i.replaceWith(createElement(icons[i.dataset.i])))
if (offerGallery) {
  $('#drop-title').textContent = 'Share files'
  $('#hint').textContent = 'From your gallery or device storage'
  $('#choose').setAttribute('aria-haspopup','dialog')
}
const fmt = code => code.slice(0,3)+' '+code.slice(3)
let toastTimer
function notice(message) {
  clearTimeout(toastTimer)
  $('#toast').textContent = message
  $('#toast').hidden = !message
  toastTimer = setTimeout(()=> $('#toast').hidden = true, message?.length>45?4800:2400)
}
const modal = $('dialog')
const body = $('#body')
let onDismiss
function dismiss() {
  const callback = onDismiss
  onDismiss = null
  modal.close()
  body.replaceChildren()
  callback?.()
}
$('#close').onclick = dismiss
modal.oncancel = e => {e.preventDefault();dismiss()}
function dialog(title, content, actions=[], cancel, wide=false) {
  if (modal.open) dismiss()
  $('#dialog-title').textContent = title
  modal.setAttribute('aria-label', title)
  modal.classList.toggle('wide',wide)
  body.replaceChildren(...content.map(p=>typeof p==='string'?node('p',p):p))
  $('#actions').replaceChildren()
  onDismiss = cancel
  for (const [label,fn,kind='primary'] of actions) {
    const b = node('button',label,kind)
    b.onclick = () => {onDismiss=null;dismiss();fn?.()}
    $('#actions').append(b)
  }
  modal.showModal()
}
$('#help').onclick = () => dialog('How it works',[
  '1. Open Dropway on both devices. Keep both pages open and your screens awake.',
  '2. Scan the QR code with your phone camera or enter the other device’s code. Check the requesting code before accepting.',
  offerGallery ? '3. Tap Choose files, then Gallery for photos and screenshots, Videos for clips, or Browse files for storage. If your browser only shows folders, try Chrome on Android or Safari on iPhone.' :
    '3. Choose files, paste screenshots, or send text. Tap a transfer to preview supported media or copy text.',
  '4. To save incoming photos and documents automatically, choose a folder in Chrome or Edge on your PC before sending. Other browsers can use Download.',
  'History lasts until you reload or close this tab. Saved files stay on your device. If pairing fails, try the same Wi-Fi.'
],[['Got it']])
async function copy(value) {
  try {await navigator.clipboard.writeText(value);notice('Copied to clipboard.')}
  catch {dialog('Select and copy',[node('pre',value)])}
}
let myCode = ''
$('#copy').onclick = () => copy(myCode)
$('#qr').onclick = async () => {
  const url = location.href.split('#')[0]+'#'+myCode
  const img = node('img')
  img.alt = 'Pairing QR code'
  img.width = 244
  img.src = await QRCode.toDataURL(url,{width:488,margin:2,color:{dark:'#12213d'}})
  dialog('Scan to connect',[img,'Open your phone camera and scan this code. Accept the request here to connect.'],[['Copy link',()=>copy(url)]])
}
function session(title, detail, button='Cancel') {
  $('#join').hidden = !!title
  $('#session').hidden = !title
  $('#session-title').textContent = title||''
  $('#detail').textContent = detail||''
  $('#leave').textContent = button
}
const target = $('#target')
target.oninput = () => {
  const value = target.value.replace(/\D/g,'').slice(0,6)
  target.value = value.length>3 ? fmt(value) : value
}
$('#join').onsubmit = e => {
  e.preventDefault()
  const code = target.value.replace(/\D/g,'')
  if (code.length!==6) return notice('Enter all six digits from the other device.')
  link.dial(code)
}
$('#leave').onclick = () => {
  if (jobs.busy()) dialog('Stop the transfer?',['Unfinished transfers will be interrupted.'],[['Keep sharing',null,'secondary'],['Disconnect',link.close]])
  else link.close()
}
let requestOpen = false
const link = createLink({
  online(online,code) {
    if (code) { myCode = code;$('#code').textContent = fmt(code) }
    $('#presence').classList.toggle('online',online)
    $('#presence').title = online?'Online':'Reconnecting…'
    $('#presence').setAttribute('aria-label',$('#presence').title)
    $('#qr').disabled = $('#copy').disabled = !online
    if (!online && !link.ready()) $('#code').textContent = '··· ···'
  },
  offline(){notice('Unable to reach the pairing service. Check your internet connection. Retrying…')},
  notice,
  waiting(){session('Getting online…','Waiting for the pairing service.')},
  connecting(code){session('Connecting…','Looking for device '+fmt(code)+'.')},
  pending(code){session('Waiting for approval','Accept this request on device '+fmt(code)+'.')},
  ask(code,accept,decline) {
    requestOpen = true
    dialog('Connection request',['Device '+fmt(code)+' wants to connect. Check that this code matches your other screen. Only accept devices you trust.'],[['Decline',decline,'secondary'],['Accept',accept]],decline)
  },
  connected(code) {
    requestOpen = false
    target.value = ''
    session('Connected to '+fmt(code),'Ready to share files and text.','Disconnect')
    notice('Devices connected.')
    resumeQueue()
  },
  end(reason){
    if (requestOpen) {onDismiss=null;dismiss();requestOpen=false}
    session()
    jobs.interrupt()
    notice(reason)
  },
  receive: data=>jobs.receive(data)
})
const items = []
const jobs = transfers(link,{
  add(item) {
    items.unshift(item)
    item.el=node('div',null,'row item')
    $('#list').prepend(item.el)
    update(item)
    filter()
  },update,notice
})
function filter() {
  let visible=0
  const f=$('#filter').value
  for(const item of items) {
    item.el.hidden = f!=='All' && (item.sent?'Sent':'Received')!==f
    if(!item.el.hidden) visible++
  }
  $('#list').hidden=!visible
  $('#empty').hidden=!!visible
  $('#empty h3').textContent=f==='All'?'No transfers yet':'Nothing '+f.toLowerCase()+' yet'
}
$('#filter').onchange=filter
function bytes(n) {
  let unit=0
  while(n>=1024 && unit<4) {n/=1024;unit++}
  return Number(n.toFixed(1))+' '+['B','KB','MB','GB','TB'][unit]
}
function media(item) {
  const ext = item.name.split('.').pop().toLowerCase()
  if (['jpg','jpeg','png','webp','gif','avif','bmp','heic'].includes(ext)) return 'img'
  if (ext==='pdf' && navigator.pdfViewerEnabled && item.blob.type==='application/pdf') return 'iframe'
  if (['mov','mp4','m4v','webm'].includes(ext)) return 'video'
  if (['mp3','m4a','wav','ogg'].includes(ext)) return 'audio'
  if (['txt','md','csv','json','log'].includes(ext) && item.size<2000000) return 'pre'
}
function urlFor(item) {
  return item.url ||= URL.createObjectURL(item.blob)
}
function download(item) {
  const a=node('a')
  a.href=urlFor(item)
  a.download=item.name
  document.body.append(a)
  a.click()
  a.remove()
}
async function preview(item) {
  if (item.text) return dialog('Shared text',[node('pre',item.value)],[['Copy text',()=>copy(item.value)]])
  const kind=media(item)
  const content = node(kind||'p')
  if (!kind) content.textContent = item.saved ? 'Saved as '+item.saved : 'Use Download to open this file on your device.'
  else if(kind==='pre') content.textContent=await item.blob.text()
  else {
    content.title=item.name
    content.controls=true
    content.onerror=()=>content.replaceWith(node('p','Preview unavailable. Download to open this file.'))
    content.src=urlFor(item)
  }
  const actions=[['Download',()=>download(item)]]
  if(mobile && navigator.canShare?.({files:[item.blob]})) actions.unshift(['Share',async()=>{
    try {await navigator.share({files:[item.blob]})} catch(e) {if(e.name!=='AbortError') notice('Sharing unavailable. Use Download.')}
  },'secondary'])
  dialog(item.name,[content],actions,null,!!kind)
}
function update(item) {
  const el=item.el
  const done=item.status==='done'
  const pct=Math.floor(100*item.offset/Math.max(1,item.size))
  if (item.status==='active' && el.querySelector('progress')) {
    el.querySelector('progress').value=pct
    return
  }
  el.replaceChildren()
  if (done && !item.text && media(item)==='img' && item.size<25000000) {
    const img=node('img')
    img.loading='lazy'
    img.alt=''
    img.onerror=()=>img.replaceWith(createElement(File))
    img.src=urlFor(item)
    el.append(img)
  } else el.append(createElement(item.text?FileText:File))
  const info=node(done?'button':'div',null,'info')
  info.append(node('span',item.value?.slice(0,120)||item.saved||item.name,'file-name'))
  const status=done?(item.saved?'Saved':item.sent?'Sent':'Received'):
    item.status==='active'?(item.sent?'Sending…':'Receiving…'):
    item.status==='queued'?'Queued':item.status==='waiting'?'Ready to send':item.error||'Interrupted'
  info.append(node('small',status+' · '+bytes(item.size)+(item.saveFailed?' · Save manually':''),item.status==='failed'?'error':''))
  if (item.status==='active') {
    const progress=node('progress')
    progress.max=100;progress.value=pct
    info.append(progress)
  }
  el.append(info)
  function action(label,icon,fn) {
    const b=node('button')
    b.setAttribute('aria-label',label)
    b.title=label
    b.append(createElement(icon))
    b.onclick=fn
    el.append(b)
  }
  if (done) {
    info.onclick=()=>preview(item)
    info.title=item.saved||'View transfer'
    if(item.text) action('Copy text',Copy,()=>copy(item.value))
    else {
      if(media(item)) action('Preview',Eye,()=>preview(item))
      action('Download',Download,()=>download(item))
    }
  } else if (item.sent && ['failed','waiting'].includes(item.status)) {
    action('Send again',item.status==='failed'?RotateCcw:Send,()=>queue([item]))
    action('Remove',X,()=>remove(item))
  } else if(item.status==='queued') action('Remove from queue',X,()=>remove(item))
}
function remove(item) {
  items.splice(items.indexOf(item),1)
  item.el.remove()
  jobs.remove(item)
  filter()
}
function queue(batch) {
  if(!batch.length) return
  $('#filter').value='All'
  for (const item of batch) jobs.enqueue(item)
  filter()
  $('#list').scrollTop=0
  if (!link.ready()) dialog('Connect to send',[
    'Your selection is ready. Connect your devices, then confirm to send the queued items.'
  ],[['Show QR code',()=>$('#qr').click(),'secondary'],['Enter code',()=>{target.focus();$('#pair').scrollIntoView({block:'center'})}]])
  else if (mobile) $('#transfers').scrollIntoView({behavior:'smooth',block:'nearest'})
}
function addFiles(files) {
  queue(Array.from(files,blob=>({blob,name:blob.name,size:blob.size,sent:true})))
}
const picker=$('#picker')
const photos=$('#photos')
const videos=$('#videos')
for (const input of [picker,photos,videos]) {
  input.onchange=()=>{
    addFiles(input.files)
    input.value=''
  }
}
function sourceButton(input,icon,title,description) {
  const button=node('button',null,'source')
  const label=node('span',title)
  label.append(node('small',description))
  button.append(createElement(icon),label,createElement(ChevronRight))
  button.onclick=()=>{
    dismiss()
    input.click()
  }
  return button
}
$('#drop').onclick=()=>{
  if (!offerGallery) return picker.click()
  dialog('Choose files',[
    sourceButton(photos,Images,'Gallery','Photos and screenshots'),
    sourceButton(videos,Film,'Videos','Clips and screen recordings'),
    sourceButton(picker,FolderOpen,'Browse files',device==='Android'?'Device storage or SD card':'Documents and other files')
  ])
}
document.addEventListener('dragover', e=>{e.preventDefault();$('#drop').classList.add('drag')})
document.addEventListener('dragleave', e=>{if(!e.relatedTarget)$('#drop').classList.remove('drag')})
document.addEventListener('drop',e=>{
  e.preventDefault()
  $('#drop').classList.remove('drag')
  if(!modal.open) addFiles(e.dataTransfer.files)
})
const textarea=$('textarea')
function mode(text) {
  $('#message').hidden=!text
  $('#drop').hidden=text
  $('#files').setAttribute('aria-pressed',String(!text))
  $('#text').setAttribute('aria-pressed',String(text))
  if(text) textarea.focus()
}
$('#files').onclick=()=>mode(false)
$('#text').onclick=()=>mode(true)
textarea.oninput=()=>$('#length').textContent=textarea.value.length.toLocaleString()+' characters'
document.addEventListener('paste',e=>{
  if(modal.open || e.target===target) return
  if(e.clipboardData.files.length) {e.preventDefault();addFiles(e.clipboardData.files)}
  else if(e.target!==textarea && e.clipboardData.getData('text/plain')) {
    e.preventDefault()
    mode(true)
    textarea.setRangeText(e.clipboardData.getData('text/plain').slice(0,250000-textarea.value.length),textarea.selectionStart,textarea.selectionEnd,'end')
    textarea.oninput()
  }
})
$('#message').onsubmit=e=>{
  e.preventDefault()
  const value=textarea.value
  if (!value.trim()) return notice('Enter some text to share.')
  const blob=new Blob([value])
  queue([{blob,value,text:true,name:'Shared text',size:blob.size,sent:true}])
  textarea.value='';textarea.oninput()
}
async function pick() {
  try {
    const dir=await window.showDirectoryPicker({id:'dropway',mode:'readwrite'})
    jobs.folder=dir
    $('#destination').textContent=dir.name||'Auto-save on'
    $('#folder').firstChild.textContent='Manage'
    notice('Auto-save is on for this tab. Apps and scripts stay manual.')
  } catch(e) {if(e.name!=='AbortError')notice('Folder unavailable. Choose a writable folder in Chrome or Edge.')}
}
if(!window.showDirectoryPicker || mobile) {
  $('#destination').textContent='Keep this tab open'
  $('#folder').firstChild.textContent='Learn more'
  $('#folder').onclick=()=>$('#help').click()
} else $('#folder').onclick=()=>{
  if(!jobs.folder) return pick()
  dialog('Auto-save files',['Incoming photos, media and common documents will be saved in “'+jobs.folder.name+'” during this session. Other file types require a manual download.'],[
    ['Turn off',()=>{jobs.folder=null;$('#destination').textContent='Auto-save files';$('#folder').firstChild.textContent='Choose folder'},'secondary'],['Change folder',pick]
  ])
}
function pairFromHash() {
  const code=location.hash.slice(1)
  if (/^\d{6}$/.test(code)) {
    history.replaceState(null,'',location.pathname+location.search)
    if(!link.ready()) link.dial(code)
  }
}
window.addEventListener('hashchange',pairFromHash)
window.addEventListener('beforeunload',e=>{if(jobs.busy()){e.preventDefault();e.returnValue=''}})
if (!window.RTCPeerConnection) dialog('Browser unsupported',['Open Dropway in Safari, Chrome, Edge or Firefox to connect.'])
else { link.start();pairFromHash() }

function confirmQueue() {
  const pending=items.filter(i=>i.status==='waiting').reverse()
  if(pending.length) dialog('Send queued items?',['Send '+pending.length+' item(s) to the connected device?'],[['Later',null,'secondary'],['Send',()=>queue(pending)]])
}
function resumeQueue(){setTimeout(()=>{if(link.ready())confirmQueue()},20)}


