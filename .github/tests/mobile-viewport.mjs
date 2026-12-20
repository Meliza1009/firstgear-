// Use the WebSocket built into the Node 22 runtime already installed in CI.
import { once } from 'node:events'

const [url, context] = process.argv.slice(2)
const socket = new WebSocket(url)
try {
  await once(socket, 'open')
  socket.send(JSON.stringify({
    id: 1,
    method: 'browsingContext.setViewport',
    params: { context, viewport: { width: 360, height: 800 } },
  }))
  while (true) {
    const [message] = await once(socket, 'message')
    const reply = JSON.parse(message.data)
    if (reply.id !== 1) continue
    if (reply.type !== 'success') throw new Error(`${reply.error}: ${reply.message}`)
    break
  }
} finally {
  socket.close()
}
