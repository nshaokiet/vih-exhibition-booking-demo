# VIH Exhibition Booking System (v0.2.0 — Interactive Demo Prototype)

Bilingual (Vietnamese / English) exhibition time-slot booking portal and administrative operations dashboard for the **Innovation Center of Vietnam National University Ho Chi Minh City (VIH – ĐHQG-HCM)**.

> **DEMO NOTICE:** `DEMO — Dữ liệu đăng ký chưa được đồng bộ giữa các thiết bị.`  
> This hosted static prototype uses **anonymized synthetic demonstration data** and browser `LocalStorage` only. No real organization schedules, staff records, or personal contact details are included in this repository.

## Live Demo Files

- `index.html` — Main entry point (Public Booking Portal + `#admin` Administration Dashboard).
- `dangkythamquan.html` — Identical standalone copy for direct file/URL access.
- `MIGRATION_PLAN.md` — Shared database & production backend integration roadmap.

## Demo Administrator Credentials (Demo-Only)

- **Username:** `admin`
- **Password:** `123456`

*(Clearly labeled in-app as demo-only client-side authentication—not production security.)*

## Importing the Private Existing Schedule Locally (Authorized Staff Only)

To demonstrate or inspect the real internal Excel schedule (`VIH _Lịch đón đoàn tham quan Triển lãm.xlsx`) privately without publishing sensitive data:

1. Sign in to the **Admin Portal** (`#admin`) using the demo credentials above.
2. Open **Nhập lịch XLSX / CSV (Import XLSX / CSV)** in the left sidebar.
3. Download the authorized Excel workbook locally from Google Drive (`File → Download → Microsoft Excel (.xlsx)` or `.csv`) without changing the source file or its sharing permissions.
4. Drag-and-drop or upload the `.xlsx` / `.csv` file into the Import dropzone.
   - All parsing runs **100% locally in your browser** (zero server upload, zero external CDN).
   - Multi-interval records (such as multi-session conferences) remain **one parent record** with linked intervals.
   - Visitor ranges (e.g., `200–300`) and unknown visitor counts are preserved accurately.
   - Duplicate detection prevents re-importing or overwriting existing records.
   - Public visitors see only `Không khả dụng / Unavailable` for reserved periods—never internal organization names, staff assignments, or notes.

## Static Hosting Deployment

This project requires **no build step, no backend, and USD 0 hosting cost**:
- **GitHub Pages:** Publish the repository root (`main` branch) via GitHub Pages (HTTPS enabled automatically).
- **Render Static Site / Cloudflare Pages / Netlify:** Point directly to the repository root with no build command and publish directory `.`.
