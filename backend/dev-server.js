// Local stand-in for Vercel: serves api/*.js on http://localhost:8787 (and on your LAN for a phone).
import { createServer } from 'node:http'

const port = Number(process.env.PORT || 8787)
createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host}`)
  const name = u.pathname.replace(/^\/api\//, '').replace(/[^a-z]/g, '')
  try {
    const mod = await import(`./api/${name}.js`)
    const handler = mod[req.method]
    if (!handler) return res.writeHead(405).end('method not allowed')
    const chunks = []
    for await (const c of req) chunks.push(c)
    const body = req.method === 'GET' ? undefined : Buffer.concat(chunks)
    const r = await handler(new Request(u, { method: req.method, headers: req.headers, body }))
    res.writeHead(r.status, Object.fromEntries(r.headers))
    res.end(await r.text())
  } catch {
    res.writeHead(404).end('not found')
  }
}).listen(port, '0.0.0.0', () => console.log(`preflight backend on :${port}`))
