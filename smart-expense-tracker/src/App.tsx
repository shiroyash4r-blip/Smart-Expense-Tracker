import { useEffect, useMemo, useRef, useState } from 'react'
import { Activity, ArrowDownLeft, ArrowUpRight, BarChart3, Bell, Check, ChevronDown, CircleDollarSign, CloudOff, CreditCard, Download, FileImage, Home, LogOut, Menu, Moon, Plus, ScanLine, Search, Settings, Sun, Tags, Trash2, Upload, Wallet, X } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase, isSupabaseConfigured } from './lib/supabase'
import { loadData, saveTransaction, updateTransaction, deleteTransaction, uploadSlip } from './lib/db'
import { readSlip } from './lib/ocr'
import { dateLabel, downloadCsv, findDuplicate, money, sha256 } from './lib/utils'
import type { Account, Category, SlipExtraction, Transaction, TxType } from './types'

type Page = 'dashboard'|'transactions'|'scan'|'analytics'|'budget'|'accounts'|'settings'
const defaults: Category[] = [
  {id:'food',name:'อาหาร',kind:'expense',color:'#f59e0b',icon:'🍜'},{id:'drink',name:'เครื่องดื่ม',kind:'expense',color:'#0ea5e9',icon:'☕'},
  {id:'travel',name:'เดินทาง',kind:'expense',color:'#8b5cf6',icon:'🚆'},{id:'fuel',name:'น้ำมัน',kind:'expense',color:'#64748b',icon:'⛽'},
  {id:'shopping',name:'ช้อปปิ้ง',kind:'expense',color:'#ec4899',icon:'🛍️'},{id:'home',name:'ค่าบ้าน',kind:'expense',color:'#14b8a6',icon:'🏠'},
  {id:'salary',name:'เงินเดือน',kind:'income',color:'#10b981',icon:'💵'},{id:'extra',name:'รายได้เสริม',kind:'income',color:'#22c55e',icon:'✨'},
  {id:'saving',name:'เงินออม',kind:'both',color:'#3b82f6',icon:'🏦'},{id:'other',name:'อื่น ๆ',kind:'both',color:'#94a3b8',icon:'📦'}
]
const nav: {id:Page;label:string;icon:any}[] = [
  {id:'dashboard',label:'ภาพรวม',icon:Home},{id:'transactions',label:'รายการ',icon:CreditCard},{id:'scan',label:'สแกนสลิป',icon:ScanLine},
  {id:'analytics',label:'วิเคราะห์',icon:BarChart3},{id:'budget',label:'งบประมาณ',icon:Wallet},{id:'accounts',label:'บัญชี',icon:CircleDollarSign},{id:'settings',label:'ตั้งค่า',icon:Settings}
]
const today = new Date().toISOString().slice(0,10)
const currentMonth = today.slice(0,7)
const fmtMonth = (s:string) => new Date(s+'-01T00:00:00').toLocaleDateString('th-TH',{month:'long',year:'numeric'})
const emptyForm = {type:'expense' as TxType,amount:'',description:'',transaction_date:today,category_id:'food',account_id:''}

export default function App() {
  const [page,setPage] = useState<Page>('dashboard')
  const [dark,setDark] = useState(localStorage.getItem('set-dark')==='true')
  const [session,setSession] = useState<any>(null)
  const [transactions,setTransactions] = useState<Transaction[]>([])
  const [accounts,setAccounts] = useState<Account[]>([])
  const [categories,setCategories] = useState<Category[]>(defaults)
  const [loading,setLoading] = useState(true)
  const [notice,setNotice] = useState('')
  const [error,setError] = useState('')
  const [query,setQuery] = useState('')
  const [month,setMonth] = useState(currentMonth)
  const [showForm,setShowForm] = useState(false)
  const [editing,setEditing] = useState<Transaction|null>(null)
  const [form,setForm] = useState(emptyForm)
  const [slips,setSlips] = useState<{file:File;preview:string;hash:string;progress:number;result?:SlipExtraction;ocr?:string;error?:string}[]>([])
  const [consent,setConsent] = useState(false)
  const [autoSave,setAutoSave] = useState(false)
  const [budget,setBudget] = useState('12000')
  const [authEmail,setAuthEmail] = useState('')
  const [authPassword,setAuthPassword] = useState('')
  const [authMode,setAuthMode] = useState<'login'|'signup'>('login')
  const [authBusy,setAuthBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const toast = (s:string) => { setNotice(s); window.setTimeout(()=>setNotice(''),3500) }
  const refresh = async () => {
    if (!supabase) { setLoading(false); return }
    try { const d=await loadData(); setTransactions(d.transactions); setAccounts(d.accounts); setCategories(d.categories.length?d.categories:defaults); setError('') }
    catch(e:any) { setError(e.message || 'โหลดข้อมูลไม่สำเร็จ') }
    finally { setLoading(false) }
  }
  useEffect(()=>{
    document.documentElement.classList.toggle('dark',dark); localStorage.setItem('set-dark',String(dark))
  },[dark])
  useEffect(()=>{
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({data})=>{setSession(data.session); if(data.session) refresh(); else setLoading(false)})
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>{setSession(s); if(s) {setLoading(true); setTimeout(refresh,0)} else {setTransactions([]);setAccounts([]);setLoading(false)}})
    return ()=>subscription.unsubscribe()
  },[])
  useEffect(()=>{
    const handler=(e:Event)=>{ const files=(e as CustomEvent<File[]>).detail; if(files?.length) acceptFiles(files) }
    window.addEventListener('shared-files',handler); return ()=>window.removeEventListener('shared-files',handler)
  },[])
  const monthTx = useMemo(()=>transactions.filter(t=>t.transaction_date.startsWith(month)),[transactions,month])
  const income=monthTx.filter(t=>t.type==='income').reduce((a,t)=>a+Number(t.amount),0)
  const expense=monthTx.filter(t=>t.type==='expense').reduce((a,t)=>a+Number(t.amount),0)
  const filtered=transactions.filter(t=>(t.description+' '+(t.sender_name||'')+' '+(t.receiver_name||'')+' '+(t.reference_no||'')).toLowerCase().includes(query.toLowerCase()))
  const categoryData=categories.map(c=>({name:c.name,value:monthTx.filter(t=>t.category_id===c.id&&t.type==='expense').reduce((a,t)=>a+Number(t.amount),0),color:c.color})).filter(x=>x.value>0)
  const trend=Array.from({length:6},(_,i)=>{const d=new Date();d.setMonth(d.getMonth()-5+i);const key=d.toISOString().slice(0,7);const rows=transactions.filter(t=>t.transaction_date.startsWith(key));return {month:d.toLocaleDateString('th-TH',{month:'short'}),income:rows.filter(t=>t.type==='income').reduce((a,t)=>a+t.amount,0),expense:rows.filter(t=>t.type==='expense').reduce((a,t)=>a+t.amount,0)}})
  const daily=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);const key=d.toISOString().slice(0,10);return {day:d.toLocaleDateString('th-TH',{weekday:'short'}),amount:transactions.filter(t=>t.transaction_date===key&&t.type==='expense').reduce((a,t)=>a+t.amount,0)}})

  async function authenticate(e:React.FormEvent) {
    e.preventDefault(); if(!supabase) return
    setAuthBusy(true); setError('')
    try { const r=authMode==='login'?await supabase.auth.signInWithPassword({email:authEmail,password:authPassword}):await supabase.auth.signUp({email:authEmail,password:authPassword})
      if(r.error) throw r.error; if(authMode==='signup'&&!r.data.session) toast('สมัครสำเร็จ กรุณาตรวจสอบอีเมลเพื่อยืนยันบัญชี'); else toast('เข้าสู่ระบบสำเร็จ')
    } catch(e:any){setError(e.message)} finally{setAuthBusy(false)}
  }
  async function signOut(){await supabase?.auth.signOut();setSession(null);setPage('dashboard')}
  function openNew(){setEditing(null);setForm({...emptyForm,account_id:accounts[0]?.id||''});setShowForm(true)}
  function openEdit(t:Transaction){setEditing(t);setForm({type:t.type,amount:String(t.amount),description:t.description,transaction_date:t.transaction_date,category_id:t.category_id||'other',account_id:t.account_id||''});setShowForm(true)}
  async function submitTransaction(e:React.FormEvent){
    e.preventDefault(); if(!form.amount||Number(form.amount)<=0){setError('กรุณาระบุจำนวนเงินให้ถูกต้อง');return}
    try{
      const payload={type:form.type,amount:Number(form.amount),description:form.description||'ไม่ระบุรายละเอียด',transaction_date:form.transaction_date,category_id:form.category_id||null,account_id:form.account_id||null}
      if(editing){const t=await updateTransaction(editing.id,payload);setTransactions(p=>p.map(x=>x.id===t.id?t:x));toast('แก้ไขรายการแล้ว')}
      else{const t=await saveTransaction(payload);setTransactions(p=>[t,...p]);toast('บันทึกรายการแล้ว')}
      setShowForm(false);setError('')
    }catch(e:any){setError(e.message)}
  }
  async function removeTx(t:Transaction){if(!confirm('ยืนยันลบรายการนี้?'))return;try{await deleteTransaction(t.id);setTransactions(p=>p.filter(x=>x.id!==t.id));toast('ลบรายการแล้ว')}catch(e:any){setError(e.message)}}
  async function acceptFiles(files:FileList|File[]){
    const arr=Array.from(files).filter(f=>f.type.startsWith('image/'))
    if(!arr.length){setError('กรุณาเลือกรูปภาพสลิป');return}
    const prepared=await Promise.all(arr.map(async file=>({file,preview:URL.createObjectURL(file),hash:await sha256(file),progress:0})))
    setSlips(p=>[...p,...prepared])
  }
  async function scanOne(index:number){
    const item=slips[index]; if(!item)return
    if(!consent){setError('กรุณายืนยันความยินยอมก่อนส่งข้อความ OCR ไปวิเคราะห์ด้วย Gemini');return}
    setSlips(p=>p.map((x,i)=>i===index?{...x,error:undefined,progress:1}:x))
    try{
      const {text,extraction}=await readSlip(item.file,n=>setSlips(p=>p.map((x,i)=>i===index?{...x,progress:n}:x)))
      setSlips(p=>p.map((x,i)=>i===index?{...x,ocr:text,result:extraction,progress:100}:x))
      if(autoSave&&extraction.is_bank_slip&&extraction.amount&&extraction.transaction_date&&extraction.suggested_type){
        await saveScanned(index,extraction,item.hash)
      }
    }catch(e:any){setSlips(p=>p.map((x,i)=>i===index?{...x,error:e.message,progress:0}:x))}
  }
  async function saveScanned(index:number,ex:SlipExtraction,hash:string){
    if(!ex.amount||!ex.transaction_date||!ex.suggested_type) {setError('ข้อมูลไม่ครบหรือ AI ไม่มั่นใจ กรุณากรอก/ยืนยันประเภทรายการเอง');return}
    const candidate={amount:ex.amount,transaction_date:ex.transaction_date,reference_no:ex.reference_no,image_hash:hash,sender_name:ex.sender_name,receiver_name:ex.receiver_name}
    const duplicate=findDuplicate(candidate,transactions)
    if(duplicate){setError(`พบรายการที่อาจซ้ำกับ ${dateLabel(duplicate.transaction_date)} จำนวน ${money(duplicate.amount)} — ไม่ได้บันทึก`);return}
    try{
      const user=await supabase!.auth.getUser()
      const path=await uploadSlip(slips[index].file,user.data.user!.id)
      const t=await saveTransaction({type:ex.suggested_type,amount:ex.amount,transaction_date:ex.transaction_date,transaction_time:ex.transaction_time,description:`โอนเงิน ${ex.receiver_name||ex.sender_name||''}`.trim(),sender_name:ex.sender_name,receiver_name:ex.receiver_name,sender_bank:ex.sender_bank,receiver_bank:ex.receiver_bank,reference_no:ex.reference_no,image_hash:hash,slip_path:path,category_id:ex.suggested_type==='income'?'salary':'other',account_id:accounts[0]?.id||null})
      setTransactions(p=>[t,...p]);setSlips(p=>p.filter((_,i)=>i!==index));toast('บันทึกรายการจากสลิปแล้ว')
    }catch(e:any){setError(e.message)}
  }
  function setSlipField(index:number,key:keyof SlipExtraction,value:any){setSlips(p=>p.map((x,i)=>i===index&&x.result?{...x,result:{...x.result,[key]:value}}:x))}
  async function createAccount(){
    const name=prompt('ชื่อบัญชี เช่น KBank / เงินสด');if(!name||!supabase)return
    try{const {data:u}=await supabase.auth.getUser();const {data,error}=await supabase.from('accounts').insert({user_id:u.user!.id,name,bank_name:null,account_last4:null}).select().single();if(error)throw error;setAccounts(p=>[...p,data]);toast('เพิ่มบัญชีแล้ว')}catch(e:any){setError(e.message)}
  }
  async function saveBudget(){if(!supabase)return;try{const {data:u}=await supabase.auth.getUser();const {error}=await supabase.from('budgets').upsert({user_id:u.user!.id,month,amount:Number(budget)},{onConflict:'user_id,month'});if(error)throw error;toast('บันทึกงบประมาณแล้ว')}catch(e:any){setError(e.message)}}

  if(!isSupabaseConfigured) return <SetupScreen />
  if(!session) return <div className="auth-shell"><div className="auth-card"><div className="brand-mark"><Activity size={27}/></div><p className="eyebrow">SMART FINANCE</p><h1>จัดการเงินให้<br/><span>ฉลาดกว่าเดิม</span></h1><p className="muted">บันทึกรายรับรายจ่าย พร้อมอ่านสลิปธนาคารด้วย AI</p><form onSubmit={authenticate} className="stack"><label>อีเมล<input required type="email" value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="you@email.com"/></label><label>รหัสผ่าน<input required minLength={6} type="password" value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="อย่างน้อย 6 ตัวอักษร"/></label><button className="btn primary full" disabled={authBusy}>{authBusy?'กำลังดำเนินการ...':authMode==='login'?'เข้าสู่ระบบ':'สร้างบัญชี'}</button></form><button className="text-btn" onClick={()=>setAuthMode(authMode==='login'?'signup':'login')}>{authMode==='login'?'ยังไม่มีบัญชี? สมัครสมาชิก':'มีบัญชีแล้ว? เข้าสู่ระบบ'}</button>{error&&<p className="error-text">{error}</p>}</div></div>

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark"><Activity size={22}/></div><div><b>Smart Expense</b><small>PERSONAL FINANCE</small></div></div><div className="nav-label">เมนูหลัก</div>{nav.map(n=><button key={n.id} onClick={()=>setPage(n.id)} className={`nav-item ${page===n.id?'active':''}`}><n.icon size={18}/>{n.label}{n.id==='scan'&&<span className="nav-dot"/>}</button>)}<div className="sidebar-bottom"><div className="user-chip"><div className="avatar">{session.user.email?.[0]?.toUpperCase()}</div><div className="user-info"><b>{session.user.email}</b><small>บัญชีส่วนตัว</small></div><button className="icon-btn" title="ออกจากระบบ" onClick={signOut}><LogOut size={16}/></button></div></div></aside>
    <main className="main-content"><header className="topbar"><div><p className="eyebrow">PERSONAL FINANCE / {nav.find(n=>n.id===page)?.label}</p><h2>{page==='dashboard'?'ภาพรวมการเงิน':nav.find(n=>n.id===page)?.label}</h2></div><div className="top-actions"><span className="online-pill"><i/> เชื่อมต่อแล้ว</span><button className="icon-btn" onClick={()=>setDark(!dark)} title="เปลี่ยนธีม">{dark?<Sun size={18}/>:<Moon size={18}/>}</button><button className="btn primary small" onClick={openNew}><Plus size={16}/> เพิ่มรายการ</button></div></header>
    {error&&<div className="alert error"><span>{error}</span><button onClick={()=>setError('')}><X size={16}/></button></div>}
    {loading?<div className="loading"><div className="spinner"/>กำลังโหลดข้อมูล...</div>:<>
      {page==='dashboard'&&<Dashboard month={month} setMonth={setMonth} income={income} expense={expense} transactions={monthTx} all={transactions} categories={categories} trend={trend} categoryData={categoryData} onAdd={openNew} onPage={setPage}/>}
      {page==='transactions'&&<section className="page-section"><div className="section-head"><div><h3>รายการทั้งหมด</h3><p>ค้นหาและจัดการธุรกรรมของคุณ</p></div><div className="head-actions"><button className="btn secondary small" onClick={()=>downloadCsv(filtered)}><Download size={15}/> Export CSV</button><button className="btn primary small" onClick={openNew}><Plus size={15}/> เพิ่มรายการ</button></div></div><div className="search-box"><Search size={17}/><input placeholder="ค้นหารายการ ชื่อผู้โอน หรือเลขอ้างอิง..." value={query} onChange={e=>setQuery(e.target.value)}/></div><TransactionTable rows={filtered} categories={categories} onEdit={openEdit} onDelete={removeTx}/></section>}
      {page==='scan'&&<section className="page-section"><div className="section-head"><div><h3>Smart Slip Scanner</h3><p>อัปโหลดสลิปเพื่ออ่านข้อความและให้ AI ช่วยแยกข้อมูล</p></div></div><div className="scanner-grid"><div className="upload-panel" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();acceptFiles(e.dataTransfer.files)}}><div className="upload-icon"><ScanLine size={30}/></div><h3>นำเข้ารูปสลิปธนาคาร</h3><p>ลากรูปมาวางที่นี่ หรือเลือกจากแกลเลอรี</p><input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={e=>{if(e.target.files)acceptFiles(e.target.files);e.currentTarget.value=""}}/><input id="camera-slip-input" type="file" accept="image/*" capture="environment" hidden onChange={e=>{if(e.target.files)acceptFiles(e.target.files);e.currentTarget.value=""}}/><div className="upload-actions"><button className="btn primary" onClick={()=>document.getElementById("camera-slip-input")?.click()}><ScanLine size={16}/> ถ่ายรูปสลิป</button><button className="btn secondary" onClick={()=>fileInput.current?.click()}><Upload size={16}/> เลือกจากแกลเลอรี</button></div><small>รองรับ JPG, PNG, WEBP · เลือกได้หลายรูป</small><div className="supported-banks">KBank · SCB · Krungthai · BBL · Krungsri · ttb · PromptPay</div></div><div className="privacy-panel"><div className="privacy-icon"><Check size={18}/></div><b>ความเป็นส่วนตัวของคุณ</b><p>OCR ทำงานในเบราว์เซอร์ ข้อความ OCR จะถูกส่งไปยัง Gemini ผ่าน Backend เฉพาะเมื่อคุณยินยอม รูปสลิปจะถูกเก็บใน Private Storage เมื่อบันทึก</p><label className="check-row"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> ฉันยินยอมให้ส่งข้อความ OCR ไปวิเคราะห์ด้วย Gemini</label><label className="check-row"><input type="checkbox" checked={autoSave} onChange={e=>setAutoSave(e.target.checked)}/> บันทึกอัตโนมัติเมื่อข้อมูลครบและ AI ระบุประเภทรายการได้ชัดเจน</label><small>Auto-save ยังตรวจรายการซ้ำและจะไม่บันทึกเมื่อข้อมูลไม่ครบ</small></div></div>{slips.length>0&&<div className="slip-list"><div className="section-head"><h3>ไฟล์ที่นำเข้า ({slips.length})</h3><button className="text-btn" onClick={()=>setSlips([])}>ล้างทั้งหมด</button></div>{slips.map((s,i)=><div className="slip-card" key={s.hash}><img src={s.preview}/><div className="slip-main"><b>{s.file.name}</b><small>{(s.file.size/1024).toFixed(0)} KB · SHA-256 {s.hash.slice(0,10)}…</small>{s.progress>0&&s.progress<100&&<div className="progress"><i style={{width:`${s.progress}%`}}/></div>}{s.error&&<p className="error-text">{s.error}</p>}{s.result&&<SlipReview data={s.result} onChange={(k,v)=>setSlipField(i,k,v)}/>}</div><div className="slip-actions">{!s.result?<button className="btn secondary small" onClick={()=>scanOne(i)}><ScanLine size={15}/> {s.progress?'กำลังอ่าน...':'อ่านสลิป'}</button>:<button className="btn primary small" onClick={()=>saveScanned(i,s.result!,s.hash)}>ยืนยันบันทึก</button>}<button className="icon-btn danger" onClick={()=>setSlips(p=>p.filter((_,j)=>j!==i))}><Trash2 size={16}/></button></div></div>)}</div>}</section>}
      {page==='analytics'&&<section className="page-section"><div className="section-head"><div><h3>วิเคราะห์การเงิน</h3><p>สรุปแนวโน้มจากรายการที่บันทึกจริง</p></div><MonthPicker month={month} setMonth={setMonth}/></div><div className="chart-card"><h3>แนวโน้มรายรับและรายจ่าย 6 เดือน</h3><TrendChart data={trend}/></div><div className="analytics-grid"><div className="chart-card"><h3>สัดส่วนค่าใช้จ่าย</h3><CategoryChart data={categoryData}/></div><div className="chart-card"><h3>ค่าใช้จ่าย 7 วันล่าสุด</h3><DailyChart data={daily}/></div></div><div className="insight-card"><div className="insight-icon"><Activity/></div><div><b>ข้อสังเกตจากข้อมูล</b><p>{expense===0?'ยังไม่มีข้อมูลค่าใช้จ่ายในเดือนนี้ ลองบันทึกรายการเพื่อเริ่มวิเคราะห์':`เดือนนี้บันทึกค่าใช้จ่าย ${money(expense)} จาก ${monthTx.filter(t=>t.type==='expense').length} รายการ${income>0?` และมีอัตราออมสุทธิ ${Math.max(0,((income-expense)/income*100)).toFixed(1)}% ของรายรับ`:''} — เปรียบเทียบหมวดที่ใช้จ่ายสูงเพื่อหาจุดที่ลดได้`}</p></div></div></section>}
      {page==='budget'&&<section className="page-section"><div className="section-head"><div><h3>งบประมาณรายเดือน</h3><p>ตั้งเป้าค่าใช้จ่ายและติดตามการใช้งบ</p></div><MonthPicker month={month} setMonth={setMonth}/></div><div className="budget-card"><div className="budget-top"><div><span className="muted">งบประมาณที่ตั้งไว้</span><h2>{money(Number(budget))}</h2></div><div className="budget-spent"><span>ใช้ไปแล้ว</span><b>{money(expense)}</b></div></div><div className="budget-track"><i style={{width:`${Math.min(100,expense/Math.max(1,Number(budget))*100)}%`}}/></div><p>{expense>Number(budget)?`ใช้เกินงบ ${money(expense-Number(budget))}`:`เหลืองบ ${money(Number(budget)-expense)}`}</p><div className="budget-edit"><label>งบประมาณ (บาท)<input type="number" min="0" value={budget} onChange={e=>setBudget(e.target.value)}/></label><button className="btn primary" onClick={saveBudget}>บันทึกงบประมาณ</button></div></div><div className="chart-card"><h3>ค่าใช้จ่ายแยกตามหมวดหมู่</h3><CategoryChart data={categoryData}/></div></section>}
      {page==='accounts'&&<section className="page-section"><div className="section-head"><div><h3>บัญชีของฉัน</h3><p>จัดการบัญชีธนาคารและเงินสด</p></div><button className="btn primary small" onClick={createAccount}><Plus size={15}/> เพิ่มบัญชี</button></div>{accounts.length===0?<Empty title="ยังไม่มีบัญชี" text="เพิ่มบัญชีธนาคารหรือกระเป๋าเงินเพื่อผูกกับรายการ" action={createAccount}/>:<div className="account-grid">{accounts.map(a=><div className="account-card" key={a.id}><div className="account-icon"><Wallet/></div><div><b>{a.name}</b><p>{a.bank_name||'บัญชีส่วนตัว'} {a.account_last4?'•••• '+a.account_last4:''}</p></div><span className="account-balance">{money(a.balance||0)}</span></div>)}</div>}</section>}
      {page==='settings'&&<section className="page-section"><div className="section-head"><div><h3>ตั้งค่า</h3><p>จัดการแอปและข้อมูลส่วนตัว</p></div></div><div className="settings-list"><div className="setting-row"><div><b>ธีมมืด</b><p>เปลี่ยนรูปแบบการแสดงผล</p></div><button className={`toggle ${dark?'on':''}`} onClick={()=>setDark(!dark)}><i/></button></div><div className="setting-row"><div><b>ส่งออกข้อมูล</b><p>ดาวน์โหลดรายการธุรกรรมเป็น CSV</p></div><button className="btn secondary small" onClick={()=>downloadCsv(transactions)}><Download size={15}/> Export</button></div><div className="setting-row"><div><b>สถานะการเชื่อมต่อ</b><p>Supabase Authentication / Database</p></div><span className="status-ok">Connected</span></div><div className="setting-row"><div><b>ลบบัญชีและข้อมูล</b><p>ติดต่อผู้ดูแลโปรเจกต์หรือใช้ SQL ลบข้อมูลใน Supabase</p></div><button className="btn danger-outline small" onClick={()=>toast('เพื่อความปลอดภัย โปรดใช้กระบวนการลบบัญชีที่ตั้งค่าไว้ใน Supabase Dashboard')}>วิธีลบข้อมูล</button></div><div className="setting-row"><div><b>ออกจากระบบ</b><p>ออกจากบัญชีบนอุปกรณ์นี้</p></div><button className="btn secondary small" onClick={signOut}><LogOut size={15}/> ออกจากระบบ</button></div></div></section>}
    </>}</main>
    <nav className="mobile-nav">{nav.slice(0,5).map(n=><button key={n.id} className={page===n.id?'active':''} onClick={()=>setPage(n.id)}><n.icon size={19}/><span>{n.label}</span></button>)}</nav>
    {showForm&&<div className="modal-backdrop" onClick={()=>setShowForm(false)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><h3>{editing?'แก้ไขรายการ':'เพิ่มรายการใหม่'}</h3><p>กรอกรายละเอียดธุรกรรม</p></div><button className="icon-btn" onClick={()=>setShowForm(false)}><X/></button></div><form onSubmit={submitTransaction} className="stack"><div className="type-switch">{(['expense','income','transfer'] as TxType[]).map(t=><button type="button" className={form.type===t?'selected':''} onClick={()=>setForm(p=>({...p,type:t,category_id:t==='income'?'salary':t==='expense'?'food':'other'}))}>{t==='expense'?'รายจ่าย':t==='income'?'รายรับ':'โอนภายใน'}</button>)}</div><label>จำนวนเงิน (บาท)<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>setForm(p=>({...p,amount:e.target.value}))} placeholder="0.00"/></label><label>รายละเอียด<input value={form.description} onChange={e=>setForm(p=>({...p,description:e.target.value}))} placeholder="เช่น ซื้ออาหารกลางวัน"/></label><div className="form-two"><label>วันที่<input required type="date" value={form.transaction_date} onChange={e=>setForm(p=>({...p,transaction_date:e.target.value}))}/></label><label>หมวดหมู่<select value={form.category_id} onChange={e=>setForm(p=>({...p,category_id:e.target.value}))}>{categories.map(c=><option value={c.id}>{c.name}</option>)}</select></label></div><label>บัญชี<select value={form.account_id} onChange={e=>setForm(p=>({...p,account_id:e.target.value}))}><option value="">ไม่ระบุบัญชี</option>{accounts.map(a=><option value={a.id}>{a.name}</option>)}</select></label><button className="btn primary full">บันทึกรายการ</button></form></div></div>}
    {notice&&<div className="toast"><Check size={17}/>{notice}</div>}
  </div>
}

function SetupScreen(){return <div className="auth-shell"><div className="auth-card"><div className="brand-mark"><Activity/></div><p className="eyebrow">SMART EXPENSE TRACKER</p><h1>เริ่มต้นตั้งค่า<br/><span>Supabase</span></h1><p className="muted">ยังไม่ได้กำหนดค่าการเชื่อมต่อ Supabase</p><ol className="setup-steps"><li>คัดลอกไฟล์ <code>.env.example</code> เป็น <code>.env</code></li><li>ใส่ <code>VITE_SUPABASE_URL</code> และ <code>VITE_SUPABASE_ANON_KEY</code></li><li>รัน SQL migration ในโฟลเดอร์ <code>supabase/migrations</code></li><li>ตั้งค่า <code>GEMINI_API_KEY</code> ที่ Backend</li><li>เริ่มใหม่ด้วย <code>npm run dev</code></li></ol><p className="muted small-text">ไม่ใช้ Mock Data — แอปจะไม่แสดง Dashboard จนกว่าจะเชื่อมต่อฐานข้อมูลจริง</p></div></div>}
function MonthPicker({month,setMonth}:{month:string;setMonth:(s:string)=>void}){return <label className="month-picker"><span>เดือน</span><input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>}
function Dashboard({month,setMonth,income,expense,transactions,all,categories,trend,categoryData,onAdd,onPage}:any){
  const rate=income>0?Math.max(0,(income-expense)/income*100):0
  return <div className="page-section"><div className="welcome-row"><div><p className="muted">ยินดีต้อนรับกลับมา 👋</p><h3>นี่คือภาพรวมการเงินของคุณ</h3></div><MonthPicker month={month} setMonth={setMonth}/></div><div className="summary-grid"><SummaryCard label="รายรับทั้งหมด" value={money(income)} sub="เดือนนี้" icon={<ArrowDownLeft/>} tone="green"/><SummaryCard label="รายจ่ายทั้งหมด" value={money(expense)} sub="เดือนนี้" icon={<ArrowUpRight/>} tone="red"/><SummaryCard label="ยอดคงเหลือสุทธิ" value={money(income-expense)} sub="รายรับ - รายจ่าย" icon={<Wallet/>} tone="blue"/><SummaryCard label="อัตราการออม" value={`${rate.toFixed(1)}%`} sub="จากรายรับเดือนนี้" icon={<Activity/>} tone="purple"/></div><div className="charts-grid"><div className="chart-card wide"><div className="chart-head"><div><h3>รายรับ vs รายจ่าย</h3><p>แนวโน้มย้อนหลัง 6 เดือน</p></div><span className="chart-legend"><i className="green-dot"/> รายรับ <i className="red-dot"/> รายจ่าย</span></div><TrendChart data={trend}/></div><div className="chart-card"><div className="chart-head"><div><h3>ค่าใช้จ่ายตามหมวด</h3><p>{fmtMonth(month)}</p></div></div><CategoryChart data={categoryData}/></div></div><div className="bottom-grid"><div className="chart-card"><div className="chart-head"><div><h3>รายการล่าสุด</h3><p>ธุรกรรมที่บันทึกล่าสุด</p></div><button className="text-btn" onClick={()=>onPage('transactions')}>ดูทั้งหมด →</button></div><TransactionTable rows={transactions.slice(0,5)} categories={categories}/></div><div className="quick-card"><div className="quick-icon"><ScanLine/></div><h3>บันทึกง่ายในไม่กี่วินาที</h3><p>อัปโหลดสลิปธนาคาร ให้ AI ช่วยอ่านข้อมูลและจัดรายการให้</p><button className="btn primary full" onClick={()=>onPage('scan')}><ScanLine size={16}/> สแกนสลิปตอนนี้</button><button className="btn secondary full" onClick={onAdd}><Plus size={16}/> เพิ่มรายการเอง</button></div></div></div>
}
function SummaryCard({label,value,sub,icon,tone}:any){return <div className="summary-card"><div className={`summary-icon ${tone}`}>{icon}</div><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>}
function TrendChart({data}:any){return <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data}><defs><linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#0e9f78" stopOpacity={.22}/><stop offset="95%" stopColor="#0e9f78" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)"/><XAxis dataKey="month" tickLine={false} axisLine={false}/><YAxis tickLine={false} axisLine={false} width={48}/><Tooltip formatter={(v:any)=>money(Number(v))}/><Area type="monotone" dataKey="income" name="รายรับ" stroke="#0e9f78" fill="url(#incomeFill)" strokeWidth={2.5}/><Area type="monotone" dataKey="expense" name="รายจ่าย" stroke="#f87171" fill="transparent" strokeWidth={2.5}/></AreaChart></ResponsiveContainer></div>}
function CategoryChart({data}:any){return data.length?<div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={56} outerRadius={86} paddingAngle={3}>{data.map((d:any,i:number)=><Cell key={i} fill={d.color}/>)}</Pie><Tooltip formatter={(v:any)=>money(Number(v))}/></PieChart></ResponsiveContainer><div className="category-legend">{data.slice(0,5).map((d:any)=><span><i style={{background:d.color}}/>{d.name} <b>{money(d.value)}</b></span>)}</div></div>:<Empty title="ยังไม่มีค่าใช้จ่าย" text="เมื่อมีรายการ ระบบจะแสดงสัดส่วนหมวดหมู่"/>}
function DailyChart({data}:any){return <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)"/><XAxis dataKey="day" tickLine={false} axisLine={false}/><YAxis hide/><Tooltip formatter={(v:any)=>money(Number(v))}/><Bar dataKey="amount" name="ค่าใช้จ่าย" fill="#0e9f78" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div>}
function TransactionTable({rows,categories,onEdit,onDelete}:any){return rows.length?<div className="table-wrap"><table><thead><tr><th>รายการ</th><th>วันที่</th><th>หมวดหมู่</th><th>จำนวนเงิน</th>{onEdit&&<th></th>}</tr></thead><tbody>{rows.map((t:Transaction)=><tr key={t.id}><td><div className="tx-title"><span className={`tx-type ${t.type}`}>{t.type==='income'?<ArrowDownLeft size={15}/>:t.type==='expense'?<ArrowUpRight size={15}/>:<ArrowDownLeft size={15}/>}</span><div><b>{t.description||'ไม่ระบุ'}</b><small>{t.reference_no||t.sender_name||t.receiver_name||'รายการทั่วไป'}</small></div></div></td><td>{dateLabel(t.transaction_date)}</td><td><span className="category-tag">{categories.find((c:Category)=>c.id===t.category_id)?.name||'อื่น ๆ'}</span></td><td className={`amount ${t.type}`}>{t.type==='income'?'+':t.type==='expense'?'-':''}{money(t.amount)}</td>{onEdit&&<td><div className="row-actions"><button className="icon-btn" onClick={()=>onEdit(t)} title="แก้ไข"><Settings size={15}/></button><button className="icon-btn danger" onClick={()=>onDelete(t)} title="ลบ"><Trash2 size={15}/></button></div></td>}</tr>)}</tbody></table></div>:<Empty title="ยังไม่มีรายการ" text="เพิ่มรายการหรือสแกนสลิปเพื่อเริ่มต้นบันทึก"/>}
function Empty({title,text,action}:any){return <div className="empty-state"><div className="empty-icon"><FileImage size={22}/></div><b>{title}</b><p>{text}</p>{action&&<button className="btn secondary small" onClick={action}>เพิ่มตอนนี้</button>}</div>}
function SlipReview({data,onChange}:{data:SlipExtraction;onChange:(k:keyof SlipExtraction,v:any)=>void}){return <div className="slip-review"><div className="review-status"><b>{data.is_bank_slip?'ตรวจพบรูปแบบสลิป':'ยังยืนยันสลิปไม่ได้'}</b><span>ความมั่นใจ {(data.confidence*100).toFixed(0)}%</span></div><div className="review-grid"><label>จำนวนเงิน<input type="number" value={data.amount??''} onChange={e=>onChange('amount',Number(e.target.value))}/></label><label>วันที่<input type="date" value={data.transaction_date||''} onChange={e=>onChange('transaction_date',e.target.value)}/></label><label>เวลา<input value={data.transaction_time||''} onChange={e=>onChange('transaction_time',e.target.value)}/></label><label>ประเภทรายการ<select value={data.suggested_type||''} onChange={e=>onChange('suggested_type',e.target.value||null)}><option value="">กรุณายืนยันเอง</option><option value="income">รายรับ</option><option value="expense">รายจ่าย</option><option value="transfer">โอนภายใน</option></select></label><label>ผู้โอน<input value={data.sender_name||''} onChange={e=>onChange('sender_name',e.target.value)}/></label><label>ผู้รับ<input value={data.receiver_name||''} onChange={e=>onChange('receiver_name',e.target.value)}/></label><label>ธนาคาร<input value={data.bank||''} onChange={e=>onChange('bank',e.target.value)}/></label><label>เลขอ้างอิง<input value={data.reference_no||''} onChange={e=>onChange('reference_no',e.target.value)}/></label></div>{data.warnings.length>0&&<p className="warning-text">⚠ {data.warnings.join(' · ')}</p>}</div>}
