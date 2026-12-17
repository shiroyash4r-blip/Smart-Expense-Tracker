import { supabase } from './supabase'
import type { Account, Category, Transaction } from '../types'

export async function loadData() {
  if (!supabase) throw new Error('Supabase ยังไม่ได้ตั้งค่า — กรุณากรอกค่าในไฟล์ .env')
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('กรุณาเข้าสู่ระบบ')
  const [tx, ac, cat] = await Promise.all([
    supabase.from('transactions').select('*').order('transaction_date', { ascending: false }).limit(1000),
    supabase.from('accounts').select('*').order('created_at'),
    supabase.from('categories').select('*').order('name')
  ])
  if (tx.error) throw tx.error; if (ac.error) throw ac.error; if (cat.error) throw cat.error
  return { transactions: (tx.data || []) as Transaction[], accounts: (ac.data || []) as Account[], categories: (cat.data || []) as Category[] }
}
export async function saveTransaction(t: Partial<Transaction>) {
  if (!supabase) throw new Error('Supabase ยังไม่ได้ตั้งค่า')
  const { data: user } = await supabase.auth.getUser()
  if (!user.user) throw new Error('กรุณาเข้าสู่ระบบ')
  const { data, error } = await supabase.from('transactions').insert({ ...t, user_id: user.user.id }).select().single()
  if (error) throw error; return data as Transaction
}
export async function updateTransaction(id: string, t: Partial<Transaction>) {
  if (!supabase) throw new Error('Supabase ยังไม่ได้ตั้งค่า')
  const { data, error } = await supabase.from('transactions').update(t).eq('id', id).select().single()
  if (error) throw error; return data as Transaction
}
export async function deleteTransaction(id: string) {
  if (!supabase) throw new Error('Supabase ยังไม่ได้ตั้งค่า')
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw error
}
export async function uploadSlip(file: File, userId: string) {
  if (!supabase) throw new Error('Supabase ยังไม่ได้ตั้งค่า')
  const path = `${userId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
  const { error } = await supabase.storage.from('slips').upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw error
  const { error: rowError } = await supabase.from('slip_images').insert({ user_id: userId, storage_path: path, original_name: file.name, mime_type: file.type, size_bytes: file.size })
  if (rowError) throw rowError
  return path
}
