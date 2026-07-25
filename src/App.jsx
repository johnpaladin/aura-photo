import { useEffect, useMemo, useState } from 'react'
import Backdrop from './components/Backdrop.jsx'
import BirthdayGate from './components/BirthdayGate.jsx'
import Stage from './components/Stage.jsx'
import ResultView from './components/ResultView.jsx'
import { buildAura } from './lib/palette.js'
import { getCameraSupport } from './lib/env.js'

export default function App() {
  const [step, setStep] = useState('intro') // intro | stage | result
  const [birthdate, setBirthdate] = useState('')
  const [mode, setMode] = useState('camera') // camera | upload
  const [imageSrc, setImageSrc] = useState(null)
  const [result, setResult] = useState(null)

  const support = useMemo(() => getCameraSupport(), [])
  const aura = useMemo(() => (birthdate ? buildAura(birthdate) : null), [birthdate])

  // 產生出來的 objectURL 要記得回收，連拍多張才不會一直吃記憶體
  useEffect(() => () => result && URL.revokeObjectURL(result.url), [result])
  useEffect(() => () => imageSrc && URL.revokeObjectURL(imageSrc), [imageSrc])

  const startCamera = (date) => {
    setBirthdate(date)
    setMode('camera')
    setStep('stage')
  }

  const startUpload = (file, date) => {
    setBirthdate(date)
    setImageSrc(URL.createObjectURL(file))
    setMode('upload')
    setStep('stage')
  }

  const backToIntro = () => {
    setStep('intro')
    setResult(null)
  }

  return (
    <main className="grain relative min-h-dvh">
      {/* 背景光只在照片產生後才染上色盤。在此之前保持中性，
          否則一輸入生日背景就變色，等於提前劇透。 */}
      <Backdrop aura={step === 'result' ? aura : null} />

      {step === 'intro' && (
        <BirthdayGate support={support} onStart={startCamera} onUpload={startUpload} />
      )}

      {step === 'stage' && aura && (
        <Stage
          aura={aura}
          mode={mode}
          imageSrc={imageSrc}
          onResult={(r) => {
            setResult(r)
            setStep('result')
          }}
          onBack={backToIntro}
        />
      )}

      {step === 'result' && aura && result && (
        <ResultView aura={aura} result={result} onRetake={() => setStep('stage')} />
      )}
    </main>
  )
}
