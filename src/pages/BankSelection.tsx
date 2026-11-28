import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Pill, Screen, TextButton } from '../components/Ui'
import { useSession } from '../context/Session'

export function BankSelection() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { banks, selectedIds, toggleBank, addCustom } = useSession()
  const [query, setQuery] = useState('')
  const [other, setOther] = useState('')
  const [hint, setHint] = useState('')
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return banks.filter((bank) => !q || bank.name.toLowerCase().includes(q))
  }, [banks, query])

  function go() {
    if (!selectedIds.length && !other.trim()) {
      setHint(t('banks.needOne'))
      return
    }
    if (other.trim()) addCustom(other.trim())
    if (!selectedIds.length && !other.trim()) return
    navigate('/ready')
  }

  return (
    <Screen footer={<Pill onClick={go}>{t('continue')}</Pill>}>
      <TextButton className="mt-4 self-start px-0" onClick={() => navigate('/')}>
        {t('back')}
      </TextButton>
      <h1 className="mt-2 text-3xl font-bold leading-tight">{t('banks.title')}</h1>
      <p className="mt-2 text-muted">{t('banks.support')}</p>
      <p className="mt-3 font-semibold text-royal">{t('selected', { count: selectedIds.length })}</p>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('search')}
        className="mt-4 h-14 w-full rounded-full bg-soft px-5 text-lg outline-none focus:outline focus:outline-2 focus:outline-royal"
      />
      <div className="mt-4 grid gap-2 pb-4">
        {visible.map((bank) => {
          const on = selectedIds.includes(bank.id)
          return (
            <button
              key={bank.id}
              aria-pressed={on}
              onClick={() => toggleBank(bank.id)}
              className={`min-h-14 rounded-3xl px-5 py-3 text-left text-lg font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal ${on ? 'bg-royal text-white' : 'bg-soft text-ink'}`}
            >
              {bank.name}
            </button>
          )
        })}
        <div className="rounded-3xl bg-soft p-4">
          <p className="font-semibold">{t('banks.other')}</p>
          <div className="mt-3 flex gap-2">
            <input
              value={other}
              onChange={(event) => setOther(event.target.value)}
              placeholder={t('banks.placeholder')}
              className="h-12 min-w-0 flex-1 rounded-full bg-white px-4 outline-none focus:outline focus:outline-2 focus:outline-royal"
            />
            <button
              className="h-12 rounded-full bg-white px-4 font-semibold text-royal"
              onClick={() => {
                if (!other.trim()) {
                  setHint(t('banks.needName'))
                  return
                }
                addCustom(other.trim())
                setOther('')
                setHint('')
              }}
            >
              {t('add')}
            </button>
          </div>
        </div>
      </div>
      {hint ? <p className="pb-3 text-danger">{hint}</p> : null}
    </Screen>
  )
}
