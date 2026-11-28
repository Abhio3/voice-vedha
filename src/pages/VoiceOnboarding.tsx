import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router-dom'
import { MicMark, Pill, Screen, TextButton } from '../components/Ui'
import { useSession } from '../context/Session'
import { aiConfigured } from '../services/ai'

export function VoiceOnboarding() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { selectedIds } = useSession()
  const [cloud, setCloud] = useState<boolean | null>(null)
  useEffect(() => {
    void aiConfigured().then(setCloud)
  }, [])
  if (!selectedIds.length) return <Navigate to="/banks" replace />
  return (
    <Screen footer={<Pill onClick={() => navigate('/speak')}>{t('ready.start')}</Pill>}>
      <TextButton className="mt-4 self-start px-0" onClick={() => navigate('/banks')}>
        {t('back')}
      </TextButton>
      <div className="flex flex-col items-center pt-4 text-center">
        <MicMark className="h-32 w-32" />
        <h1 className="mt-6 text-3xl font-bold leading-tight">{t('ready.title')}</h1>
        <p className="mt-3 text-lg text-muted">{t('ready.support')}</p>
      </div>
      <ul className="mt-6 grid gap-3 text-left text-lg">
        {(['ex1', 'ex2', 'ex3', 'ex4'] as const).map((key) => (
          <li key={key} className="rounded-3xl bg-soft px-4 py-3">
            {t(`ready.${key}`)}
          </li>
        ))}
      </ul>
      <ul className="mt-6 grid gap-2 pb-4 text-muted">
        <li>{t('ready.p1')}</li>
        <li>{t('ready.p2')}</li>
        <li>{t('ready.p3')}</li>
        <li>{t('ready.p4')}</li>
      </ul>
      <p className="pb-4 text-sm text-muted">{cloud ? t('ready.aiOn') : t('ready.aiOff')}</p>
    </Screen>
  )
}
