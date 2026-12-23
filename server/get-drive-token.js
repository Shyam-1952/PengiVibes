/**
 * One-time helper to generate GOOGLE_DRIVE_REFRESH_TOKEN for TogetherTunes music storage.
 * Uses minimal read/write drive.file scope (or drive.readonly if you only want to read an existing folder).
 *
 * Usage:
 *   cd server
 *   GOOGLE_DRIVE_CLIENT_ID="..." GOOGLE_DRIVE_CLIENT_SECRET="..." node get-drive-token.js
 */
import http from 'node:http'
import { URL } from 'node:url'

const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID
const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET
if (!clientId || !clientSecret) {
  console.error('Set GOOGLE_DRIVE_CLIENT_ID and GOOGLE_DRIVE_CLIENT_SECRET first.')
  process.exit(1)
}

const PORT = 53684
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`
const SCOPE = process.env.GOOGLE_DRIVE_SCOPE || 'https://www.googleapis.com/auth/drive.file'

const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
authUrl.searchParams.set('client_id', clientId)
authUrl.searchParams.set('redirect_uri', REDIRECT_URI)
authUrl.searchParams.set('response_type', 'code')
authUrl.searchParams.set('scope', SCOPE)
authUrl.searchParams.set('access_type', 'offline')
authUrl.searchParams.set('prompt', 'consent')

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`)
  if (url.pathname !== '/callback') { res.writeHead(404).end('Not found'); return }
  const code = url.searchParams.get('code')
  if (!code) { res.writeHead(400).end('Missing code'); server.close(); process.exit(1) }
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: REDIRECT_URI, grant_type: 'authorization_code' }),
  })
  const data = await tokenRes.json()
  if (!data.refresh_token) {
    res.writeHead(500).end('No refresh_token returned. Revoke prior access and retry.')
  } else {
    res.writeHead(200, { 'Content-Type': 'text/plain' }).end('Success! Check your terminal for GOOGLE_DRIVE_REFRESH_TOKEN.')
    console.log('\nAdd this to your server environment:')
    console.log(`GOOGLE_DRIVE_REFRESH_TOKEN=${data.refresh_token}\n`)
  }
  server.close()
})

server.listen(PORT, '127.0.0.1', () => {
  console.log('\nOpen this URL to authorize TogetherTunes Google Drive access:\n')
  console.log(authUrl.toString())
  console.log(`\nWaiting on ${REDIRECT_URI} ...\n`)
})
