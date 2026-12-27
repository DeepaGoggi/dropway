import { Peer } from 'peerjs'

const prefix = 'dropway-v1-'
const createCode = () => String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000)

export function createLink(ui) {
  let peer, active, retry, startup, target, code
  const ready = () => !!active?.approved && active.conn.open

  function reset(reason, notify = true) {
    const s = active
    if (!s) return
    active = null
    clearTimeout(s.timeout)
    if (notify && s.conn.open) {
      s.conn.send(JSON.stringify({type:'bye'}))
      setTimeout(() => s.conn.close(), 250)
    } else s.conn.close()
    ui.end(reason)
    if (peer.disconnected || peer.destroyed) start()
  }
  function start() {
    clearTimeout(retry)
    clearTimeout(startup)
    const old = peer
    peer = null
    old?.destroy()
    code = createCode()
    ui.online(false)
    const p = peer = new Peer(prefix + code, {secure:true, debug:0})
    function down() {
      if (p !== peer) return
      ui.online(false)
      if (active) return
      clearTimeout(retry)
      retry = setTimeout(start, 3500)
    }
    startup = setTimeout(() => {
      if (peer === p && !p.open && !active) {
        ui.offline()
        start()
      }
    }, 15000)
    p.on('open', () => {
      if (peer !== p) return
      clearTimeout(startup)
      clearTimeout(retry)
      ui.online(true, code)
      if (target) {
        const request = target
        target = null
        dial(request)
      }
    })
    p.on('connection', conn => {
      if (p !== peer || active || !/^dropway-v1-\d{6}$/.test(conn.peer) || conn.serialization !== 'raw') {
        conn.on('open', () => {
          conn.send(JSON.stringify({type:'busy'}))
          setTimeout(() => conn.close(), 250)
        })
        return
      }
      manage(conn, false)
    })
    p.on('error', err => {
      if (p !== peer) return
      if (err.type === 'unavailable-id' && !active) return start()
      if (err.type === 'peer-unavailable') {
        if (active?.outbound && !active.approved) reset('Device unavailable. Check its code and keep both pages open.')
      } else if (p.disconnected || p.destroyed || !p.open) down()
    })
    p.on('disconnected', down)
    p.on('close', down)
  }
  function dial(other) {
    if (active) return
    if (!peer?.open) {
      target = other
      ui.waiting()
      return
    }
    if (other === code) return ui.notice('That’s your own code. Enter the code on the other device.')
    const conn = peer.connect(prefix + other, {serialization:'raw', reliable:true})
    if (conn) manage(conn, true)
  }
  function manage(conn, outbound) {
    const other = conn.peer.slice(prefix.length)
    const s = active = {conn, outbound, approved:false}
    function guard(ms) {
      clearTimeout(s.timeout)
      s.timeout = setTimeout(() => {
        if (active === s) reset('Connection timed out. Try again with both devices on the same Wi-Fi.')
      },ms)
    }
    guard(22000)
    if (outbound) ui.connecting(other)
    function approve() {
      if (active !== s || s.approved) return
      clearTimeout(s.timeout)
      s.approved = true
      if (!outbound) conn.send(JSON.stringify({type:'accept'}))
      ui.connected(other)
    }
    conn.on('open', () => {
      if (s !== active) return conn.close()
      guard(60000)
      if (outbound) ui.pending(other)
      else ui.ask(other, approve, () => { if (active === s) reset('Request declined.') })
    })
    conn.on('close', () => {
      if (s === active) reset(s.approved ? 'Device disconnected.' : 'Connection closed.',false)
    })
    conn.on('error', () => { if (s === active) reset('Connection failed. Try reconnecting.',false) })
    let chain = Promise.resolve()
    conn.on('data', data => {
      chain = chain.then(async () => {
        if (s !== active) return
        if (typeof data === 'string') {
          const packet = JSON.parse(data)
          if (packet.type === 'bye') return reset(s.approved ? 'Device disconnected.' : 'Connection declined or canceled.',false)
          if (packet.type === 'busy') return reset('That device is already paired.',false)
          if (packet.type === 'accept' && outbound) return approve()
          if (s.approved) return ui.receive(packet)
        } else if (s.approved && data instanceof ArrayBuffer) return ui.receive(data)
      }).catch(() => { if (active === s) reset('Transfer interrupted. Please reconnect and try again.') })
    })
  }
  function send(data) {
    if (!ready()) throw Error('Disconnected')
    active.conn.send(data instanceof ArrayBuffer ? data : JSON.stringify(data))
  }
  window.addEventListener('online', () => { if (!active && !peer?.open) start() })
  return {start,dial,ready,send,close:() => {
    target = null
    if (active) reset('Disconnected.')
    else ui.end('')
  }}
}
