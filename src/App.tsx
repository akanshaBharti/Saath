import { useEffect, useRef, useState } from 'react'
import { activityStorageKey, clearDemoState, readSavedActivity } from './demoStorage'
import { contactMatches, normalizeName, parseDurationReply, parseVoiceCommand } from './voiceCommands'
import type { ActivityRecord, Contact, MatchResult } from './types'

type Screen = 'setup' | 'home'
type SetupStep = 1 | 2 | 3
type Connections = { microphone: boolean; location: boolean; whatsapp: boolean }
type VoiceMode = 'idle' | 'armed' | 'heard' | 'fallback' | 'error'
type LocationState = { status: 'unknown' | 'requesting' | 'ready' | 'denied'; latitude?: number; longitude?: number; error?: string }
type ShareState = { status: 'idle' | 'sending' | 'sent' | 'stopped' | 'expired'; contact?: Contact; duration: number; endsAt?: number }
type AppTab = 'home' | 'trusted' | 'activity'

type SpeechRecognitionAlternativeLike = { transcript: string }
type SpeechRecognitionResultLike = { [index: number]: SpeechRecognitionAlternativeLike; isFinal?: boolean }
type SpeechRecognitionResultListLike = { length: number; [index: number]: SpeechRecognitionResultLike }
type SpeechRecognitionEventLike = Event & { resultIndex: number; results: SpeechRecognitionResultListLike }
type SpeechRecognitionErrorEventLike = Event & { error?: string }
type SpeechRecognitionInstance = {
  continuous: boolean
  interimResults: boolean
  lang: string
  onstart: (() => void) | null
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
}

const languages = ['English', 'हिंदी', 'Hinglish']
const contacts: Contact[] = [
  { name: 'Amma', relation: 'Mother', phone: '+91 90000 10001', initials: 'A', tone: 'lavender', aliases: ['अम्मा', 'मम्मी'] },
  { name: 'Didi', relation: 'Sister', phone: '+91 90000 10002', initials: 'D', tone: 'peach', aliases: ['दीदी', 'दिदी'] },
  { name: 'Asha Sharma', relation: 'Family caregiver', phone: '+91 90000 10003', initials: 'AS', tone: 'mint' },
  { name: 'Asha Khan', relation: 'Neighbour', phone: '+91 90000 10004', initials: 'AK', tone: 'peach' },
]

function PinIcon({ size = 24 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 10.2c0 5.3-8 11.1-8 11.1s-8-5.8-8-11.1a8 8 0 1 1 16 0Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><circle cx="12" cy="10" r="2.6" stroke="currentColor" strokeWidth="2" /></svg> }
function MicIcon({ size = 42 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="16" y="5" width="16" height="26" rx="8" stroke="currentColor" strokeWidth="2.8" /><path d="M10 23a14 14 0 0 0 28 0M24 37v7M17 44h14" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" /></svg> }
function HomeIcon({ size = 24 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg> }
function PeopleIcon({ size = 24 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="2" /><circle cx="17" cy="9" r="2.3" stroke="currentColor" strokeWidth="2" /><path d="M3 20c.4-3.7 2.4-5.5 6-5.5s5.6 1.8 6 5.5M15 15c3.3-.3 5.3 1.3 6 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg> }
function ActivityIcon({ size = 24 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" /><path d="M12 7v5l3.5 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg> }
function CheckIcon({ size = 18 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="m4 9.2 3.1 3.1L14 5.8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg> }
function ChevronDown({ size = 18 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="m4 6.5 5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg> }
function BackIcon({ size = 22 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 5-7 7 7 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg> }
function LockIcon({ size = 22 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg> }

function Brand() { return <a className="brand" href="/" aria-label="Saath home"><span className="brand-mark"><PinIcon size={28} /></span><span>Saath</span></a> }

function AuthScreen({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [phone, setPhone] = useState('9876543210')
  const [otp, setOtp] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [error, setError] = useState('')
  const sendCode = () => { if (phone.replace(/\D/g, '').length < 10) { setError('Enter a 10-digit mobile number for this demo.'); return } setError(''); setCodeSent(true) }
  const verify = () => { if (otp !== '123456') { setError('Use the demo code 123456.'); return } localStorage.setItem('saath_authenticated', 'true'); onAuthenticated() }
  return <main className="app-shell"><section className="mobile-app auth-app"><header className="auth-header"><Brand /><span className="auth-lock"><LockIcon size={18} /> Test-only setup</span></header><div className="auth-content"><div className="auth-icon"><LockIcon size={35} /></div><h1>Set up a demo account</h1><p>Use a test number to show how Saath will protect trusted people and location-sharing history.</p>{!codeSent ? <label className="auth-label">Test mobile number<input className="auth-input" inputMode="numeric" placeholder="98765 43210" value={phone} onChange={(event) => setPhone(event.target.value)} /></label> : <label className="auth-label">Demo verification code<input className="auth-input" inputMode="numeric" placeholder="123456" value={otp} onChange={(event) => setOtp(event.target.value)} /></label>}{error && <p className="auth-error" role="alert">{error}</p>}{!codeSent ? <button className="primary-button auth-button" onClick={sendCode}>Send demo code <span aria-hidden="true">→</span></button> : <><div className="demo-code">Test number: <strong>+91 {phone}</strong><br />Demo OTP: <strong>123456</strong></div><button className="primary-button auth-button" onClick={verify}>Verify demo account <span aria-hidden="true">→</span></button></>}<p className="auth-footnote">Test only: no real SMS is sent, no account is created, and no phone number leaves this browser.</p></div></section></main>
}

function SetupHeader({ step, onBack }: { step: SetupStep; onBack: () => void }) { return <header className="setup-topbar"><button className="back-button" onClick={onBack} aria-label="Go back" disabled={step === 1}><BackIcon /></button><Brand /><span className="setup-count">{step} of 3</span></header> }
function Stepper({ step }: { step: SetupStep }) { const labels = ['Language', 'Trusted people', 'Connect tools']; return <div className="setup-stepper" aria-label={`Setup step ${step} of 3`}>{labels.map((label, index) => { const number = index + 1; return <div className={`setup-step ${number === step ? 'active' : number < step ? 'complete' : ''}`} key={label}><span className="setup-step-marker">{number < step ? <CheckIcon size={15} /> : number}</span><span>{label}</span></div> })}</div> }
function SetupFooter({ label, onContinue }: { label: string; onContinue: () => void }) { return <div className="setup-footer"><div className="privacy-note"><LockIcon size={21} /><span>Your choices stay on this device in this prototype.</span></div><button className="primary-button setup-continue" onClick={onContinue}>{label}<span aria-hidden="true">→</span></button></div> }

function SetupScreen({ language, setLanguage, selectedContacts, toggleContact, contactsImported, importContacts, connections, connectTool, finishSetup, step, setStep }: { language: string; setLanguage: (value: string) => void; selectedContacts: string[]; toggleContact: (name: string) => void; contactsImported: boolean; importContacts: () => void; connections: Connections; connectTool: (key: keyof Connections) => void; finishSetup: () => void; step: SetupStep; setStep: (step: SetupStep) => void }) {
  return <main className="app-shell"><section className="mobile-app setup-app"><SetupHeader step={step} onBack={() => setStep(Math.max(1, step - 1) as SetupStep)} /><div className="setup-content">
    {step === 1 && <><div className="setup-copy"><h1>Let’s set up Saath</h1><p>A few choices now make hands-free location sharing safer later.</p></div><Stepper step={1} /><section className="setup-section"><h2>How would you like to speak to Saath?</h2><div className="choice-list">{languages.map((option) => <button className={`choice-row ${language === option ? 'selected' : ''}`} key={option} onClick={() => setLanguage(option)} aria-pressed={language === option}><span><strong>{option}</strong><small>{option === 'English' ? 'Talk to Saath in English.' : option === 'हिंदी' ? 'Saath से हिंदी में बात करें।' : 'Talk to Saath in a mix of Hindi and English.'}</small></span><span className="choice-radio">{language === option && <CheckIcon size={18} />}</span></button>)}</div></section><SetupFooter label="Continue" onContinue={() => setStep(2)} /></>}
    {step === 2 && <><div className="setup-copy"><h1>Import demo contacts</h1><p>For this prototype, Saath imports a safe test contact list instead of reading a real phone address book.</p></div><Stepper step={2} /><section className="setup-section"><h2>{contactsImported ? 'Choose your trusted people' : 'Ready to import?'}</h2>{!contactsImported ? <><div className="import-demo-card"><PeopleIcon size={28} /><div><strong>4 test contacts ready</strong><span>Names, relationships, and numbers are fictional.</span></div></div><button className="primary-button import-button" onClick={importContacts}>Import demo contacts <span aria-hidden="true">→</span></button></> : <><p className="contact-source">Imported contacts <span>Test data only</span></p><div className="choice-list contact-choice-list">{contacts.map((contact) => { const checked = selectedContacts.includes(contact.name); return <button className={`contact-choice ${checked ? 'selected' : ''}`} key={contact.name} onClick={() => toggleContact(contact.name)} aria-pressed={checked}><span className={`contact-avatar ${contact.tone}`}>{contact.initials}</span><span className="contact-details"><strong>{contact.name}</strong><small>{contact.relation} · {contact.phone}</small></span><span className="choice-radio">{checked && <CheckIcon size={18} />}</span></button> })}</div><p className="setup-hint">Only people you explicitly select can receive a location.</p></>}</section>{contactsImported && <SetupFooter label="Continue" onContinue={() => setStep(3)} />}</>}
    {step === 3 && <><div className="setup-copy"><h1>Connect Saath’s tools</h1><p>These permissions help Saath share the right location with the right person.</p></div><Stepper step={3} /><section className="setup-section"><h2>Ready when you are</h2><div className="tool-list">{([{ key: 'microphone', title: 'Microphone', copy: 'Let Saath hear your voice commands.', action: 'Allow microphone' }, { key: 'location', title: 'Location', copy: 'Find your current location when you ask.', action: 'Allow location' }, { key: 'whatsapp', title: 'WhatsApp demo', copy: 'Connect the messaging channel for this prototype.', action: 'Connect WhatsApp' }] as Array<{ key: keyof Connections; title: string; copy: string; action: string }>).map((tool) => <div className={`tool-row ${connections[tool.key] ? 'connected' : ''}`} key={tool.key}><span className="tool-symbol">{tool.key === 'microphone' ? <MicIcon size={22} /> : tool.key === 'location' ? <PinIcon size={22} /> : <PeopleIcon size={22} />}</span><span className="tool-copy"><strong>{tool.title}</strong><small>{connections[tool.key] ? 'Connected for this prototype.' : tool.copy}</small></span><button className="tool-action" onClick={() => connectTool(tool.key)}>{connections[tool.key] ? <><CheckIcon size={15} />Ready</> : tool.action}</button></div>)}</div></section><SetupFooter label="Finish setup" onContinue={finishSetup} /></>}
  </div></section></main>
}

function TrustedPeopleTab({ selectedContacts, onToggle }: { selectedContacts: string[]; onToggle: (name: string) => void }) {
  return <section className="tab-page"><div className="tab-heading"><div><h1>Trusted people</h1><p>Add or remove who Saath can contact.</p></div><span className="tab-count">{selectedContacts.length} selected</span></div><div className="security-callout"><LockIcon size={20} /><span>Saath never sends to an unselected contact.</span></div><div className="people-manager">{contacts.map((contact) => { const selected = selectedContacts.includes(contact.name); return <div className={`manager-row ${selected ? 'is-selected' : ''}`} key={contact.name}><div className={`contact-avatar ${contact.tone}`}>{contact.initials}</div><div className="contact-details"><strong>{contact.name}</strong><span>{contact.relation} · {contact.phone}</span></div><button className={selected ? 'remove-person' : 'add-person'} onClick={() => onToggle(contact.name)}>{selected ? 'Remove' : 'Add'}</button></div> })}</div><p className="tab-footnote">In the final product, this list will come from the user’s phone contacts after explicit permission.</p></section>
}

function ActivityTab({ activity }: { activity: ActivityRecord[] }) {
  return <section className="tab-page"><div className="tab-heading"><div><h1>Activity</h1><p>A private record of Saath actions on this device.</p></div><ActivityIcon size={27} /></div><div className="activity-list">{activity.length ? activity.map((item) => <div className="activity-row" key={item.id}><span className={`activity-marker ${item.tone}`}><CheckIcon size={15} /></span><div><strong>{item.title}</strong><span>{item.detail}</span></div></div>) : <div className="activity-empty"><ActivityIcon size={30} /><strong>No activity yet</strong><span>Your location-sharing actions will appear here.</span></div>}</div><p className="tab-footnote">Prototype activity stays in this browser and is not sent anywhere.</p></section>
}

function HomeScreen({ language, setLanguage, selectedContacts, onToggleContact, activity, onActivity, onRestart }: { language: string; setLanguage: (value: string) => void; selectedContacts: string[]; onToggleContact: (name: string) => void; activity: ActivityRecord[]; onActivity: (record: Omit<ActivityRecord, 'id'>) => void; onRestart: () => void }) {
  const [languageOpen, setLanguageOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<AppTab>('home')
  const [isArmed, setIsArmed] = useState(false)
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('idle')
  const [transcript, setTranscript] = useState('')
  const [voiceError, setVoiceError] = useState('')
  const [matchResult, setMatchResult] = useState<MatchResult>({ status: 'idle', duration: 30 })
  const [locationState, setLocationState] = useState<LocationState>({ status: 'unknown' })
  const [shareState, setShareState] = useState<ShareState>({ status: 'idle', duration: 30 })
  const [now, setNow] = useState(Date.now())
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const processTranscriptRef = useRef<(value: string) => void>(() => undefined)
  const isArmedRef = useRef(false)
  const heardRef = useRef(false)
  const restartTimerRef = useRef<number | null>(null)
  const commandTimerRef = useRef<number | null>(null)
  const speechTranscriptRef = useRef('')
  const followUpTranscriptRef = useRef('')
  const matchResultRef = useRef<MatchResult>(matchResult)
  const voicePromptRef = useRef('')
  const suppressRecognitionRef = useRef(false)
  const speakVoiceResponse = (message: string) => {
    if (!('speechSynthesis' in window)) return
    suppressRecognitionRef.current = true
    followUpTranscriptRef.current = ''
    clearCommandTimer()
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current)
    restartTimerRef.current = null
    try { recognitionRef.current?.stop() } catch { /* Recognition may already be stopped. */ }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(message)
    utterance.lang = language === 'हिंदी' ? 'hi-IN' : 'en-IN'
    utterance.rate = 0.95
    const resumeRecognition = () => {
      suppressRecognitionRef.current = false
      if (!isArmedRef.current || !recognitionRef.current) return
      try { recognitionRef.current.start() } catch { /* Recognition may already be restarting. */ }
    }
    utterance.onend = resumeRecognition
    utterance.onerror = resumeRecognition
    window.speechSynthesis.speak(utterance)
  }
  const updateMatchResult = (next: MatchResult) => { matchResultRef.current = next; setMatchResult(next) }
  matchResultRef.current = matchResult
  const stopSharing = (message = 'Location sharing stopped.') => {
    setShareState((current) => ({ ...current, status: 'stopped', endsAt: undefined }))
    onActivity({ title: 'Location sharing stopped', detail: 'Saath stopped the active sharing session.', tone: 'neutral' })
    setVoiceError(message)
  }

  const requestLocation = () => {
    setLocationState({ status: 'requesting' })
    setVoiceError('')
    if (!navigator.geolocation) { setLocationState({ status: 'denied', error: 'Location is not available in this browser.' }); setVoiceError('Location is not available in this browser.'); return }
    navigator.geolocation.getCurrentPosition((position) => { setLocationState({ status: 'ready', latitude: position.coords.latitude, longitude: position.coords.longitude }); setVoiceError('') }, () => { setLocationState({ status: 'denied', error: 'Location permission was not granted.' }); setVoiceError('Location permission was blocked. Allow it in your browser, then try the command again.') }, { enableHighAccuracy: true, timeout: 10000 })
  }
  const useDemoLocation = () => { setLocationState({ status: 'ready', latitude: 28.6139, longitude: 77.209 }); setVoiceError('Using the fictional demo location for this prototype.') }

  const clearCommandTimer = () => { if (commandTimerRef.current !== null) window.clearTimeout(commandTimerRef.current); commandTimerRef.current = null }
  const stopListeningAfterCommand = () => { isArmedRef.current = false; clearCommandTimer(); if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current); restartTimerRef.current = null; recognitionRef.current?.stop(); setIsArmed(false); setVoiceMode('heard') }
  const stopArmedMode = () => { isArmedRef.current = false; heardRef.current = false; suppressRecognitionRef.current = false; clearCommandTimer(); speechTranscriptRef.current = ''; followUpTranscriptRef.current = ''; voicePromptRef.current = ''; window.speechSynthesis?.cancel(); if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current); restartTimerRef.current = null; recognitionRef.current?.stop(); setIsArmed(false); setVoiceMode('idle'); setTranscript(''); updateMatchResult({ status: 'idle', duration: 30 }); setVoiceError('') }
  const processTranscript = (cleanTranscript: string) => {
    const normalized = normalizeName(cleanTranscript)
    const trustedContacts = contacts.filter((contact) => selectedContacts.includes(contact.name))
    const currentMatchResult = matchResultRef.current
    setTranscript(cleanTranscript)
    if (/\bstop\s+(sharing|share)\b|\bstop\s+sharing\s+my\s+location\b|(?:location|live location)\s+(?:share\s+)?(?:band|banda|khatam)\s+(?:karo|kijiye)?|(?:लोकेशन|शेयरिंग).*(?:बंद|रोक)/i.test(cleanTranscript)) { stopSharing('Location sharing stopped by voice command.'); heardRef.current = true; setVoiceMode('heard'); return }
    if (heardRef.current && ['uncertain', 'incomplete', 'not-found'].includes(currentMatchResult.status)) {
      const duration = parseDurationReply(cleanTranscript)
      const candidatePool = currentMatchResult.status === 'uncertain' && currentMatchResult.candidates?.length ? currentMatchResult.candidates : trustedContacts
      const spokenNameCandidates = candidatePool.filter((contact) => contactMatches(contact, normalized))
      const requestedNameCandidates = trustedContacts.filter((contact) => contactMatches(contact, currentMatchResult.requestedName || ''))
      const nameCandidates = spokenNameCandidates.length ? spokenNameCandidates : requestedNameCandidates

      if (spokenNameCandidates.length === 1) {
        const candidate = spokenNameCandidates[0]
        if (duration || currentMatchResult.duration) {
          const resolvedDuration = duration || currentMatchResult.duration
          updateMatchResult({ status: 'matched', requestedName: candidate.name, duration: resolvedDuration, contact: candidate })
          stopListeningAfterCommand()
        } else {
          updateMatchResult({ status: 'incomplete', requestedName: candidate.name, duration: 0 })
        }
        return
      }

      if (spokenNameCandidates.length > 1) {
        updateMatchResult({ status: 'uncertain', requestedName: currentMatchResult.requestedName, duration: duration || currentMatchResult.duration, candidates: spokenNameCandidates })
        return
      }

      if (duration) {
        if (nameCandidates.length === 1) {
          updateMatchResult({ status: 'matched', requestedName: nameCandidates[0].name, duration, contact: nameCandidates[0] })
          stopListeningAfterCommand()
        } else if (nameCandidates.length > 1) {
          updateMatchResult({ status: 'uncertain', requestedName: currentMatchResult.requestedName, duration, candidates: nameCandidates })
        } else {
          updateMatchResult({ status: 'not-found', requestedName: currentMatchResult.requestedName, duration })
        }
        return
      }
    }
    const wakePhraseDetected = /\b(?:hey\s+)?saath\b|(?:हे|हाय)\s+साथ/i.test(cleanTranscript)
    const directLocationCommand = /(?:live\s+location|current\s+location|location|लोकेशन|जगह)/i.test(cleanTranscript) && /\b(?:to|ko)\b|को/i.test(cleanTranscript)
    if (wakePhraseDetected || directLocationCommand || heardRef.current) {
      heardRef.current = true
      setVoiceMode('heard')
      const result = parseVoiceCommand(cleanTranscript, trustedContacts)
      if (result.status !== 'idle') {
        if (['uncertain', 'incomplete', 'not-found'].includes(result.status)) followUpTranscriptRef.current = ''
        updateMatchResult(result)
        if (result.status === 'matched') stopListeningAfterCommand()
      }
    } else if (!heardRef.current) setVoiceMode('armed')
  }
  processTranscriptRef.current = processTranscript

  const startArmedMode = () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    setVoiceError(''); setTranscript(''); updateMatchResult({ status: 'idle', duration: 30 }); setShareState({ status: 'idle', duration: 30 }); heardRef.current = false; suppressRecognitionRef.current = false; voicePromptRef.current = ''; followUpTranscriptRef.current = ''; window.speechSynthesis?.cancel(); clearCommandTimer(); speechTranscriptRef.current = ''
    if (!Recognition) { setVoiceMode('fallback'); setVoiceError('Live speech input is not available in this browser. Try the demo command below.'); return }
    if (!recognitionRef.current) { const recognition = new Recognition(); recognition.continuous = true; recognition.interimResults = true; recognition.lang = language === 'हिंदी' ? 'hi-IN' : 'en-IN'; recognition.onstart = () => { setIsArmed(true); setVoiceMode('armed') }; recognition.onresult = (event) => { let finalTranscript = speechTranscriptRef.current; let interimTranscript = ''; let currentUtterance = ''; for (let index = event.resultIndex; index < event.results.length; index += 1) { const result = event.results[index]; const text = result[0].transcript.trim(); if (!text) continue; currentUtterance = `${currentUtterance} ${text}`.trim(); if (result.isFinal) finalTranscript = `${finalTranscript} ${text}`.trim(); else interimTranscript = `${interimTranscript} ${text}`.trim() } speechTranscriptRef.current = finalTranscript; const nextTranscript = `${finalTranscript} ${interimTranscript}`.trim(); if (!nextTranscript) return; setTranscript(nextTranscript); clearCommandTimer(); const isFollowUp = ['uncertain', 'incomplete', 'not-found'].includes(matchResultRef.current.status); let transcriptToProcess = nextTranscript; if (isFollowUp) { if (currentUtterance) followUpTranscriptRef.current = `${followUpTranscriptRef.current} ${currentUtterance}`.trim(); transcriptToProcess = followUpTranscriptRef.current || nextTranscript } else { followUpTranscriptRef.current = '' } commandTimerRef.current = window.setTimeout(() => { processTranscriptRef.current(transcriptToProcess) }, 2000) }; recognition.onerror = (event) => { if (event.error === 'no-speech') return; clearCommandTimer(); isArmedRef.current = false; setIsArmed(false); setVoiceMode('error'); setVoiceError(event.error === 'not-allowed' ? 'Microphone access was blocked. Allow it in your browser, then try again.' : 'Saath could not hear that. Try arming voice mode again.') }; recognition.onend = () => { if (!isArmedRef.current || suppressRecognitionRef.current) return; restartTimerRef.current = window.setTimeout(() => { try { recognition.start() } catch { /* Recognition is already restarting. */ } }, 220) }; recognitionRef.current = recognition }
    isArmedRef.current = true; setIsArmed(true); setVoiceMode('armed'); try { recognitionRef.current.start() } catch { /* The browser is already starting. */ }
  }
  const handleDemoCommand = () => { isArmedRef.current = false; heardRef.current = true; voicePromptRef.current = ''; followUpTranscriptRef.current = ''; window.speechSynthesis?.cancel(); clearCommandTimer(); speechTranscriptRef.current = ''; setIsArmed(false); setVoiceError('Demo command loaded. Requesting your current location for 5 minutes…'); processTranscriptRef.current('Hey Saath, send my live location to Didi for 5 minutes.') }
  useEffect(() => () => { isArmedRef.current = false; window.speechSynthesis?.cancel(); clearCommandTimer(); if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current); recognitionRef.current?.stop() }, [])
  useEffect(() => {
    if (!['uncertain', 'incomplete', 'not-found'].includes(matchResult.status)) return
    const candidateNames = matchResult.candidates?.map((contact) => contact.name).join('|') || ''
    const promptKey = `${language}:${matchResult.status}:${matchResult.requestedName || ''}:${candidateNames}:${matchResult.duration}`
    if (voicePromptRef.current === promptKey) return
    voicePromptRef.current = promptKey
    const prompt = language === 'हिंदी'
      ? matchResult.status === 'uncertain'
        ? `मुझे ${matchResult.requestedName} नाम के ये trusted people मिले: ${matchResult.candidates?.map((contact) => contact.name).join(' या ')}। कृपया पूरा नाम बोलें।`
        : matchResult.status === 'incomplete'
          ? 'आप कितनी देर तक लोकेशन साझा करना चाहते हैं? उदाहरण के लिए, पाँच मिनट कहें।'
          : 'यह व्यक्ति आपके trusted people में नहीं है। कृपया सही नाम बोलें।'
      : language === 'Hinglish'
        ? matchResult.status === 'uncertain'
          ? `Mujhe ${matchResult.requestedName} naam ke ye trusted people mile: ${matchResult.candidates?.map((contact) => contact.name).join(' ya ')}. Please exact full name boliye.`
          : matchResult.status === 'incomplete'
            ? 'Location kitni der share karni hai? Please duration boliye, jaise five minutes.'
            : 'Yeh person aapke trusted people mein nahi hai. Please exact name boliye.'
        : matchResult.status === 'uncertain'
          ? `I found more than one trusted person named ${matchResult.requestedName}: ${matchResult.candidates?.map((contact) => contact.name).join(' or ')}. Please say the exact full name.`
          : matchResult.status === 'incomplete'
            ? 'How long should I share your location? Please say a duration, for example five minutes.'
            : 'That person is not in your trusted people list. Please say the exact name.'
    speakVoiceResponse(prompt)
  }, [language, matchResult.status, matchResult.requestedName, matchResult.candidates, matchResult.duration])
  useEffect(() => { if (matchResult.status === 'matched' && locationState.status === 'unknown') requestLocation() }, [matchResult.status, matchResult.contact?.name])
  useEffect(() => { if (matchResult.status !== 'matched' || locationState.status !== 'ready' || shareState.status !== 'idle') return; setShareState({ status: 'sending', contact: matchResult.contact, duration: matchResult.duration }); const timer = window.setTimeout(() => { setShareState({ status: 'sent', contact: matchResult.contact, duration: matchResult.duration, endsAt: Date.now() + matchResult.duration * 60 * 1000 }); onActivity({ title: `Location shared with ${matchResult.contact?.name}`, detail: `WhatsApp demo · ${matchResult.duration} minutes`, tone: 'success' }) }, 700); return () => window.clearTimeout(timer) }, [matchResult.status, matchResult.contact?.name, matchResult.duration, locationState.status])
  useEffect(() => { if (shareState.status !== 'sent' || !shareState.endsAt) return; const timer = window.setInterval(() => { const current = Date.now(); setNow(current); if (current >= shareState.endsAt!) { setShareState((state) => state.status === 'sent' ? { ...state, status: 'expired', endsAt: undefined } : state); onActivity({ title: 'Location sharing expired', detail: 'The sharing timer ended safely.', tone: 'neutral' }) } }, 1000); return () => window.clearInterval(timer) }, [shareState.status, shareState.endsAt])

  const remainingSeconds = shareState.endsAt ? Math.max(0, Math.ceil((shareState.endsAt - now) / 1000)) : 0
  const remainingLabel = `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, '0')}`
  const voiceState = matchResult.status === 'matched' ? 'Recipient matched' : matchResult.status === 'uncertain' ? 'Listening for clarification' : matchResult.status === 'incomplete' ? 'Listening for duration' : matchResult.status === 'not-found' ? 'Listening for a trusted person' : voiceMode === 'armed' ? 'Listening for “Hey Saath”' : voiceMode === 'heard' ? 'Wake phrase detected' : voiceMode === 'fallback' ? 'Demo mode ready' : voiceMode === 'error' ? 'Voice mode needs attention' : 'Ready when you are'
  const showDemo = !isArmed && matchResult.status === 'idle'
  const showTranscript = Boolean(transcript) && (matchResult.status === 'idle' || matchResult.status === 'matched')
  const showVisualMismatchFallback = !('speechSynthesis' in window) && ['uncertain', 'incomplete', 'not-found'].includes(matchResult.status)
  const coordinateLabel = locationState.status === 'ready' ? `${locationState.latitude?.toFixed(4)}, ${locationState.longitude?.toFixed(4)}` : locationState.status === 'requesting' ? 'Finding your current location…' : locationState.status === 'denied' ? 'Location access needed' : 'Captured when you make a request'

  if (activeTab !== 'home') return <main className="app-shell"><section className="mobile-app" aria-label="Saath mobile app"><header className="mobile-topbar"><Brand /><div className="header-actions"><div className="language-wrap"><button className="language-button" aria-haspopup="listbox" aria-expanded={languageOpen} onClick={() => setLanguageOpen((open) => !open)}>{language}<ChevronDown /></button>{languageOpen && <div className="language-menu" role="listbox" aria-label="Choose language">{languages.map((option) => <button key={option} role="option" aria-selected={language === option} onClick={() => { setLanguage(option); setLanguageOpen(false) }}>{option}{language === option && <CheckIcon size={15} />}</button>)}</div>}</div><button className="restart-demo-button" onClick={onRestart} aria-label="Restart demo" title="Restart demo">↻</button></div></header><div className="mobile-content tab-content">{activeTab === 'trusted' ? <TrustedPeopleTab selectedContacts={selectedContacts} onToggle={onToggleContact} /> : <ActivityTab activity={activity} />}</div><nav className="bottom-nav" aria-label="Primary navigation"><button className="nav-item" onClick={() => setActiveTab('home')}><HomeIcon /><span>Home</span></button><button className={`nav-item ${activeTab === 'trusted' ? 'active' : ''}`} onClick={() => setActiveTab('trusted')}><PeopleIcon /><span>Trusted people</span></button><button className={`nav-item ${activeTab === 'activity' ? 'active' : ''}`} onClick={() => setActiveTab('activity')}><ActivityIcon /><span>Activity</span></button></nav></section></main>

  return <main className="app-shell"><section className="mobile-app" aria-label="Saath mobile app"><header className="mobile-topbar"><Brand /><div className="header-actions"><div className="language-wrap"><button className="language-button" aria-haspopup="listbox" aria-expanded={languageOpen} onClick={() => setLanguageOpen((open) => !open)}>{language}<ChevronDown /></button>{languageOpen && <div className="language-menu" role="listbox" aria-label="Choose language">{languages.map((option) => <button key={option} role="option" aria-selected={language === option} onClick={() => { setLanguage(option); setLanguageOpen(false) }}>{option}{language === option && <CheckIcon size={15} />}</button>)}</div>}</div><button className="restart-demo-button" onClick={onRestart} aria-label="Restart demo" title="Restart demo">↻</button></div></header><div className="mobile-content"><section className="intro"><h1>Good evening, Akansha</h1><p>Share your location safely, just by speaking.</p></section>
    <section className={`voice-card ${isArmed ? 'is-listening' : ''} ${(voiceMode === 'heard' || matchResult.status === 'matched') ? 'is-heard' : ''}`} aria-label="Armed voice mode"><div className="voice-orbit orbit-one" /><div className="voice-orbit orbit-two" /><button className="mic-button" onClick={isArmed ? stopArmedMode : startArmedMode} aria-label={isArmed ? 'Stop listening' : 'Arm Saath'}><MicIcon /></button><div className={`voice-state ${matchResult.status === 'matched' ? 'is-success' : ''}`} aria-live="polite">{voiceState}</div><p className="voice-note">{isArmed ? 'Keep Saath open while you speak.' : matchResult.status === 'matched' ? `Exact match: ${matchResult.contact?.name}. Location handoff is next.` : ['uncertain', 'incomplete', 'not-found'].includes(matchResult.status) ? 'Saath is replying by voice. Keep listening.' : voiceMode === 'heard' ? 'Saath heard the wake phrase. Now it is checking the recipient.' : 'Arm Saath, then say “Hey Saath” to begin.'}</p><button className="primary-button" onClick={isArmed ? stopArmedMode : startArmedMode}>{isArmed ? 'Stop listening' : 'Arm Saath'} <span aria-hidden="true">→</span></button>{showTranscript ? <div className="transcript-panel" role="status"><span className="transcript-label">I heard</span><span>“{transcript}”</span></div> : !transcript && <div className="command-example"><span className="command-icon"><MicIcon size={22} /></span><span>“Hey Saath, send my live location to Didi for 5 minutes.”</span></div>}{(matchResult.status === 'matched' || showVisualMismatchFallback) && <div className={`match-panel ${matchResult.status === 'matched' ? 'success' : 'warning'}`}><span className="match-label">{matchResult.status === 'matched' ? 'Safe match' : matchResult.status === 'uncertain' ? 'Clarification needed' : matchResult.status === 'incomplete' ? 'Duration needed' : 'No match'}</span>{matchResult.status === 'matched' && <><strong>{matchResult.contact?.name}</strong><span>Live location · {matchResult.duration} minutes</span></>}{matchResult.status === 'incomplete' && <span>“{matchResult.requestedName}” is ready, but Saath is waiting for an explicit duration.</span>}{matchResult.status === 'uncertain' && <span>Possible matches: {matchResult.candidates?.map((contact) => contact.name).join(' or ')}. Say the exact name to continue.</span>}{matchResult.status === 'not-found' && <span>“{matchResult.requestedName}” is not an exact trusted contact.</span>}</div>}{showDemo && <button className="demo-command" onClick={handleDemoCommand}>Run demo command</button>}</section>
    {voiceError && <p className="notice" role="alert">{voiceError}</p>}<section className={`location-card ${shareState.status === 'sent' ? 'share-active' : ''} ${locationState.status === 'denied' ? 'share-warning' : ''}`} aria-label="Location and sharing status"><div className="location-icon"><PinIcon size={28} /></div><div className="location-copy">{shareState.status === 'sent' ? <><strong>Sharing live location with {shareState.contact?.name}</strong><span>Live location · WhatsApp demo · {remainingLabel} remaining</span></> : shareState.status === 'sending' ? <><strong>Preparing live location for {shareState.contact?.name}</strong><span>Sending to this trusted person via WhatsApp demo…</span></> : shareState.status === 'expired' ? <><strong>Location sharing ended</strong><span>The timer expired safely.</span></> : shareState.status === 'stopped' ? <><strong>Location sharing stopped</strong><span>Saath is ready for your next request.</span></> : <><strong>{locationState.status === 'ready' ? 'Location captured' : locationState.status === 'denied' ? 'Location access needed' : 'Location ready for requests'}</strong><span>{coordinateLabel}</span></>}{locationState.status === 'ready' && shareState.status !== 'sent' && <a className="location-link" href={`https://maps.google.com/?q=${locationState.latitude},${locationState.longitude}`} target="_blank" rel="noreferrer">Open in Maps</a>}</div>{shareState.status === 'sent' ? <button className="stop-sharing-button" onClick={() => stopSharing()}>Stop sharing</button> : locationState.status === 'denied' ? <div className="location-actions"><button className="retry-location" onClick={requestLocation}>Try again</button><button className="demo-location" onClick={useDemoLocation}>Use demo location</button></div> : <CheckIcon size={21} />}</section>
    </div><nav className="bottom-nav" aria-label="Primary navigation"><button className="nav-item active" aria-current="page" onClick={() => setActiveTab('home')}><HomeIcon /><span>Home</span></button><button className="nav-item" onClick={() => setActiveTab('trusted')}><PeopleIcon /><span>Trusted people</span></button><button className="nav-item" onClick={() => setActiveTab('activity')}><ActivityIcon /><span>Activity</span></button></nav></section></main>
}

function App() {
  const [authenticated, setAuthenticated] = useState(() => { if (new URLSearchParams(window.location.search).get('reset') === '1') { clearDemoState(); window.history.replaceState({}, '', window.location.pathname) } return localStorage.getItem('saath_authenticated') === 'true' })
  const [screen, setScreen] = useState<Screen>(() => localStorage.getItem('saath_setup_complete') === 'true' ? 'home' : 'setup')
  const [setupStep, setSetupStep] = useState<SetupStep>(1)
  const [language, setLanguage] = useState(() => localStorage.getItem('saath_language') || 'English')
  const [selectedContacts, setSelectedContacts] = useState<string[]>(() => { const saved = localStorage.getItem('saath_contacts'); return saved ? JSON.parse(saved) as string[] : ['Amma'] })
  const [contactsImported, setContactsImported] = useState(() => localStorage.getItem('saath_contacts_imported') === 'true')
  const [activity, setActivity] = useState<ActivityRecord[]>(readSavedActivity)
  const [connections, setConnections] = useState<Connections>({ microphone: false, location: false, whatsapp: false })
  useEffect(() => { localStorage.setItem('saath_language', language); localStorage.setItem('saath_contacts', JSON.stringify(selectedContacts)) }, [language, selectedContacts])
  useEffect(() => { localStorage.setItem(activityStorageKey, JSON.stringify(activity)) }, [activity])
  const toggleContact = (name: string) => setSelectedContacts((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name])
  const addActivity = (record: Omit<ActivityRecord, 'id'>) => setActivity((current) => [{ ...record, id: Date.now() }, ...current])
  const restartDemo = () => { clearDemoState(); window.location.assign('/') }
  const connectTool = (key: keyof Connections) => { if (key === 'microphone' && navigator.mediaDevices?.getUserMedia) { navigator.mediaDevices.getUserMedia({ audio: true }).finally(() => setConnections((current) => ({ ...current, microphone: true }))); return } if (key === 'location' && navigator.geolocation) { navigator.geolocation.getCurrentPosition(() => setConnections((current) => ({ ...current, location: true })), () => setConnections((current) => ({ ...current, location: true }))); return } setConnections((current) => ({ ...current, [key]: true })) }
  const finishSetup = () => { localStorage.setItem('saath_setup_complete', 'true'); setScreen('home') }
  if (!authenticated) return <AuthScreen onAuthenticated={() => setAuthenticated(true)} />
  if (screen === 'setup') return <SetupScreen language={language} setLanguage={setLanguage} selectedContacts={selectedContacts} toggleContact={toggleContact} contactsImported={contactsImported} importContacts={() => { localStorage.setItem('saath_contacts_imported', 'true'); setContactsImported(true) }} connections={connections} connectTool={connectTool} finishSetup={finishSetup} step={setupStep} setStep={setSetupStep} />
  return <HomeScreen language={language} setLanguage={setLanguage} selectedContacts={selectedContacts} onToggleContact={toggleContact} activity={activity} onActivity={addActivity} onRestart={restartDemo} />
}

export default App
