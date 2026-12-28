'use client'

import { useEffect, useRef, useState } from 'react'

type Speech = {
  lang: string
  start: () => void
  abort: () => void
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onend: () => void
  onerror: () => void
}

export default function Dictate({ onText }: { onText: (s: string) => void }) {
  const [enabled, enable] = useState(false)
  const [status, setStatus] = useState('')
  const active = useRef<Speech | null>(null)
  function engine() {
    const w = window as Window & {
      SpeechRecognition?: new () => Speech
      webkitSpeechRecognition?: new () => Speech
    }
    return w.SpeechRecognition || w.webkitSpeechRecognition
  }
  useEffect(() => {
    enable(!!engine())
    return () => {
      active.current?.abort()
    }
  }, [])
  if (!enabled) return null
  function listen() {
    if (active.current) {
      active.current.abort()
      return
    }
    const Engine = engine()
    if (!Engine) return
    const speech = new Engine()
    speech.lang = 'ko-KR'
    speech.onresult = (e) => onText(e.results[0][0].transcript.slice(0, 500))
    speech.onend = () => {
      active.current = null
      setStatus((s) => (s === '듣는 중' ? '' : s))
    }
    speech.onerror = () => setStatus('음성 입력이 중단됐습니다. 직접 입력할 수 있습니다.')
    try {
      speech.start()
      active.current = speech
      setStatus('듣는 중')
    } catch {
      speech.onerror()
    }
  }
  return (
    <details className="text-xs text-slate-600">
      <summary className="cursor-pointer">한국어 음성 입력</summary>
      <p className="my-2">
        브라우저 음성 서비스에 소리가 전송될 수 있습니다. 개인정보 없이 문서 이름만 말씀하세요. 인식 결과가
        요청문을 대체합니다.
      </p>
      <button className="rounded-lg border p-2 font-semibold" onClick={listen}>
        {status === '듣는 중' ? '중지' : '음성 입력 시작'}
      </button>{' '}
      {status}
    </details>
  )
}
