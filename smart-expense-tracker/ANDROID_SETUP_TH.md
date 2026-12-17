# ติดตั้ง Smart Expense Tracker บน Android

## ภาพรวม
แอปนี้เป็น PWA ไม่ใช่ APK โดยติดตั้งจาก Chrome ได้เมื่อเว็บไซต์ถูก Deploy บน HTTPS แล้ว

## 1) Deploy หน้าเว็บ
1. อัปโหลดโฟลเดอร์โปรเจกต์นี้ขึ้น GitHub repository แบบ Private
2. เชื่อม Repository กับ Vercel แล้ว Deploy ด้วย Vite
3. ตั้ง Environment Variables ฝั่ง Vercel:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_API_BASE_URL` (URL ของ Backend ที่ Deploy แยก)
4. Deploy ใหม่หลังตั้งค่า Environment Variables

## 2) ตั้งค่า Supabase
1. สร้าง Supabase project
2. รัน SQL จาก `supabase/migrations/0001_initial_schema.sql` ใน SQL Editor
3. เปิด Email provider ใน Authentication
4. ตรวจสอบว่า bucket `slips` เป็น Private และ RLS policies ถูกสร้างครบ
5. ใช้ Project URL และ anon/publishable key เป็น Environment Variables ของ Frontend

## 3) Deploy Backend สำหรับ Gemini
Backend อยู่ใน `server/index.ts` เป็น Express app ต้อง Deploy แยกจาก Vercel Static Frontend (หรือย้ายเป็น serverless function ก่อน)
ตั้งค่าฝั่ง Backend เท่านั้น:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (ห้ามใส่ใน VITE_ และห้าม commit)
- `GEMINI_API_KEY`
- `GEMINI_MODEL` (เช่น `gemini-2.5-flash`)
- `PORT` (ผู้ให้บริการมักกำหนดให้อัตโนมัติ)

นำ URL ของ Backend ไปตั้งเป็น `VITE_API_BASE_URL` ใน Vercel แล้ว Redeploy Frontend

## 4) ติดตั้งบน Android
1. เปิด URL เว็บที่ Deploy แล้วด้วย Google Chrome บน Android
2. เข้าสู่ระบบด้วยบัญชีส่วนตัว
3. เปิดเมนู Chrome (จุดสามจุด)
4. เลือก **ติดตั้งแอป** หรือ **เพิ่มลงในหน้าจอหลัก**
5. ยืนยันการติดตั้ง แล้วเปิด SmartExpense จากไอคอนบนหน้าจอ

## 5) ถ่ายรูปสลิป
1. เปิดเมนูสแกนสลิป
2. แตะ **ถ่ายรูปสลิป** เพื่อเปิดกล้องหลัง หรือแตะ **เลือกจากแกลเลอรี**
3. ตรวจสอบข้อมูล OCR/AI ทุกครั้งก่อนกดบันทึก

## ข้อควรรู้
- PWA ต้องเปิดผ่าน HTTPS จึงจะติดตั้งและใช้ Service Worker ได้ตามปกติ
- การแคชออฟไลน์ในเวอร์ชันนี้เก็บเฉพาะ app shell; การเพิ่ม/แก้ไขรายการขณะออฟไลน์และ sync ภายหลังยังไม่รองรับ
- OCR ใช้ทรัพยากรเครื่อง และการวิเคราะห์ AI ต้องเชื่อมต่ออินเทอร์เน็ต
- ห้าม commit `.env`, Gemini API key หรือ Supabase service-role key ขึ้น GitHub
- GitHub Pages ไม่สามารถรัน Express backend ได้โดยตรง
