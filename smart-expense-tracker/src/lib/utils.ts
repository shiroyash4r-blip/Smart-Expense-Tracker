import type { Transaction } from '../types'
export const money = (n: number) => new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', maximumFractionDigits: 2 }).format(n || 0)
export const dateLabel = (s: string) => new Date(s + (s.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })
export const monthKey = (s: string) => s.slice(0, 7)
export async function sha256(file: File) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('')
}
export function findDuplicate(a: Partial<Transaction>, list: Transaction[]) {
  return list.find(t =>
    (a.reference_no && t.reference_no && a.reference_no === t.reference_no) ||
    (a.image_hash && t.image_hash && a.image_hash === t.image_hash) ||
    (a.amount === t.amount && a.transaction_date === t.transaction_date &&
      (a.sender_name || '') === (t.sender_name || '') &&
      (a.receiver_name || '') === (t.receiver_name || ''))
  )
}
export function downloadCsv(rows: Transaction[]) {
  const headers = ['วันที่','เวลา','ประเภท','จำนวนเงิน','รายละเอียด','ผู้โอน','ผู้รับ','ธนาคารผู้โอน','ธนาคารผู้รับ','เลขอ้างอิง']
  const lines = rows.map(t => [t.transaction_date,t.transaction_time || '',t.type,t.amount,t.description,t.sender_name || '',t.receiver_name || '',t.sender_bank || '',t.receiver_bank || '',t.reference_no || ''])
  const csv = [headers, ...lines].map(row => row.map(v => `"${String(v ?? '').replaceAll('"','""')}"`).join(',')).join('\n')
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'transactions.csv'; a.click(); URL.revokeObjectURL(url)
}
