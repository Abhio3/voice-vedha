import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DEFAULT_BANKS, type Bank } from '../features/banking/banks'
import { freshState, type EngineState } from '../features/conversation/engine'

export type SummaryItem = { label: string; value: string }
export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  summaryItems?: SummaryItem[]
}
export type Pending = { id: string; text: string; uncertain: boolean }
export type FormState = {
  engine: EngineState
  messages: ChatMessage[]
  historyId?: string
  pdfGenerated: boolean
  startedAt?: string
}

type SessionValue = {
  banks: Bank[]
  selectedIds: string[]
  toggleBank: (id: string) => void
  addCustom: (name: string, id?: string) => string
  setSelected: (ids: string[]) => void
  form: FormState
  setForm: (next: FormState) => void
  pending?: Pending
  setPending: (pending?: Pending) => void
  resetForm: () => void
  speechSpeed: number
  setSpeechSpeed: (speed: number) => void
}

const SessionContext = createContext<SessionValue | null>(null)
const emptyForm = (): FormState => ({ engine: freshState(), messages: [], pdfGenerated: false })

function loadBanks() {
  try {
    const raw = sessionStorage.getItem('vv-banks')
    if (!raw) return { banks: DEFAULT_BANKS, selectedIds: [] as string[] }
    const parsed = JSON.parse(raw) as { custom?: Bank[]; selectedIds?: string[] }
    const custom = (parsed.custom ?? []).filter((bank) => bank.id && bank.name && bank.match)
    return { banks: [...DEFAULT_BANKS, ...custom], selectedIds: parsed.selectedIds ?? [] }
  } catch {
    return { banks: DEFAULT_BANKS, selectedIds: [] as string[] }
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const initial = loadBanks()
  const [banks, setBanks] = useState<Bank[]>(initial.banks)
  const [selectedIds, setSelectedIds] = useState<string[]>(initial.selectedIds)
  const [form, setFormState] = useState<FormState>(emptyForm)
  const [pending, setPendingState] = useState<Pending>()
  const [speechSpeed, setSpeechSpeedState] = useState<number>(() => {
    const saved = localStorage.getItem('vv-speed')
    return saved ? Number(saved) || 1.0 : 1.0
  })

  function setSpeechSpeed(val: number) {
    setSpeechSpeedState(val)
    localStorage.setItem('vv-speed', String(val))
  }

  useEffect(() => {
    const custom = banks.filter((bank) => !DEFAULT_BANKS.some((item) => item.id === bank.id))
    sessionStorage.setItem('vv-banks', JSON.stringify({ custom, selectedIds }))
  }, [banks, selectedIds])

  const value = useMemo<SessionValue>(
    () => ({
      banks,
      selectedIds,
      toggleBank: (id) => setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id])),
      addCustom: (name, id) => {
        const bankId = id ?? `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bank'}`
        setBanks((current) => (current.some((bank) => bank.id === bankId) ? current : [...current, { id: bankId, name, match: [name] }]))
        setSelectedIds((current) => (current.includes(bankId) ? current : [...current, bankId]))
        return bankId
      },
      setSelected: setSelectedIds,
      form,
      setForm: setFormState,
      pending,
      setPending: setPendingState,
      resetForm: () => setFormState(emptyForm()),
      speechSpeed,
      setSpeechSpeed,
    }),
    [banks, selectedIds, form, pending, speechSpeed],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const value = useContext(SessionContext)
  if (!value) throw new Error('session')
  return value
}
