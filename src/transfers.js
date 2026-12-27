const chunk = 16 * 1024
const block = 512 * 1024
const auto = /\.(jpe?g|png|heic|heif|webp|gif|avif|bmp|tiff?|mp4|mov|m4v|mkv|webm|mp3|m4a|wav|ogg|flac|pdf|docx|xlsx|pptx|txt|csv|odt|ods|odp)$/i
const types = {jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',heic:'image/heic',avif:'image/avif',mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm',mp3:'audio/mpeg',m4a:'audio/mp4',wav:'audio/wav',pdf:'application/pdf',txt:'text/plain'}
function clean(name) {
  const safe = name.replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'_').replace(/^[. ]+|[. ]+$/g,'')
  return safe.replace(/^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i,'_$1') || 'file'
}
async function writer(folder, name) {
  const dot = name.lastIndexOf('.')
  for (let n=0;n<10000;n++) {
    const candidate = n ? name.slice(0,dot)+' ('+n+')'+name.slice(dot) : name
    try { await folder.getFileHandle(candidate); continue }
    catch (err) { if (err.name!=='NotFoundError') throw err }
    const handle = await folder.getFileHandle(candidate,{create:true})
    const stream = await handle.createWritable()
    return {handle,stream}
  }
  throw Error('Too many copies')
}

export function transfers(link, ui) {
  const queue=[]
  let incoming, outgoing, timer
  const state = (item,status) => {
    item.status=status
    if(!item.el) ui.add(item)
    else ui.update(item)
  }
  function enqueue(item) {
    if (outgoing===item || queue.includes(item)) return
    item.offset=0
    if (!link.ready()) return state(item,'waiting')
    queue.push(item)
    state(item,'queued')
    next()
  }
  function watchdog() {
    clearTimeout(timer)
    timer=setTimeout(()=>{if(outgoing)link.close()},90000)
  }
  function next() {
    if (outgoing || !link.ready() || !queue.length) return
    const item = outgoing = queue.shift()
    state(item,'active')
    watchdog()
    link.send({type:'begin',name:item.name,size:item.size,text:!!item.text})
  }
  async function pump() {
    const item=outgoing
    if (!item) throw Error('Unexpected acknowledgement')
    watchdog()
    if(item.offset===item.size) {
      link.send({type:'finish'})
      return
    }
    const bytes=await item.blob.slice(item.offset,item.offset+block).arrayBuffer()
    if(item!==outgoing) return
    if(!bytes.byteLength) throw Error('Empty read')
    for(let n=0;n<bytes.byteLength;n+=chunk) link.send(bytes.slice(n,n+chunk))
    item.offset+=bytes.byteLength
    ui.update(item)
    link.send({type:'checkpoint'})
  }
  async function begin(msg) {
    if (incoming || !Number.isSafeInteger(msg.size) || msg.size<0 || typeof msg.name!=='string' || msg.name.length>1024 ||
        (msg.text && msg.size>1024*1024)) throw Error('Invalid offer')
    const item = incoming = {name:clean(msg.name),size:msg.size,text:!!msg.text,sent:false,offset:0,parts:[],chunks:[]}
    state(item,'active')
    const folder=api.folder
    if (!item.text && folder && auto.test(item.name)) {
      try {
        const sink=await writer(folder,item.name)
        if(item!==incoming) return sink.stream.abort()
        Object.assign(item,sink)
      } catch {item.saveFailed=true}
    }
    if (item===incoming) link.send({type:'ack'})
  }
  async function flush(item) {
    const data=new Blob(item.chunks)
    item.chunks=[]
    if(item.stream) await item.stream.write(data)
    else item.parts.push(data)
    ui.update(item)
  }
  async function finish(item) {
    if(item.offset!==item.size || item.chunks.length) throw Error('Incomplete transfer')
    if(item.stream) {
      await item.stream.close()
      item.saved=item.handle.name
      item.blob=await item.handle.getFile()
    } else {
      const ext=item.name.split('.').pop().toLowerCase()
      item.blob=new File(item.parts,item.name,{type:Object.hasOwn(types,ext)?types[ext]:'application/octet-stream'})
      if(item.text) item.value=await item.blob.text()
    }
    item.parts=[]
    if (item!==incoming) return
    incoming=null
    state(item,'done')
    link.send({type:'done'})
    ui.notice(item.text?'Text received.':item.saved?'Saved '+item.saved:'Received '+item.name)
  }
  async function receive(msg) {
    if (msg instanceof ArrayBuffer) {
      if(!incoming || msg.byteLength>chunk || !msg.byteLength || incoming.offset+msg.byteLength>incoming.size || incoming.chunks.length>=block/chunk) throw Error('Invalid chunk')
      incoming.chunks.push(msg)
      incoming.offset+=msg.byteLength
      return
    }
    switch(msg.type) {
      case 'begin': return begin(msg)
      case 'ack': return pump()
      case 'checkpoint': {
        const item=incoming
        if (!item || !item.chunks.length) throw Error('Missing data')
        await flush(item)
        if (item===incoming) link.send({type:'ack'})
        return
      }
      case 'finish': return finish(incoming)
      case 'done':
        if(!outgoing || outgoing.offset!==outgoing.size) throw Error('Unexpected confirmation')
        clearTimeout(timer)
        state(outgoing,'done')
        outgoing=null
        next()
        return
      default: throw Error('Unknown message')
    }
  }
  function interrupt() {
    clearTimeout(timer)
    for (const item of [incoming,outgoing]) {
      if (!item) continue
      item.stream?.abort().catch(()=>{})
      item.parts=[]
      item.chunks=[]
      state(item,'failed')
    }
    for(const item of queue.splice(0)) state(item,'waiting')
    incoming=outgoing=null
  }
  const api={folder:null,enqueue,receive,interrupt,busy:()=>!!(incoming||outgoing),remove(item){
    const i=queue.indexOf(item)
    if(i>=0) queue.splice(i,1)
  }}
  return api
}
