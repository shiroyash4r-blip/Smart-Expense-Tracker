# Smart Expense Tracker

เว็บแอปจัดการรายรับ–รายจ่ายภาษาไทย แบบ Mobile-first พร้อม OCR สลิปด้วย Tesseract.js, วิเคราะห์ข้อความ OCR ด้วย Gemini ผ่าน Backend, Supabase Auth/PostgreSQL/Private Storage, Dashboard/Charts และ PWA

> สถานะ: เป็น starter application ที่มีเส้นทางหลักใช้งานได้เมื่อเชื่อมต่อบริการจริงแล้ว ไม่ได้รวม API keys หรือข้อมูลตัวอย่างปลอมไว้ให้ Production

## ความสามารถ

- Supabase Email/Password Authentication และข้อมูลแยกผู้ใช้ด้วย RLS
- เพิ่ม/แก้ไข/ลบ/ค้นหา/ส่งออก CSV รายการธุรกรรม
- รายรับ รายจ่าย และโอนภายใน
- อ่าน OCR ภาษาไทยและอังกฤษใน browser ด้วย Tesseract.js
- ส่งเฉพาะข้อความ OCR ไป Gemini ผ่าน Express backend หลังผู้ใช้ยินยอม
- ตรวจรายการซ้ำด้วย reference, SHA-256 image hash และชุดข้อมูลวัน/จำนวนเงิน/ผู้โอน/ผู้รับ
- เก็บภาพสลิปใน Supabase Private Storage
- Dashboard, กราฟแนวโน้ม, สัดส่วนหมวดหมู่, งบประมาณ
- PWA installable และ service worker cache สำหรับ static app shell

## ข้อจำกัดที่ต้องทราบ

1. เว็บไซต์ไม่สามารถอ่านภาพทั้งหมดในแกลเลอรีหรือเฝ้าดูมือถือเบื้องหลังได้ ผู้ใช้ต้องเลือก/แชร์รูปให้เว็บเองผ่าน file picker หรือ Web Share Target ที่ติดตั้งและรองรับ
2. การแชร์รูปเข้า PWA ต้องใช้ Web Share Target manifest ที่แพลตฟอร์มรองรับและมี server route รับ `multipart/form-data`; โครงงานนี้รองรับ file picker, multi-upload และ drag/drop ก่อน ส่วน Web Share Target ยังไม่เปิดใช้งานเพื่อไม่แสดงความสามารถที่ยังไม่มี endpoint รองรับ
3. OCR/AI เป็นตัวช่วยอ่านข้อความ ไม่สามารถยืนยันสลิปแท้หรือพิสูจน์การชำระเงินจริงได้ ต้องตรวจข้อมูลและหลักฐานจากธนาคารก่อนเสมอ
4. Gemini อาจอ่านวัน/จำนวนเงิน/ชื่อผิดได้ ระบบจึงให้ผู้ใช้ตรวจทานก่อนบันทึก และไม่ตัดสิน Income/Expense จากชื่อผู้โอน/ผู้รับ
5. ปุ่ม Auto-save จะบันทึกเฉพาะกรณี AI ส่ง type, amount และ date ครบ แต่ควรปิดไว้หากต้องการตรวจทานทุกครั้ง
6. Excel export ยังเป็น CSV UTF-8 BOM (เปิดด้วย Excel ได้) ไม่ใช่ไฟล์ XLSX
7. UI ส่วนหมวดหมู่แสดงค่าเริ่มต้นและจัดการผ่าน schema; หน้าจอเพิ่ม/แก้ไขหมวดหมู่แบบเต็มและรายงาน AI เชิงคาดการณ์ยังเป็นงานต่อยอด
8. Offline mode cache เฉพาะ static shell; การเขียนรายการ offline และ background sync ยังไม่เปิดใช้ เพราะต้องมี conflict resolution และ queue ที่ปลอดภัย

## ความต้องการ

- Node.js 20+
- npm 10+
- Supabase project
- Gemini API key (สำหรับ AI extraction)

## ติดตั้งและรัน

```bash
npm install
cp .env.example .env
```

ใส่ค่าใน `.env`:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (สงวนไว้ backend เท่านั้น; ใช้ตรวจ JWT; ห้ามใส่ใน VITE_)
- `GEMINI_API_KEY` และ `GEMINI_MODEL` (ค่าเริ่มต้น `gemini-2.5-flash`)

รัน SQL ใน Supabase SQL Editor:
`supabase/migrations/0001_initial_schema.sql`

จากนั้นเปิด terminal แรกสำหรับ frontend:
```bash
npm run dev
```

terminal ที่สองสำหรับ AI backend:
```bash
npm run server
```

Vite proxy สำหรับ local backend ยังต้องเพิ่มก่อนใช้งานใน development หรือเปิด backend ที่ reverse proxy `/api` ได้ โดยตั้ง `server.proxy` ใน `vite.config.ts` เป็น:
```ts
server: { proxy: { '/api': 'http://localhost:8787' } }
```

เปิด `http://localhost:5173`

## Supabase setup

1. สร้าง project ที่ Supabase
2. คัดลอก Project URL และ anon key ไป `.env`
3. SQL Editor → วาง migration ทั้งไฟล์ → Run
4. Authentication → Providers → เปิด Email
5. Storage → ตรวจว่ามี private bucket `slips`
6. ตรวจสอบ RLS policies และทดสอบด้วยผู้ใช้สองบัญชีว่าอ่านข้อมูลข้ามกันไม่ได้

## Backend security

Gemini key อยู่ใน backend environment เท่านั้น ไม่มีการเรียก Gemini จาก browser โดยตรง
`SUPABASE_SERVICE_ROLE_KEY` ไม่จำเป็นต่อ endpoint วิเคราะห์ OCR ใน starter นี้ และไม่ควรใช้กับ browser
มีการตรวจ Supabase JWT และ rate limiting เบื้องต้นใน Express; ก่อนเปิดใช้งานจริงควรเพิ่ม CORS allowlist, audit logging, นโยบาย retention และ monitoring

## Build / Test

```bash
npm test
npm run build
npm run preview
```

## Deploy Vercel

Frontend:
1. Push project เข้า GitHub
2. Vercel → Add New → Project → Import repository
3. Framework: Vite; Build: `npm run build`; Output: `dist`
4. ตั้ง `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` ใน Vercel Environment Variables
5. Deploy

Backend:
- Deploy Express server แยกบน Render/Fly.io/Railway (ไฟล์ `server/index.ts`) หรือย้าย handler ไป Vercel Function ด้วยตนเอง; `vercel.json` ในชุดนี้ตั้งค่าเฉพาะ SPA fallback ไม่ได้ deploy Express server ให้อัตโนมัติ
- ตั้ง `GEMINI_API_KEY` และ `GEMINI_MODEL` (ค่าเริ่มต้น `gemini-2.5-flash`) และ backend environment variables ใน hosting ฝั่ง server เท่านั้น
- ตั้งค่า Vite proxy เฉพาะ local; production ให้กำหนด `VITE_API_BASE_URL` และปรับ fetch endpoint หรือใช้ same-origin reverse proxy
- ตั้ง CORS allowlist และตรวจ JWT ก่อนเปิด public endpoint

## GitHub

```bash
git init
git add .
git commit -m "Initial Smart Expense Tracker"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/smart-expense-tracker.git
git push -u origin main
```

## ทดสอบสลิป

1. Login
2. เปิดเมนู “สแกนสลิป”
3. เลือกรูปสลิปจากเครื่อง (หรือเลือกหลายภาพ)
4. ติ๊ก consent เพื่อส่ง OCR text ไป Gemini
5. กด “อ่านสลิป”
6. ตรวจ amount/date/name/reference/type และแก้ไขได้
7. กดยืนยันบันทึก — ระบบตรวจ duplicate ก่อนบันทึกและอัปโหลดรูปไป private bucket

## รายการที่ควรทำก่อน Production

- เพิ่ม backend JWT verification + rate limiting + CORS
- ย้าย backend เป็น serverless API route และตั้ง API base URL ให้ถูกต้อง
- สร้างหน้าจอจัดการหมวดหมู่/บัญชี/โปรไฟล์ให้ครบ
- เพิ่ม XLSX export/import, category budgets และ transaction filters ตามช่วงวัน
- เพิ่ม duplicate review UI ที่ให้ผู้ใช้เลือกยกเลิก/ยืนยันกรณี false positive
- เพิ่ม integration tests กับ Supabase staging project
- เพิ่ม automated accessibility and mobile browser tests
- ทำ Web Share Target endpoint จริงและทดสอบ Android Chrome / iOS Share Sheet
- ทำ offline write queue + Background Sync พร้อม idempotency key ก่อนเปิดใช้

## โครงสร้าง

```text
src/
  App.tsx
  main.tsx
  styles.css
  types.ts
  lib/
    db.ts
    ocr.ts
    supabase.ts
    utils.ts
    utils.test.ts
server/
  index.ts
supabase/
  migrations/
    0001_initial_schema.sql
public/
  manifest.webmanifest
```
