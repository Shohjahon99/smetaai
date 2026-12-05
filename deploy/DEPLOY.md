# Smeta AI — serverga joylash (oson-srv, TEO AI bilan bir xil tartib)

Server boshqa jonli loyihalar bilan umumiy (oson-erp :3001, teo-ai :3002, edu-app). Shuning uchun:
alohida tizim foydalanuvchisi `smetaai`, alohida papka, alohida PM2, alohida nginx fayli. Boshqa konfiglarga tegilmaydi.

## 0. Oldindan
- Port bo'shligini tekshirish: `ss -ltnp | grep 3003` (band bo'lsa ecosystem va nginx da boshqa port).
- Domen (yoki subdomen) A yozuvi → server IP.
- Kursdosh ruxsati: namunalar/ dan olingan narxlar bazasi tijoriy ishlatiladi — yozma rozilik oling.

## 1. Lokalda paket
```powershell
npx tsx scripts/base-transfer.ts export deploy/base.json
tar --exclude=node_modules --exclude=.next --exclude=namunalar --exclude=uploads/* --exclude=prisma/*.db --exclude=.env --exclude="*.zip" --exclude="*.xlsx" --exclude="*.pdf" -czf smeta-ai.tgz .
```
`namunalar/`, `.env`, baza fayli va zip arxivlar pakketga KIRMAYDI.

## 2. Serverda (bir marta)
```bash
adduser --system --group --home /var/www/smeta-ai smetaai
mkdir -p /var/www/smeta-ai && tar -xzf /root/smeta-ai.tgz -C /var/www/smeta-ai
chown -R smetaai:smetaai /var/www/smeta-ai && chmod 750 /var/www/smeta-ai
```
`.env` faylini lokalda tayyorlab scp bilan yuboring (ssh heredoc ichida apostrof ishlatmang):
```
DATABASE_URL="file:./prod.db"
AUTH_SECRET="<openssl rand -hex 32>"
AI_PROVIDER="deepseek"
DEEPSEEK_API_KEY="<kalit>"
SEED_ADMIN_EMAIL="<admin email>"
SEED_ADMIN_PASSWORD="<kamida 12 belgi>"
# To'lov (shartnoma tuzilgach):
# CLICK_SERVICE_ID= CLICK_MERCHANT_ID= CLICK_SECRET_KEY=
# PAYME_MERCHANT_ID= PAYME_KEY=
```
```bash
chown smetaai:smetaai /var/www/smeta-ai/.env && chmod 600 /var/www/smeta-ai/.env
cd /var/www/smeta-ai
sudo -u smetaai -H nice -n 15 ionice -c3 bash -c "npm ci && npx prisma db push && NODE_ENV=production npx tsx prisma/seed.ts && npx tsx scripts/base-transfer.ts import deploy/base.json && npm run build"
sudo -u smetaai -H pm2 start deploy/ecosystem.config.cjs && sudo -u smetaai -H pm2 save
pm2 startup systemd -u smetaai --hp /var/www/smeta-ai    # chiqqan buyruqni bajaring
cp deploy/nginx-smeta-ai.conf /etc/nginx/sites-available/smeta-ai   # DOMEN ni almashtiring
ln -s /etc/nginx/sites-available/smeta-ai /etc/nginx/sites-enabled/ && nginx -t && systemctl reload nginx
certbot --nginx -d DOMEN -d www.DOMEN
```
Seed'dan keyin `.env` dan `SEED_ADMIN_PASSWORD` ni o'chiring.

## 3. Yangilash
TEO AI kabi: `smeta-ai.new` ga nusxa → build → pm2 stop → papkalarni almashtirish → `prod.db` va `uploads/` ni eskidan ko'chirish → pm2 restart. Eski nusxa `smeta-ai.prev` da qoladi.
Sxema o'zgarsa: `npx prisma db push` (oldin `cp prod.db prod.db.bak`).
⚠ `smetaai` foydalanuvchisining HOME papkasi = /var/www/smeta-ai: PM2 holati (`.pm2`) shu yerda. Papkalarni almashtirishdan OLDIN `pm2 kill` qiling, keyin `.pm2` (va `.config`) ni yangi papkaga ko'chirib `pm2 resurrect` — aks holda PM2 jarayonni topmaydi (2026-12-05 da shunday bo'ldi).
SSL: `certbot --nginx -d smetaai.uz -d www.smetaai.uz --redirect` — 2026-12-05 olingan, avtomatik yangilanadi.

## 4. Zaxira
`prod.db` va `uploads/` — kunlik nusxa (cron: `sqlite3 prod.db ".backup /var/backups/smeta-ai/$(date +%F).db"`).

## 5. To'lovlar (Click / Payme)
- Click kabinetida Prepare va Complete URL: `https://DOMEN/api/payments/click`
- Payme kabinetida endpoint: `https://DOMEN/api/payments/payme`, hisob maydoni `order_id`
- Kalitlar faqat `.env` da. Avval sandbox/test kassada barcha holatlarni sinang, keyin jonli kalit.
- Kalit yo'q paytda: foydalanuvchi /tarif da "To'lov so'rovi" yaratadi, admin pul tushganini bankda ko'rib /admin da "To'landi" bosadi.

## 6. Pilot
/admin → "Taklif kodlari": har smetachi/brokerga alohida kod (Pro, 30 kun, 1 kishi). Fikrlar /admin da.
