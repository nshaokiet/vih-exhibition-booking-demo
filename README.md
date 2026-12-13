# VIH Exhibition Booking System (v0.3.0)

Bilingual (Vietnamese / English) exhibition visit registration portal and administrative operations dashboard for the **VNUHCM Innovation Hub (Trung tâm Đổi mới sáng tạo ĐHQG-HCM)**.

> **Lưu ý / Notice:** `DEMO — Dữ liệu đăng ký chưa được đồng bộ giữa các thiết bị.`  
> Static browser prototype using `LocalStorage` with zero fake sample bookings pre-populated.

## Files

- `index.html` — Main entry point (Public Booking Portal + `#admin` Administration Dashboard).
- `dangkythamquan.html` — Standalone copy for direct URL/file access.
- `assets/vih-logo.png` — Official VNUHCM Innovation Hub logo.
- `MIGRATION_PLAN.md` — Shared database & production backend integration roadmap.

## Contact Information

- **Người liên hệ / Contact:** ThS. Phạm Thị Luyến
- **Đơn vị / Organization:** Trung tâm Đổi mới sáng tạo ĐHQG-HCM (VNUHCM Innovation Hub)
- **Số điện thoại / Phone:** 0917.393.363
- **Email:** ptluyen.vih@vnuhcm.edu.vn

## Importing an Existing Schedule Locally (Authorized Staff Only)

1. Sign in to `#admin` with an authorized administrator account.
2. Open **Nhập lịch XLSX / CSV (Import XLSX / CSV)** in the sidebar.
3. Upload a locally downloaded `.xlsx` or `.csv` workbook (parsed 100% locally inside your browser; never uploaded to a server).
