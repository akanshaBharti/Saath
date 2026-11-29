export type Contact = {
  name: string
  relation: string
  phone: string
  initials: string
  tone: 'lavender' | 'peach' | 'mint'
  aliases?: string[]
}

export type MatchResult = {
  status: 'idle' | 'incomplete' | 'matched' | 'uncertain' | 'not-found'
  requestedName?: string
  duration: number
  contact?: Contact
  candidates?: Contact[]
}

export type ActivityRecord = {
  id: number
  title: string
  detail: string
  tone: 'success' | 'neutral' | 'warning'
}
