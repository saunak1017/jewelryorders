# Order Sheet Builder (Rightclick + Bombay) — Cloudflare Pages + D1

This repo builds a client-shareable order view from two Excel formats:
- Type A: Rightclick (grid-based)
- Type B: Bombay (row-based)

## Where to put your logo
Put your logo at: `public/company-logo.png` (PNG format) — filename must be exactly `company-logo.png`.

## Local dev
```bash
npm install
npm run dev
```

## Deploy on Cloudflare Pages (GitHub)
**Build settings**
- Framework preset: None / No framework (if Vite isn’t available)
- Build command: `npm run build`
- Build output directory: `dist`

### D1 database
Create a D1 database and run `migrations/0001_init.sql` in its Console.

### Bindings (required)
In your Pages project settings, add a D1 binding:
- Variable name: `DB`
- Database: your new D1 database

Then redeploy.

## Notes about images
Excel exports often store images as floating objects. Browser-side parsing cannot reliably extract those images.
This tool supports **manual per-item image upload** during review; images are stored in the generated payload.

If you want fully automatic image extraction + storage, the next step is integrating Cloudflare R2 (optional).
