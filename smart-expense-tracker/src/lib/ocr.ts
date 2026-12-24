import { createWorker } from 'tesseract.js'
import type { SlipExtraction } from '../types'

function parseSlipExtraction(rawText: string): SlipExtraction {
  const text = rawText.replace(/\r/g, '').trim()

  // ยอดเงิน (รองรับทศนิยม 2 ตำแหน่ง)
  const amounts = [...text.matchAll(/(\d{1,3}(?:,\d{3})*\.\d{2})/g)]
    .map((m) => Number(m[1].replace(/,/g, '')))
    .filter((n) => Number.isFinite(n) && n > 0 && n < 1_000_000)
  const amount = amounts[0] ?? 0

  // ธนาคาร / ช่องทาง
  let bank = 'ไม่ระบุ'
  if (/กสิกร|kbank|k\+/i.test(text)) bank = 'KBank'
  else if (/ไทยพาณิชย์|scb|easy/i.test(text)) bank = 'SCB'
  else if (/กรุงไทย|krungthai|ktb/i.test(text)) bank = 'Krungthai'
  else if (/กรุงเทพ|bbl|bangkok bank/i.test(text)) bank = 'BBL'
  else if (/กรุงศรี|krungsri|kma/i.test(text)) bank = 'Krungsri'
  else if (/ทีทีบี|ttb|tmbbank/i.test(text)) bank = 'ttb'
  else if (/promptpay|พร้อมเพย์/i.test(text)) bank = 'PromptPay'

  // วันที่และเวลา (แบบหยาบ)
  const dateMatch =
    text.match(/(\d{1,2}\/\d{1,2}\/\d{2,4})/) ||
    text.match(
      /(\d{1,2}\s?(?:ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)\s?\d{2,4})/
    )
  const timeMatch = text.match(/(\d{1,2}:\d{2}(?::\d{2})?)/)

  // เลขอ้างอิง
  const refMatch = text.match(
    /(?:รหัสอ้างอิง|เลขที่รายการ|ref|reference)[:\s]*([A-Za-z0-9-]{8,})/i
  )

  // หมวดหมู่เบื้องต้น
  let category = 'อื่นๆ'
  if (/สุกี้|ก๋วยเตี๋ยว|ข้าว|กาแฟ|coffee|line man|grabfood|อาหาร/i.test(text)) {
    category = 'อาหาร'
  } else if (/grab|bolt|น้ำมัน|ทางด่วน|mrt|bts|รถไฟฟ้า/i.test(text)) {
    category = 'เดินทาง'
  } else if (/ไฟฟ้า|ประปา|เน็ต|ais|true|dtac/i.test(text)) {
    category = 'บิล/สาธารณูปโภค'
  }

  return {
    amount,
    bank,
    date: dateMatch?.[1] ?? '',
    time: timeMatch?.[1] ?? '',
    refNo: refMatch?.[1] ?? '',
    category,
    type: 'expense',
    needsReview: amount === 0,
  } as SlipExtraction
}

export async function readSlip(file: File, onProgress?: (n: number) => void) {
  const worker = await createWorker('tha+eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        onProgress?.(Math.round(m.progress * 100))
      }
    },
  })

  try {
    const result = await worker.recognize(file)
    const text = result.data.text
    const extraction = parseSlipExtraction(text)
    return { text, extraction }
  } finally {
    await worker.terminate()
  }
}
