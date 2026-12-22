import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Hind Madurai, self-hosted (OFL): one family for the Latin and the Tamil.
import '@fontsource/hind-madurai/400.css'
import '@fontsource/hind-madurai/500.css'
import '@fontsource/hind-madurai/600.css'
import '@fontsource/hind-madurai/700.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/ui.css'
import './styles/app.css'
import './styles/checklist.css'
import './styles/runsheet.css'
import { ColorSchemeProvider } from './theme/ColorScheme'
import { ToastProvider } from './ui/Toast'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ColorSchemeProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </ColorSchemeProvider>
  </StrictMode>,
)
