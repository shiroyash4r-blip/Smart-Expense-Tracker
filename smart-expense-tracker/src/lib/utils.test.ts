import { describe, expect, it } from 'vitest'
import { findDuplicate } from './utils'
import type { Transaction } from '../types'
const row: Transaction = {id:'1',account_id:null,category_id:null,type:'expense',amount:120,description:'Lunch',transaction_date:'2026-12-17',reference_no:'ABC',image_hash:'hash1'}
describe('findDuplicate',()=>{
  it('matches a transaction reference',()=>expect(findDuplicate({reference_no:'ABC'},[row])?.id).toBe('1'))
  it('matches a SHA image hash',()=>expect(findDuplicate({image_hash:'hash1'},[row])?.id).toBe('1'))
  it('does not match unrelated transaction',()=>expect(findDuplicate({amount:90,transaction_date:'2026-12-16'},[row])).toBeUndefined())
})
