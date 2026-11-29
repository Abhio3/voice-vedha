import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { SessionProvider } from './context/Session'
import './i18n'
import './index.css'
import { BankSelection } from './pages/BankSelection'
import { Conversation } from './pages/Conversation'
import { FormPreview } from './pages/FormPreview'
import { PastRecordings } from './pages/PastRecordings'
import { VoiceHome } from './pages/VoiceHome'
import { VoiceOnboarding } from './pages/VoiceOnboarding'
import { Welcome } from './pages/Welcome'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessionProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Welcome />} />
          <Route path="/language" element={<Welcome />} />
          <Route path="/banks" element={<BankSelection />} />
          <Route path="/ready" element={<VoiceOnboarding />} />
          <Route path="/speak" element={<VoiceHome />} />
          <Route path="/talk" element={<Conversation />} />
          <Route path="/preview" element={<FormPreview />} />
          <Route path="/history" element={<PastRecordings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </SessionProvider>
  </StrictMode>,
)
