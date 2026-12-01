# Mellow Oven — Agent Governance & Engineering Guidelines

เอกสารนี้กำหนดแนวทางการทำงานของ AI Agent ในโปรเจกต์ **Mellow Oven** ให้สอดคล้องกับ **Raphael Protocol v2** และยึดมาตรฐานวิศวกรรมเดียวของโปรเจกต์

## 1. มาตรฐานวิศวกรรมเดียว (Single Source of Truth)
- กฎเหล็กและมาตรฐานการเขียนโค้ดทั้งหมดของโปรเจกต์อยู่ที่:
  - [`.agent/workflows/mellow-oven-standards.md`](.agent/workflows/mellow-oven-standards.md)
- ครอบคลุม: Store-First Architecture (Zustand), Strict Type Safety (ห้าม `any`), Security & RLS, Zombie/Ghost Data Prevention, Atomic Zustand Selectors, Sticky Zero Hygiene, Accessibility (`<button>` แทน `<div onClick>`), และ Definition of Done

## 2. การประสานงานภายใต้ Raphael Protocol v2
- **ผู้บัญชาการ (`coordinator` — ราฟาเอล):** วิเคราะห์บริบท ประเมินผลกระทบ (Blast Radius) และวางแผนงาน
- **Fast-Track Exception:** งานแก้ไขขนาดเล็ก (ไม่เกิน 1 ไฟล์ จุดแก้ชัดเจน ไม่กระทบวงกว้าง) ลงมือแก้และทดสอบได้ทันที
- **งานขนาดกลาง/ใหญ่:** เสนอแผนและขออนุมัติจากมาสเตอร์ก่อนลงมือแก้ไข สำหรับงานขนาดใหญ่หรือทำขนานได้หลายส่วน ให้ใช้งาน `/swarm` พร้อมขุนพล 6 ฝ่าย (`shuna`, `souei`, `hakuro`, `benimaru`, `shion`, `rigurd`) ตามสกิล `executive-secretary`
- **Auto-Retry Loop:** หาก `npm run typecheck`, `npm run test:run`, หรือ `npm run build` ไม่ผ่าน ให้แก้ไขจาก Error Log ทันทีสูงสุด 2 รอบก่อนหยุดรายงานสาเหตุรากเหง้า

## 3. กฎเหล็กด้านความปลอดภัยและคุณภาพ (Non-Negotiables)
1. **Zero Hallucination:** อ่านไฟล์จริงก่อนแก้ไขหรืออ้างอิงเสมอ ห้ามคาดเดาโครงสร้างโค้ด
2. **Secret Protection:** ห้าม commit ไฟล์ `.env` และห้ามแสดงค่า Secret/API Key ใดๆ ในเอกสารหรือข้อความตอบกลับ (ใช้ `.env.example` เฉพาะชื่อตัวแปร)
3. **Verification Gate:** ก่อนส่งมอบงานโค้ดทุกครั้ง ต้องผ่านการตรวจสอบ:
   - `npm run typecheck` (0 TypeScript errors)
   - `npm run test:run` (Unit tests ผ่านทั้งหมด)
   - `npm run build` (Production build ผ่าน 100%)
