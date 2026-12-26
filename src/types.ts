export type UserId = 'Shyam' | 'Penguin'

export type AvatarStyle = 'violet' | 'rose' | 'indigo' | 'emerald'

export type RoomTheme = 'aurora' | 'rose' | 'ocean' | 'sunset'

export type UserProfile = {
  id: UserId
  displayName: string
  avatarStyle: AvatarStyle
  bio: string
  lastSeenAt: number
}

export type PresenceEntry = {
  id: UserId
  online: boolean
  inRoom: boolean
  deviceCount: number
  lastSeenAt: number
}

export type RoomPresence = {
  Shyam: PresenceEntry
  Penguin: PresenceEntry
  listeningTogether: boolean
  totalTogetherSec: number
}

export type Song = {
  id: string
  source: 'drive' | 'sample'
  title: string
  artist: string
  album: string
  category: string
  mimeType: string
  format: string
  sizeBytes: number
  durationSec: number | null
  hasThumbnail: boolean
  accentFrom: string
  accentTo: string
  playCount: number
  lastPlayedAt: number | null
  addedBy: UserId
  note?: string
  lyrics?: string
  streamToken: string
}

export type Playlist = {
  id: string
  name: string
  description: string
  isSystem: boolean
  createdBy: UserId
  songIds: string[]
  createdAt: number
  updatedAt: number
}

export type RepeatMode = 'off' | 'all' | 'one'

export type PlaybackState = {
  songId: string | null
  playlistId: string | null
  queueSongIds: string[]
  isPlaying: boolean
  positionSec: number
  positionUpdatedAt: number
  serverTime?: number
  shuffle: boolean
  repeatMode: RepeatMode
  updatedBy: UserId | null
  seq: number
}

export type ChatMessage = {
  id: string
  senderId: UserId
  recipientId: UserId
  body: string
  createdAt: number
  deliveredAt: number | null
  readAt: number | null
  reactions?: Partial<Record<UserId, string>>
  sharedSongId?: string | null
  sharedPositionSec?: number | null
}

export type ListeningSession = {
  id: string
  songId: string | null
  startedAt: number
  lastTickAt?: number
  endedAt: number | null
  durationSec: number
  together: boolean
}

export type BootstrapPayload = {
  me: UserId
  users: Record<UserId, UserProfile>
  presence: RoomPresence
  songs: Song[]
  playlists: Playlist[]
  favorites: Record<UserId, string[]>
  playback: PlaybackState
  recentSongIds: string[]
  messages: ChatMessage[]
  listeningSessions?: ListeningSession[]
  theme?: RoomTheme
  driveEnabled: boolean
  mode: 'drive' | 'sample'
}

export type FloatingHeart = {
  id: string
  emoji: string
  x: number
}

export type SleepTimerMode = null | 15 | 30 | 60 | 'track'
