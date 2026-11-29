import type { Contact, MatchResult } from './types'

/**
 * Normalize English, Hinglish, and Hindi speech while preserving Unicode names.
 */
export function normalizeName(value: string) {
  return value
    .toLocaleLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function toAsciiDigits(value: string) {
  return value.replace(/[०-९]/g, (digit) => String('०१२३४५६७८९'.indexOf(digit)))
}

export function contactNameVariants(contact: Contact) {
  return [contact.name, ...(contact.aliases || [])].map(normalizeName)
}

export function contactMatches(contact: Contact, requestedName: string) {
  const normalizedRequestedName = normalizeName(requestedName)
  return contactNameVariants(contact).some((name) => (
    name === normalizedRequestedName
    || name.includes(normalizedRequestedName)
    || normalizedRequestedName.includes(name)
  ))
}

const DURATION_NUMBER_PATTERN = '(\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|chaar|paanch|panch|cheh|chhe|saat|aath|nau|das|एक|दो|तीन|चार|पाँच|पांच|छह|छः|सात|आठ|नौ|दस)'
const DURATION_UNIT_PATTERN = '(minute|minutes|mins?|hour|hours|मिनट|घंटे?|घंटों)'

function parseDuration(command: string) {
  return command.match(new RegExp(`\\bfor\\s+${DURATION_NUMBER_PATTERN}\\s+${DURATION_UNIT_PATTERN}\\b`, 'i'))
    || command.match(new RegExp(`${DURATION_NUMBER_PATTERN}\\s*${DURATION_UNIT_PATTERN}(?:\\s*(?:ke liye|के लिए|केलिये))?`, 'i'))
}

function parseNumberToken(value: string) {
  const numeric = Number(value)
  if (Number.isFinite(numeric) && numeric > 0) return numeric
  const words: Record<string, number> = {
    a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
    cheh: 6, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10,
    एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9, दस: 10,
  }
  return words[value] || null
}

export function parseDurationMinutes(command: string) {
  const normalizedCommand = normalizeName(toAsciiDigits(command))
  const durationMatch = parseDuration(normalizedCommand)
  if (!durationMatch) return null
  const amount = parseNumberToken(durationMatch[1])
  if (!amount) return null
  return /hour|घंट/i.test(durationMatch[2]) ? amount * 60 : amount
}

export function parseDurationReply(command: string) {
  const parsedDuration = parseDurationMinutes(command)
  if (parsedDuration) return parsedDuration
  const normalizedCommand = normalizeName(toAsciiDigits(command))
  const numberReply = normalizedCommand.match(new RegExp(`(?:^|\\s)(?:for\\s+)?${DURATION_NUMBER_PATTERN}(?=\\s|$)`, 'i'))
  return numberReply ? parseNumberToken(numberReply[1]) : null
}

function parseRecipient(command: string) {
  // Corrections resolve to the final contact: “Amma ko nahi, Didi ko”.
  const correction = command.match(/(?:\b(?:nahi|nahin|not)\b|नहीं)\s+(.+?)\s+(?:to|ko|को)\b/i)
  if (correction) return correction

  const durationBoundary = `\\s+for\\s+${DURATION_NUMBER_PATTERN}\\s+${DURATION_UNIT_PATTERN}|\\s+${DURATION_NUMBER_PATTERN}\\s*${DURATION_UNIT_PATTERN}`
  return command.match(new RegExp(`\\bto\\s+(.+?)(?=${durationBoundary}|[.!?]|$)`, 'i'))
    || command.match(/(?:live\s+location|current\s+location|location|लोकेशन|जगह)\s+(.+?)\s+(?:ko|को)\b/i)
}

export function parseVoiceCommand(command: string, trustedContacts: Contact[]): MatchResult {
  const normalizedCommand = normalizeName(toAsciiDigits(command))
  const durationMatch = parseDuration(normalizedCommand)
  const duration = parseDurationMinutes(normalizedCommand) || 0
  const recipientMatch = parseRecipient(normalizedCommand)

  if (!recipientMatch) return { status: 'idle', duration }

  const requestedName = normalizeName(recipientMatch[1])
  if (!durationMatch) return { status: 'incomplete', requestedName, duration }

  const exactMatch = trustedContacts.find((contact) => (
    contactNameVariants(contact).some((name) => name === requestedName)
  ))
  if (exactMatch) return { status: 'matched', requestedName, duration, contact: exactMatch }

  const candidates = trustedContacts.filter((contact) => contactMatches(contact, requestedName))
  return candidates.length
    ? { status: 'uncertain', requestedName, duration, candidates }
    : { status: 'not-found', requestedName, duration }
}
