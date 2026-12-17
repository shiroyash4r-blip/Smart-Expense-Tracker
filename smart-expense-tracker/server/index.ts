import express from 'express'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { z } from 'zod'
import dotenv from 'dotenv'
import { createClient } from '@supabase/supabase-js'
import rateLimit from 'express-rate-limit'
dotenv.config()

const app = express()
app.use(express.json({ limit: '2mb' }))
app.use('/api/', rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false }))
const authClient = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY) : null
const port = Number(process.env.PORT || 8787)
const schema = z.object({ ocrText: z.string().min(4).max(30000) })

app.get('/api/health', (_req, res) => res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) }))
app.post('/api/analyze-slip', async (req, res) => {
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'ข้อความ OCR ไม่ถูกต้อง' })
  const bearer = req.header('authorization') || ''
  const token = bearer.startsWith('Bearer ') ? bearer.slice(7) : ''
  if (!token || !authClient) return res.status(401).json({ error: 'ต้องเข้าสู่ระบบก่อนใช้บริการ AI' })
  const { data: authData, error: authError } = await authClient.auth.getUser(token)
  if (authError || !authData.user) return res.status(401).json({ error: 'เซสชันไม่ถูกต้องหรือหมดอายุ' })
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY บน Backend' })
  try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
    const model = genAI.getGenerativeModel({ model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' })
    const prompt = `คุณเป็นระบบแยกข้อมูลสลิปธนาคารไทย จงอ่านเฉพาะข้อมูลที่ปรากฏใน OCR ห้ามเดาหรือสร้างข้อมูลที่ไม่มี
ตอบเป็น JSON object เท่านั้นตาม schema:
{"is_bank_slip":boolean,"bank":string|null,"transaction_date":"YYYY-MM-DD"|null,"transaction_time":"HH:mm:ss"|null,"amount":number|null,"sender_name":string|null,"receiver_name":string|null,"sender_bank":string|null,"receiver_bank":string|null,"reference_no":string|null,"suggested_type":"income"|"expense"|"transfer"|null,"confidence":number,"warnings":string[]}
สำคัญ: หากไม่ชัดให้ null และเพิ่ม warnings; อย่าตัดสินประเภทรายการจากชื่อบุคคล; suggested_type ให้ null เว้นแต่ข้อความมีหลักฐานชัดเจนว่าบัญชีผู้ใช้เป็นผู้จ่าย/รับ/โอนภายใน (ซึ่ง OCR โดยมากไม่ทราบบริบทเจ้าของบัญชี จึงควร null); is_bank_slip ต้องพิจารณาว่ามีลักษณะสลิปธุรกรรมจริง ไม่ใช่แค่มีตัวเลขจำนวนเงิน
OCR:
${parsed.data.ocrText}`
    const result = await model.generateContent(prompt)
    const raw = result.response.text().replace(/```json|```/g, '').trim()
    const data = JSON.parse(raw)
    const clean = {
      is_bank_slip: Boolean(data.is_bank_slip), bank: data.bank ?? null,
      transaction_date: data.transaction_date ?? null, transaction_time: data.transaction_time ?? null,
      amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : null,
      sender_name: data.sender_name ?? null, receiver_name: data.receiver_name ?? null,
      sender_bank: data.sender_bank ?? null, receiver_bank: data.receiver_bank ?? null,
      reference_no: data.reference_no ?? null,
      suggested_type: ['income','expense','transfer'].includes(data.suggested_type) ? data.suggested_type : null,
      confidence: Math.max(0, Math.min(1, Number(data.confidence) || 0)),
      warnings: Array.isArray(data.warnings) ? data.warnings.map(String) : []
    }
    if (!clean.is_bank_slip) clean.warnings.push('AI ไม่สามารถยืนยันได้ว่าเป็นสลิปธนาคาร')
    if (!clean.amount || !clean.transaction_date) clean.warnings.push('ข้อมูลจำนวนเงินหรือวันที่ไม่ครบ')
    res.json(clean)
  } catch (error) {
    console.error('Slip analysis failed:', error)
    res.status(502).json({ error: 'วิเคราะห์สลิปไม่สำเร็จ กรุณาลองใหม่หรือตรวจข้อมูลด้วยตนเอง' })
  }
})
app.listen(port, () => console.log(`Smart Expense API listening on :${port}`))
