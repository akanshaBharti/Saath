import type { Contact, MatchResult } from './types'

/**
 * Normalize English, Hinglish, and Hindi speech while preserving Unicode names.
 */
export function normalizeName(value: string) {
  return value
    .toLocaleLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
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

function parseDuration(command: string) {
  return command.match(/\bfor\s+(\d+)\s+(minute|minutes|mins?|hour|hours)\b/i)
    || command.match(/(\d+)\s*(minute|minutes|mins?|hour|hours|मिनट|घंटे?|घंटों)(?:\s*(?:ke liye|के लिए|केलिये))?/i)
}

function parseRecipient(command: string) {
  // Corrections resolve to the final contact: “Amma ko nahi, Didi ko”.
  const correction = command.match(/(?:\b(?:nahi|nahin|not)\b|नहीं)\s+(.+?)\s+(?:to|ko|को)\b/i)
  if (correction) return correction

  return command.match(/\bto\s+(.+?)(?=\s+for\s+\d+\s+(?:minute|minutes|mins?|hour|hours)|\s+\d+\s*(?:minute|minutes|mins?|hour|hours)\b|[.!?]|$)/i)
    || command.match(/(?:live\s+location|current\s+location|location|लोकेशन|जगह)\s+(.+?)\s+(?:ko|को)\b/i)
}

export function parseVoiceCommand(command: string, trustedContacts: Contact[]): MatchResult {
  const normalizedCommand = normalizeName(toAsciiDigits(command))
  const durationMatch = parseDuration(normalizedCommand)
  const amount = durationMatch ? Number(durationMatch[1]) : 0
  const duration = durationMatch && /hour|घंट/i.test(durationMatch[2]) ? amount * 60 : amount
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
