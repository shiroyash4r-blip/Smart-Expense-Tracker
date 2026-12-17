import { createWorker } from 'tesseract.js'
import type { SlipExtraction } from '../types'
import { supabase } from './supabase'

export async function readSlip(file: File, onProgress?: (n: number) => void) {
  const worker = await createWorker('tha+eng', 1, {
    logger: m => { if (m.status === 'recognizing text') onProgress?.(Math.round(m.progress * 100)) }
  })
  try {
    const result = await worker.recognize(file)
    const text = result.data.text
    const { data: sessionData } = await supabase!.auth.getSession()
    const token = sessionData.session?.access_token
    if (!token) throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่')
    const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) || ''
    const response = await fetch(`${apiBase}/api/analyze-slip`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ocrText: text })
    })
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `AI service unavailable (${response.status})`)
    return { text, extraction: await response.json() as SlipExtraction }
  } finally { await worker.terminate() }
}
