import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { MicMark, Pill, Screen } from '../components/Ui'

const LANGS = [
  ['ta', 'தமிழ்'],
  ['en', 'English'],
  ['mr', 'मराठी'],
  ['hi', 'हिन्दी'],
  ['te', 'తెలుగు'],
] as const

export function Welcome() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  return (
    <Screen
      footer={
        <Pill onClick={() => navigate('/banks')}>{t('continue')}</Pill>
      }
    >
      <div className="flex flex-1 flex-col items-center pt-10 text-center">
        <MicMark className="h-36 w-36" />
        <h1 className="mt-6 text-4xl font-bold tracking-tight">{t('appName')}</h1>
        <p className="mt-3 text-2xl font-semibold leading-snug">{t('welcome.tagline')}</p>
        <p className="mt-3 max-w-xs text-lg text-muted">{t('welcome.explain')}</p>
        <p className="mt-2 text-sm text-muted">{t('welcome.demo')}</p>
        <div className="mt-8 grid w-full gap-3" role="radiogroup" aria-label={t('welcome.tagline')}>
          {LANGS.map(([code, label]) => {
            const selected = i18n.language.startsWith(code)
            return (
              <button
                key={code}
                role="radio"
                aria-checked={selected}
                onClick={() => void i18n.changeLanguage(code)}
                className={`h-14 rounded-full text-lg font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal ${selected ? 'bg-royal text-white' : 'bg-soft text-ink'}`}
              >
                {label}
              </button>
            )
          })}
        </div>
        </div>
    </Screen>
  )
}
