# Panduan Setup Supabase Read-Mirror — Hikmahku Hub

Arsitektur **Read-Mirror Cache + Write-Through**:
- **Google Sheets** tetap 100% *Single Source of Truth* (semua simpan, ubah, hapus, upload Drive, dan audit log masuk ke `code.gs` dengan `LockService`).
- **Supabase Postgres + Edge Function** bertindak sebagai *fast read mirror* (~100–250 ms) yang memverifikasi token sesi Hikmahku (`AUTH_HMAC_SECRET`).
- Jika Supabase sedang tidak aktif atau belum pernah disinkronkan (`MIRROR_COLD`), `gasClient.ts` otomatis *fallback* diam-diam ke GAS `/exec`.

## 1. Jalankan Skema SQL di Supabase
1. Buka **Supabase Dashboard → SQL Editor → New Query**.
2. Tempel seluruh isi `supabase/migrations/001_hikmahku_read_mirror.sql` lalu klik **Run**.
3. Pastikan 6 tabel (`hikmahku_mirror_meta`, `hikmahku_allowlist`, `hikmahku_projects`, `hikmahku_tasks`, `hikmahku_documents`, `hikmahku_activity_comments`) dan RPC `hikmahku_replace_sheet_mirror` berhasil dibuat dengan **RLS aktif penuh** (zero akses publik/anon).

## 2. Deploy Supabase Edge Function (`hikmahku-read-mirror`)
Jalankan di terminal menggunakan Supabase CLI (ganti nilai `AUTH_HMAC_SECRET` agar **sama persis** dengan properti `AUTH_HMAC_SECRET` di Apps Script):

```bash
supabase login
supabase link --project-ref <PROJECT_REF_ANDA>

# Set secret verifikasi token sesi (HARUS identik dengan AUTH_HMAC_SECRET di Apps Script)
supabase secrets set AUTH_HMAC_SECRET="<ISI_AUTH_HMAC_SECRET_DARI_APPS_SCRIPT>"

# Deploy Edge Function (--no-verify-jwt karena verifikasi token dilakukan langsung pakai HMAC Hikmahku)
supabase functions deploy hikmahku-read-mirror --no-verify-jwt
```

URL Edge Function Anda akan berbentuk:
`https://<PROJECT_REF_ANDA>.supabase.co/functions/v1/hikmahku-read-mirror`

## 3. Konfigurasi Apps Script (`backend/code.gs`)
1. Tempel `backend/code.gs` terbaru ke proyek Apps Script Hikmahku Hub, lalu **Deploy → Manage deployments → Edit → New version**.
2. Buka **Project Settings → Script Properties**, tambahkan:
   - `SUPABASE_URL` = `https://<PROJECT_REF_ANDA>.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` = *service_role key* dari Supabase (**Settings → API**). Jangan pernah masukkan key ini ke frontend!
   - `SUPABASE_MIRROR_ENABLED` = `true`
3. Di editor Apps Script, jalankan fungsi:
   - `syncAllToSupabase()` sekali untuk mengisi mirror pertama kali dari Google Sheets.
   - `installSupabaseSyncTrigger()` sekali untuk memasang rekonsiliasi otomatis setiap 5 menit (menjaga sinkronisasi bila ada yang mengedit langsung di Google Sheets).

## 4. Aktifkan di Frontend (Cloudflare Pages / `.env`)
Tambahkan environment variable berikut di Cloudflare Pages (**Settings → Environment Variables**) atau `.env.local`, lalu re-deploy:

```env
VITE_SUPABASE_MIRROR_URL=https://<PROJECT_REF_ANDA>.supabase.co/functions/v1/hikmahku-read-mirror
VITE_SUPABASE_ANON_KEY=<ANON_KEY_SUPABASE_OPSIONAL>
```

Jika `VITE_SUPABASE_MIRROR_URL` dikosongkan, aplikasi otomatis berjalan normal langsung ke GAS `/exec` seperti biasa.
