import fs from 'node:fs'
import path from 'node:path'

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const DRIVE_API = 'https://www.googleapis.com/drive/v3'
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
const AUDIO_EXTENSIONS = /\.(mp3|wav|m4a|flac|ogg|aac|opus|webm)$/i
const RESUMABLE_THRESHOLD_BYTES = 5 * 1024 * 1024
const RESUMABLE_CHUNK_BYTES = 8 * 1024 * 1024

export function parseSongMetadata(fileName, appProperties = {}, description = '') {
  const cleanName = String(fileName || 'Untitled.mp3')
  const extMatch = cleanName.match(/\.([a-z0-9]+)$/i)
  const format = extMatch ? extMatch[1].toUpperCase() : 'MP3'
  const stem = cleanName.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim()

  let artist = appProperties.artist || 'Unknown Artist'
  let title = appProperties.title || stem || 'Untitled'
  let album = appProperties.album || 'PengiVibes Collection'
  let category = appProperties.category || 'Our Vibe'

  if (!appProperties.title && stem.includes(' - ')) {
    const parts = stem.split(' - ').map(s => s.trim()).filter(Boolean)
    if (parts.length >= 2) {
      artist = parts[0]
      title = parts.slice(1).join(' - ')
    }
  }
  if (!appProperties.album && description && description.trim().length <= 80) {
    album = description.trim()
  }

  return { title, artist, album, category, format }
}

export function sanitizeDriveId(id) {
  const cleaned = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '')
  if (!cleaned) throw new Error('Invalid file id')
  return cleaned
}

export class DriveMusicClient {
  constructor(config = {}) {
    this.clientId = config.clientId || process.env.GOOGLE_DRIVE_CLIENT_ID || ''
    this.clientSecret = config.clientSecret || process.env.GOOGLE_DRIVE_CLIENT_SECRET || ''
    this.refreshToken = config.refreshToken || process.env.GOOGLE_DRIVE_REFRESH_TOKEN || ''
    this.configuredFolderId = config.folderId || process.env.GOOGLE_DRIVE_MUSIC_FOLDER_ID || ''
    this.appFolderName = config.appFolderName || process.env.GOOGLE_DRIVE_APP_FOLDER || 'PengiVibes'
    this.accessToken = ''
    this.accessTokenExpiresAt = 0
    this.appFolderId = ''
    this.appFolderPromise = null
    this.folderId = this.configuredFolderId || ''
    this.folderPromise = null
    this.usersFileId = ''
    this.usersFilePromise = null
    this.usersWriteChain = Promise.resolve()
    this.stateFileId = ''
    this.stateFilePromise = null
    this.stateWriteChain = Promise.resolve()
    this.metaCache = new Map() // driveFileId -> { meta, expiresAt }
  }

  isEnabled() {
    return Boolean(this.clientId && this.clientSecret && this.refreshToken)
  }

  async getAccessToken() {
    if (this.accessToken && Date.now() < this.accessTokenExpiresAt - 60_000) {
      return this.accessToken
    }
    const body = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      refresh_token: this.refreshToken,
      grant_type: 'refresh_token',
    })
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    })
    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      throw new Error(`Google OAuth refresh failed (${res.status}): ${errText.slice(0, 180)}`)
    }
    const data = await res.json()
    if (!data.access_token) throw new Error('Missing access_token from Google OAuth')
    this.accessToken = data.access_token
    this.accessTokenExpiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000
    return this.accessToken
  }

  async driveFetch(url, options = {}, retried = false) {
    const token = await this.getAccessToken()
    const headers = new Headers(options.headers || {})
    headers.set('Authorization', `Bearer ${token}`)
    const res = await fetch(url, { ...options, headers })
    if (res.status === 401 && !retried) {
      this.accessToken = ''
      this.accessTokenExpiresAt = 0
      return this.driveFetch(url, options, true)
    }
    return res
  }

  async findFolder(name, parentId) {
    const esc = v => String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    const clauses = [`name = '${esc(name)}'`, `mimeType = 'application/vnd.google-apps.folder'`, 'trashed = false']
    if (parentId) clauses.push(`'${esc(parentId)}' in parents`)
    const q = encodeURIComponent(clauses.join(' and '))
    const res = await this.driveFetch(`${DRIVE_API}/files?q=${q}&fields=files(id,name)&orderBy=createdTime%20asc&pageSize=5`)
    if (!res.ok) throw new Error(`Drive folder search failed (${res.status})`)
    const data = await res.json()
    return data.files?.[0]?.id || ''
  }

  async createFolder(name, parentId) {
    const res = await this.driveFetch(`${DRIVE_API}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        mimeType: 'application/vnd.google-apps.folder',
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    })
    if (!res.ok) throw new Error(`Drive folder create failed (${res.status})`)
    const data = await res.json()
    return data.id
  }

  async findFile(name, parentId) {
    const esc = v => String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    const clauses = [`name = '${esc(name)}'`, `mimeType != 'application/vnd.google-apps.folder'`, 'trashed = false']
    if (parentId) clauses.push(`'${esc(parentId)}' in parents`)
    const q = encodeURIComponent(clauses.join(' and '))
    const res = await this.driveFetch(`${DRIVE_API}/files?q=${q}&fields=files(id,name)&orderBy=createdTime%20asc&pageSize=5`)
    if (!res.ok) throw new Error(`Drive file search failed (${res.status})`)
    const data = await res.json()
    return data.files?.[0]?.id || ''
  }

  async ensureAppFolder() {
    if (this.appFolderId) return this.appFolderId
    if (!this.appFolderPromise) {
      this.appFolderPromise = (async () => {
        const root = await this.findFolder(this.appFolderName, '') || await this.createFolder(this.appFolderName, '')
        this.appFolderId = root
        return root
      })().finally(() => { this.appFolderPromise = null })
    }
    return this.appFolderPromise
  }

  async ensureDataFolder() {
    if (this.configuredFolderId) return this.configuredFolderId
    return this.ensureAppFolder()
  }

  async ensureUsersFolder() {
    return this.ensureDataFolder()
  }

  async ensureMusicFolder() {
    if (this.folderId) return this.folderId
    if (!this.folderPromise) {
      this.folderPromise = (async () => {
        const root = await this.ensureAppFolder()
        const music = await this.findFolder('Music', root) || await this.createFolder('Music', root)
        this.folderId = music
        return music
      })().finally(() => { this.folderPromise = null })
    }
    return this.folderPromise
  }

  async ensureUsersFileId() {
    if (this.usersFileId) return this.usersFileId
    if (!this.usersFilePromise) {
      this.usersFilePromise = (async () => {
        const parentId = await this.ensureUsersFolder()
        const id = await this.findFile('users.json', parentId)
        if (id) this.usersFileId = id
        return id
      })().finally(() => { this.usersFilePromise = null })
    }
    return this.usersFilePromise
  }

  async loadUsersFile() {
    if (!this.isEnabled()) return { exists: false, fileId: '', data: null }
    const fileId = await this.ensureUsersFileId()
    if (!fileId) return { exists: false, fileId: '', data: null }
    const res = await this.driveFetch(`${DRIVE_API}/files/${encodeURIComponent(sanitizeDriveId(fileId))}?alt=media`)
    if (res.status === 404) {
      this.usersFileId = ''
      return { exists: false, fileId: '', data: null }
    }
    if (!res.ok) throw new Error(`Drive users.json read failed (${res.status})`)
    const text = await res.text()
    try {
      const data = JSON.parse(text)
      return { exists: true, fileId, data }
    } catch {
      throw new Error('Drive users.json contains invalid JSON')
    }
  }

  async createJsonFile(name, parentId, payload) {
    const boundary = `pv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
    const metadata = JSON.stringify({ name, mimeType: 'application/json', ...(parentId ? { parents: [parentId] } : {}) })
    const content = JSON.stringify(payload, null, 2)
    const body = Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${content}\r\n--${boundary}--`,
      'utf8',
    )
    const res = await this.driveFetch(`${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
        'Content-Length': String(body.length),
      },
      body,
    })
    if (!res.ok) throw new Error(`Drive ${name} create failed (${res.status})`)
    const data = await res.json()
    return data.id
  }

  async updateJsonFile(fileId, payload) {
    const body = Buffer.from(JSON.stringify(payload, null, 2), 'utf8')
    const res = await this.driveFetch(`${DRIVE_UPLOAD}/files/${encodeURIComponent(sanitizeDriveId(fileId))}?uploadType=media`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'Content-Length': String(body.length),
      },
      body,
    })
    if (res.status === 404) return false
    if (!res.ok) throw new Error(`Drive JSON update failed (${res.status})`)
    return true
  }

  saveUsersFile(payload) {
    if (!this.isEnabled()) return Promise.resolve('')
    const run = async () => {
      let fileId = await this.ensureUsersFileId()
      if (fileId) {
        const ok = await this.updateJsonFile(fileId, payload)
        if (ok) return fileId
        this.usersFileId = ''
      }
      const parentId = await this.ensureUsersFolder()
      const existing = await this.findFile('users.json', parentId)
      if (existing) {
        this.usersFileId = existing
        const ok = await this.updateJsonFile(existing, payload)
        if (ok) return existing
      }
      fileId = await this.createJsonFile('users.json', parentId, payload)
      this.usersFileId = fileId
      return fileId
    }
    const next = this.usersWriteChain.then(run, run)
    this.usersWriteChain = next.catch(() => {})
    return next
  }

  async ensureStateFileId() {
    if (this.stateFileId) return this.stateFileId
    if (!this.stateFilePromise) {
      this.stateFilePromise = (async () => {
        const parentId = await this.ensureDataFolder()
        const id = await this.findFile('state.json', parentId)
        if (id) this.stateFileId = id
        return id
      })().finally(() => { this.stateFilePromise = null })
    }
    return this.stateFilePromise
  }

  async loadStateFile() {
    if (!this.isEnabled()) return { exists: false, fileId: '', data: null }
    const fileId = await this.ensureStateFileId()
    if (!fileId) return { exists: false, fileId: '', data: null }
    const res = await this.driveFetch(`${DRIVE_API}/files/${encodeURIComponent(sanitizeDriveId(fileId))}?alt=media`)
    if (res.status === 404) {
      this.stateFileId = ''
      return { exists: false, fileId: '', data: null }
    }
    if (!res.ok) throw new Error(`Drive state.json read failed (${res.status})`)
    const text = await res.text()
    try {
      const data = JSON.parse(text)
      return { exists: true, fileId, data }
    } catch {
      throw new Error('Drive state.json contains invalid JSON')
    }
  }

  saveStateFile(payload) {
    if (!this.isEnabled()) return Promise.resolve('')
    const run = async () => {
      let fileId = await this.ensureStateFileId()
      if (fileId) {
        const ok = await this.updateJsonFile(fileId, payload)
        if (ok) return fileId
        this.stateFileId = ''
      }
      const parentId = await this.ensureDataFolder()
      const existing = await this.findFile('state.json', parentId)
      if (existing) {
        this.stateFileId = existing
        const ok = await this.updateJsonFile(existing, payload)
        if (ok) return existing
      }
      fileId = await this.createJsonFile('state.json', parentId, payload)
      this.stateFileId = fileId
      return fileId
    }
    const next = this.stateWriteChain.then(run, run)
    this.stateWriteChain = next.catch(() => {})
    return next
  }

  async listSongs() {
    if (!this.isEnabled()) return []
    const rootFolderId = await this.ensureMusicFolder()
    const esc = v => String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    const fields = 'nextPageToken,files(id,name,mimeType,size,description,thumbnailLink,hasThumbnail,appProperties,createdTime,modifiedTime)'
    const MAX_DEPTH = 6
    const MAX_FOLDERS = 500
    const MAX_SONGS = 2000
    const CONCURRENCY = 4

    const visitedFolders = new Set([rootFolderId])
    const seenSongIds = new Set()
    const songs = []
    let queue = [{ id: rootFolderId, depth: 0, pathParts: [] }]

    const listFolderPage = async (folderId, pageToken = '') => {
      const q = encodeURIComponent(`'${esc(folderId)}' in parents and trashed = false`)
      const tokenPart = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''
      const res = await this.driveFetch(`${DRIVE_API}/files?q=${q}&fields=${encodeURIComponent(fields)}&orderBy=name&pageSize=1000${tokenPart}`)
      if (res.status === 404) {
        if (folderId === rootFolderId) this.folderId = ''
        return null
      }
      if (!res.ok) throw new Error(`Drive music list failed (${res.status})`)
      return res.json()
    }

    while (queue.length > 0 && visitedFolders.size <= MAX_FOLDERS && songs.length < MAX_SONGS) {
      const batch = queue.splice(0, CONCURRENCY)
      const nextQueue = []

      await Promise.all(batch.map(async node => {
        let pageToken = ''
        do {
          const data = await listFolderPage(node.id, pageToken)
          if (!data) break
          for (const f of data.files || []) {
            const mime = String(f.mimeType || '')
            if (mime === 'application/vnd.google-apps.folder') {
              if (node.depth < MAX_DEPTH && !visitedFolders.has(f.id) && visitedFolders.size < MAX_FOLDERS) {
                visitedFolders.add(f.id)
                const folderName = String(f.name || '').trim().slice(0, 60)
                nextQueue.push({
                  id: f.id,
                  depth: node.depth + 1,
                  pathParts: folderName ? [...node.pathParts, folderName] : node.pathParts,
                })
              }
              continue
            }
            if (songs.length >= MAX_SONGS || seenSongIds.has(f.id)) continue
            if (!mime.startsWith('audio/') && !AUDIO_EXTENSIONS.test(f.name || '')) continue
            seenSongIds.add(f.id)

            const appProps = f.appProperties || {}
            const meta = parseSongMetadata(f.name, appProps, f.description || '')
            // Automatically infer category (top-level subfolder) and album (immediate subfolder)
            // when explicit appProperties aren't set — perfect for imported TeraBox folders!
            const derivedCategory = !appProps.category && node.pathParts.length > 0
              ? node.pathParts[0].slice(0, 40)
              : meta.category
            const derivedAlbum = !appProps.album && node.pathParts.length > 0
              ? node.pathParts[node.pathParts.length - 1].slice(0, 80)
              : meta.album

            songs.push({
              id: `drv_${f.id}`,
              source: 'drive',
              driveFileId: f.id,
              title: meta.title,
              artist: meta.artist,
              album: derivedAlbum,
              category: derivedCategory,
              mimeType: mime.startsWith('audio/') ? mime : 'audio/mpeg',
              format: meta.format,
              sizeBytes: Number(f.size || 0),
              durationSec: appProps.durationSec ? Number(appProps.durationSec) : null,
              hasThumbnail: Boolean(f.hasThumbnail && f.thumbnailLink),
              addedBy: appProps.uploadedBy || 'Shyam',
              createdAt: f.createdTime ? Date.parse(f.createdTime) : Date.now(),
            })
          }
          pageToken = data.nextPageToken || ''
        } while (pageToken && songs.length < MAX_SONGS)
      }))

      queue = queue.concat(nextQueue)
    }

    songs.sort((a, b) => a.category.localeCompare(b.category) || a.album.localeCompare(b.album) || a.title.localeCompare(b.title))
    return songs
  }

  async openAudioStream(driveFileId, rangeHeader) {
    const safeId = sanitizeDriveId(driveFileId)
    let meta = null
    const cached = this.metaCache.get(safeId)
    if (cached && cached.expiresAt > Date.now()) {
      meta = cached.meta
    } else {
      const metaRes = await this.driveFetch(`${DRIVE_API}/files/${encodeURIComponent(safeId)}?fields=id,name,mimeType,size,trashed`)
      if (metaRes.status === 404) return null
      if (!metaRes.ok) throw new Error(`Drive audio metadata failed (${metaRes.status})`)
      meta = await metaRes.json()
      this.metaCache.set(safeId, { meta, expiresAt: Date.now() + 10 * 60_000 })
    }
    if (meta.trashed) return null

    const headers = {}
    if (rangeHeader) headers.Range = rangeHeader
    const res = await this.driveFetch(`${DRIVE_API}/files/${encodeURIComponent(safeId)}?alt=media`, { headers })
    if (res.status === 404) { this.metaCache.delete(safeId); return null }
    if (!res.ok && res.status !== 206) throw new Error(`Drive audio stream failed (${res.status})`)

    return {
      status: res.status,
      contentType: meta.mimeType && meta.mimeType.startsWith('audio/') ? meta.mimeType : 'audio/mpeg',
      contentLength: res.headers.get('content-length') || (meta.size ? String(meta.size) : ''),
      contentRange: res.headers.get('content-range') || '',
      webStream: res.body,
    }
  }

  async fetchThumbnail(driveFileId) {
    const safeId = sanitizeDriveId(driveFileId)
    const metaRes = await this.driveFetch(`${DRIVE_API}/files/${encodeURIComponent(safeId)}?fields=thumbnailLink,trashed`)
    if (!metaRes.ok) return null
    const meta = await metaRes.json()
    if (!meta.thumbnailLink || meta.trashed) return null
    const imgRes = await this.driveFetch(meta.thumbnailLink)
    if (!imgRes.ok) return null
    const contentType = imgRes.headers.get('content-type') || 'image/jpeg'
    const buffer = Buffer.from(await imgRes.arrayBuffer())
    return { contentType, buffer }
  }

  async updateSongMetadata(driveFileId, { title, artist, album, category }) {
    const safeId = sanitizeDriveId(driveFileId)
    const appProperties = {
      ...(title !== undefined ? { title: String(title).slice(0, 80) } : {}),
      ...(artist !== undefined ? { artist: String(artist).slice(0, 80) } : {}),
      ...(album !== undefined ? { album: String(album).slice(0, 80) } : {}),
      ...(category !== undefined ? { category: String(category).slice(0, 40) } : {}),
    }
    const res = await this.driveFetch(`${DRIVE_API}/files/${encodeURIComponent(safeId)}?fields=id`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ appProperties }),
    })
    if (!res.ok) throw new Error(`Drive metadata update failed (${res.status})`)
    return true
  }

  async trashSong(driveFileId) {
    const safeId = sanitizeDriveId(driveFileId)
    const res = await this.driveFetch(`${DRIVE_API}/files/${encodeURIComponent(safeId)}?fields=id`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ trashed: true }),
    })
    if (res.status === 404) return false
    if (!res.ok) throw new Error(`Drive trash failed (${res.status})`)
    return true
  }

  async uploadAudioFromFile({ fileName, mimeType, filePath, totalSize, title, artist, album, category, uploadedBy }) {
    const folderId = await this.ensureMusicFolder()
    const safeName = String(fileName || 'track.mp3').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim() || 'track.mp3'
    const resolvedMime = mimeType && mimeType.startsWith('audio/') ? mimeType : 'audio/mpeg'
    const appProperties = {
      ...(title ? { title: String(title).slice(0, 80) } : {}),
      ...(artist ? { artist: String(artist).slice(0, 80) } : {}),
      ...(album ? { album: String(album).slice(0, 80) } : {}),
      ...(category ? { category: String(category).slice(0, 40) } : {}),
      uploadedBy: uploadedBy === 'Penguin' ? 'Penguin' : 'Shyam',
    }

    let fileId
    if (totalSize > RESUMABLE_THRESHOLD_BYTES) {
      fileId = await this.uploadResumable({ name: safeName, mimeType: resolvedMime, parentId: folderId, appProperties, filePath, totalSize })
    } else {
      fileId = await this.uploadMultipart({ name: safeName, mimeType: resolvedMime, parentId: folderId, appProperties, body: fs.readFileSync(filePath) })
    }

    const parsed = parseSongMetadata(safeName, appProperties)
    return {
      id: `drv_${fileId}`,
      source: 'drive',
      driveFileId: fileId,
      title: parsed.title,
      artist: parsed.artist,
      album: parsed.album,
      category: parsed.category,
      mimeType: resolvedMime,
      format: parsed.format,
      sizeBytes: totalSize,
      durationSec: null,
      hasThumbnail: false,
      addedBy: appProperties.uploadedBy,
      createdAt: Date.now(),
    }
  }

  async uploadMultipart({ name, mimeType, parentId, appProperties, body }) {
    const boundary = `pv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
    const metadata = JSON.stringify({ name, parents: [parentId], appProperties })
    const prefix = Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
      'utf8',
    )
    const suffix = Buffer.from(`\r\n--${boundary}--`, 'utf8')
    const combined = Buffer.concat([prefix, body, suffix])
    const res = await this.driveFetch(`${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}`, 'Content-Length': String(combined.length) },
      body: combined,
    })
    if (!res.ok) throw new Error(`Drive upload failed (${res.status})`)
    return (await res.json()).id
  }

  async uploadResumable({ name, mimeType, parentId, appProperties, filePath, totalSize }) {
    const initRes = await this.driveFetch(`${DRIVE_UPLOAD}/files?uploadType=resumable&fields=id`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(totalSize),
      },
      body: JSON.stringify({ name, parents: [parentId], appProperties }),
    })
    if (!initRes.ok) throw new Error(`Drive resumable init failed (${initRes.status})`)
    const uploadUrl = initRes.headers.get('location')
    if (!uploadUrl) throw new Error('Missing resumable upload location')

    const fd = fs.openSync(filePath, 'r')
    try {
      let offset = 0
      while (offset < totalSize) {
        const len = Math.min(RESUMABLE_CHUNK_BYTES, totalSize - offset)
        const buf = Buffer.allocUnsafe(len)
        let read = 0
        while (read < len) {
          const n = fs.readSync(fd, buf, read, len - read, offset + read)
          if (n <= 0) break
          read += n
        }
        const putRes = await fetch(uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': mimeType,
            'Content-Length': String(read),
            'Content-Range': `bytes ${offset}-${offset + read - 1}/${totalSize}`,
          },
          body: buf.subarray(0, read),
        })
        if (putRes.status === 200 || putRes.status === 201) return (await putRes.json()).id
        if (putRes.status !== 308) throw new Error(`Drive resumable chunk failed (${putRes.status})`)
        offset += read
      }
      throw new Error('Resumable upload ended without completion')
    } finally {
      fs.closeSync(fd)
    }
  }
}

export function listLocalSampleSongs(sampleDir) {
  if (!fs.existsSync(sampleDir)) return []
  const metaPath = path.join(sampleDir, 'catalog.json')
  if (fs.existsSync(metaPath)) {
    try {
      const items = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
      return items.filter(i => fs.existsSync(path.join(sampleDir, i.fileName))).map(i => ({
        id: i.id,
        source: 'sample',
        fileName: i.fileName,
        title: i.title,
        artist: i.artist,
        album: i.album,
        category: i.category,
        mimeType: 'audio/wav',
        format: 'WAV',
        sizeBytes: fs.statSync(path.join(sampleDir, i.fileName)).size,
        durationSec: i.durationSec,
        hasThumbnail: false,
        accentFrom: i.accentFrom,
        accentTo: i.accentTo,
        addedBy: 'Shyam',
        createdAt: Date.now(),
      }))
    } catch { /* fallback below */ }
  }
  return []
}
