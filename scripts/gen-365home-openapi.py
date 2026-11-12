#!/usr/bin/env python3
"""
Sinh file OpenAPI cho TOÀN BỘ API của dự án 365home-cms (Laravel) để import vào Docs-api.

Nguồn dữ liệu (không đoán, đọc trực tiếp từ dự án):
  - `php artisan route:list --json`  -> method, đường dẫn, controller@action, middleware (xác thực, throttle)
  - mã controller: docblock phía trên method (mô tả, query/body), `->validate([...])` (tham số),
    `response()->json([...], status)` và `abort(status, 'msg')` (ví dụ response và mã lỗi)
  - các file mô tả viết tay (samples/*.openapi.yaml) ghi đè lên bản tự sinh khi trùng method + path

Cách chạy (từ thư mục Docs-api):
  python scripts/gen-365home-openapi.py --project E:/LapTrinh/Web/365Home/365home-cms
"""
import argparse
import json
import re
import subprocess
import sys
from collections import OrderedDict
from pathlib import Path

import yaml

# ───────────────────────────── module (nhóm) ─────────────────────────────
# Mỗi module = một tài nguyên nhỏ (đăng nhập, tài khoản, phòng ban, chức vụ...). Tên dạng "Đối tượng · Module".
# Thứ tự trong MODULES là thứ tự hiển thị. Một đường dẫn thuộc module có biểu thức khớp DÀI NHẤT
# (nên "admin/rooms/{id}/copy" thuộc "Sao chép", không thuộc "Phòng").
ID = r"\{[^}/]+\}"
MODULES = [
    # ── Khách (app/web đặt phòng) ──
    ("Homestay Client · Xác thực (OTP, đăng nhập, đăng ký)", [r"^auth/(send-otp|verify-otp|login|register|logout)"]),
    ("Homestay Client · Tài khoản & hồ sơ", [r"^auth/(me|account|change-password|deactivate|companions)"]),
    ("Homestay Client · Thiết bị (FCM)", [r"^auth/device-token"]),
    ("Homestay Client · Cấu hình & trang chủ", [r"^v1/(config|home|popups)", r"^check-domain"]),
    ("Homestay Client · Sự kiện", [r"^v1/events"]),
    ("Homestay Client · Trang nội dung & tiện ích", [r"^pages/", r"^v2/banks", r"^graphql", r"^app-error-reports", r"^v1/ask-user"]),
    ("Homestay Client · Tỉnh/thành", [r"^v1/(provinces|guest/provinces)"]),
    ("Homestay Client · Phường/xã & địa chỉ", [r"^v1/wards", r"^v2/(ward|address)"]),
    ("Homestay Client · Tìm kiếm", [r"^v1/search"]),
    ("Homestay Client · Chi nhánh", [r"^v1/branches"]),
    ("Homestay Client · Loại phòng", [r"^(v1/)?room-types"]),
    ("Homestay Client · Phòng", [rf"^rooms/{ID}$", rf"^rooms/{ID}/(dates|price-preview|guest-surcharge-preview)", r"^slots$"]),
    ("Homestay Client · Giữ chỗ", [rf"^rooms/{ID}/(hold|time-slot-hold)"]),
    ("Homestay Client · Đơn đặt phòng", [r"^(guest/)?orders$", rf"^(guest/)?orders/{ID}$"]),
    ("Homestay Client · Thanh toán đơn", [rf"^(guest/)?orders/{ID}/(extra|extra-charge-qr|remaining-payment|retry-payment|payment-qr|payment-status)"]),
    ("Homestay Client · Dịch vụ của đơn", [rf"^orders/{ID}/services"]),
    ("Homestay Client · Check-in & mở khóa", [r"^checkin", rf"^(guest/)?orders/{ID}/unlock"]),
    ("Homestay Client · Quét CCCD", [r"^cccd/", r"^guest/cccd"]),
    ("Homestay Client · Đánh giá phòng", [rf"^rooms/{ID}/ratings"]),
    ("Homestay Client · Yêu thích", [r"^wishlist"]),
    ("Homestay Client · Mã giảm giá", [r"^coupons"]),
    ("Homestay Client · Hạng thành viên", [r"^membership"]),
    ("Homestay Client · Giới thiệu bạn bè", [r"^referrals"]),
    ("Homestay Client · Thông báo", [r"^(guest/)?notifications"]),
    ("Homestay Client · Chat hỗ trợ", [r"^chat"]),
    ("Homestay Client · Mini game", [r"^(v1/)?mini-games"]),
    ("Homestay Client · Bộ sưu tập & thẻ cào", [r"^games/"]),
    # ── Công khai (không cần đăng nhập) ──
    ("Đối tác (công khai) · Đăng ký hợp tác", [r"^public/partner-onboarding"]),
    ("Đối tác (công khai) · Hồ sơ đăng ký (tài liệu)", [rf"^public/partner-onboarding/{ID}/documents"]),
    ("Đối tác (công khai) · Hợp đồng đăng ký", [rf"^public/partner-onboarding/{ID}/contract"]),
    ("Đối tác (công khai) · Loại hồ sơ pháp lý", [r"^public/legal-document-types"]),
    ("Đối tác (công khai) · Điều khoản", [r"^public/terms"]),
    ("Đối tác (công khai) · Ký hợp đồng đối tác (link)", [r"^partner-contracts/"]),
    ("Minihouse Client · Tìm phòng - Phòng", [r"^minihouse/public/rooms", r"^v1/minihouse/"]),
    ("Minihouse Client · Tìm phòng - Tòa nhà & khu vực", [r"^minihouse/public/(buildings|zones|amenities)"]),
    ("Minihouse Client · Tìm phòng - Yêu cầu thuê", [r"^minihouse/public/rental-inquiries"]),
    ("Minihouse Client · Mua gói", [r"^public/minihouse-"]),
    ("Minihouse Client · Xác minh hợp đồng", [r"^minihouse/(contract-verify|contract-document)"]),
    ("Minihouse Client · Webhook thanh toán", [r"^minihouse/webhook"]),
    # ── Cư dân (cổng khách thuê Minihouse) ──
    ("Minihouse Client · Đăng nhập", [r"^minihouse/portal/(login|logout|otp|select-profile)"]),
    ("Minihouse Client · Tổng quan", [r"^minihouse/portal/dashboard"]),
    ("Minihouse Client · Hồ sơ & mật khẩu", [r"^minihouse/portal/(profile|password)"]),
    ("Minihouse Client · Hợp đồng", [r"^minihouse/portal/contracts"]),
    ("Minihouse Client · Hợp đồng điện tử", [rf"^minihouse/portal/contracts/{ID}/document"]),
    ("Minihouse Client · Khóa cửa phòng", [rf"^minihouse/portal/contracts/{ID}/(lock-code|unlock)"]),
    ("Minihouse Client · Hóa đơn & thanh toán", [r"^minihouse/portal/(invoices|payments)"]),
    ("Minihouse Client · Phương tiện", [r"^minihouse/portal/vehicles"]),
    ("Minihouse Client · Phản hồi", [r"^minihouse/portal/feedback"]),
    ("Minihouse Client · Thông báo & push token", [r"^minihouse/portal/(notifications|push-token)"]),
    ("Minihouse Client · Chat", [r"^minihouse/portal/chat"]),
    ("Minihouse Client · Quét CCCD", [r"^minihouse/portal/cccd"]),
    # ── Admin (Homestay) ──
    ("Homestay Admin · Xác thực", [r"^admin/(login|logout)$"]),
    ("Homestay Admin · Tài khoản của tôi", [r"^admin/me"]),
    ("Homestay Admin · Thiết bị (FCM)", [r"^admin/fcm-token"]),
    ("Homestay Admin · Dashboard - Tổng quan", [r"^admin/dashboard/(overview|kpi-stats|rankings)"]),
    ("Homestay Admin · Dashboard - Công suất phòng", [r"^admin/dashboard/occupancy"]),
    ("Homestay Admin · Dashboard - Hoa hồng", [r"^admin/dashboard/commission-stats"]),
    ("Homestay Admin · Dashboard - Lễ tân", [r"^admin/dashboard/front-desk"]),
    ("Homestay Admin · Báo cáo - Doanh thu & tài chính", [r"^admin/reports/(revenue|financial|end-of-day)"]),
    ("Homestay Admin · Báo cáo - Đặt phòng & phòng", [r"^admin/reports/(booking|room)"]),
    ("Homestay Admin · Báo cáo - Khách hàng", [r"^admin/reports/customer"]),
    ("Homestay Admin · Báo cáo - Lễ tân & đối tác", [r"^admin/reports/(receptionist|partners)"]),
    ("Homestay Admin · Chi nhánh", [r"^admin/branches"]),
    ("Homestay Admin · Danh mục", [r"^admin/categories"]),
    ("Homestay Admin · Loại phòng", [r"^admin/room-types"]),
    ("Homestay Admin · Dịch vụ bổ sung", [r"^admin/services"]),
    ("Homestay Admin · Thẻ (tags)", [r"^admin/tags"]),
    ("Homestay Admin · Phòng", [r"^admin/rooms$", rf"^admin/products(/{ID})?$", r"^admin/products/discount-settings"]),
    ("Homestay Admin · Phòng - Cấu hình & trạng thái", [rf"^admin/rooms/{ID}/(booking-settings|confirm-cleaning|room-type|status)"]),
    ("Homestay Admin · Phòng - Khóa cửa", [r"^admin/rooms/emergency-lock", rf"^admin/rooms/{ID}/(emergency-lock|unlock)"]),
    ("Homestay Admin · Phòng - Sao chép", [rf"^admin/rooms/{ID}/copy"]),
    ("Homestay Admin · Giá - Giá theo ngày", [rf"^admin/rooms/{ID}/(date-pricing|dates)"]),
    ("Homestay Admin · Giá - Giá phòng", [rf"^admin/rooms/{ID}/pricing"]),
    ("Homestay Admin · Giá - Khung giờ", [r"^admin/time-slots", r"^admin/rooms/time-slots", rf"^admin/products/{ID}/time-slots", rf"^admin/rooms/{ID}/time-slots"]),
    ("Homestay Admin · Giá - Bảng giá", [r"^admin/price-boards"]),
    ("Homestay Admin · Giá - Mẫu giá", [r"^admin/price-templates"]),
    ("Homestay Admin · Chặn phòng", [rf"^admin/rooms/{ID}/block"]),
    ("Homestay Admin · Giữ chỗ", [rf"^admin/rooms/{ID}/(hold|time-slot-hold)"]),
    ("Homestay Admin · Mã giảm giá", [r"^admin/coupons"]),
    ("Homestay Admin · Khuyến mãi", [r"^admin/promotions", rf"^admin/rooms/{ID}/promotions"]),
    ("Homestay Admin · Đơn - Danh sách & chi tiết", [r"^admin/orders$", rf"^admin/orders/{ID}$"]),
    ("Homestay Admin · Đơn - Xem trước giá", [rf"^admin/orders/preview", rf"^admin/orders/{ID}/preview"]),
    ("Homestay Admin · Đơn - Thanh toán & hoàn tiền", [rf"^admin/orders/{ID}/(extra|extra-charge-qr|remaining-payment|retry-payment|refund)$"]),
    ("Homestay Admin · Đơn - Khách & CCCD", [rf"^admin/orders/lookup-visibility", rf"^admin/orders/{ID}/(cccds|guests)"]),
    ("Homestay Admin · Đơn - Check-in/out & mở cổng", [rf"^admin/orders/{ID}/(manual-checkin|manual-checkout|unlock|open-gate)"]),
    ("Homestay Admin · Mật mã khóa thủ công", [r"^admin/manual-lock-passwords"]),
    ("Homestay Admin · Khóa TTLock", [r"^admin/ttlock"]),
    ("Homestay Admin · Khách hàng", [r"^admin/customers$", rf"^admin/customers/{ID}$", rf"^admin/customers/{ID}/(assign-coupon|assign-tier)"]),
    ("Homestay Admin · Người đi cùng", [rf"^admin/customers/{ID}/companions"]),
    ("Homestay Admin · Chặn số điện thoại", [r"^admin/phone-blocks", rf"^admin/customers/{ID}/branch-blocks"]),
    ("Homestay Admin · Đánh giá của khách", [r"^admin/ratings"]),
    ("Homestay Admin · Khai báo CCCD", [r"^admin/cccd-declarations"]),
    ("Homestay Admin · Quét CCCD", [r"^admin/cccd/"]),
    ("Homestay Admin · Hạng thành viên", [r"^admin/membership-tiers"]),
    ("Homestay Admin · Sự kiện", [r"^admin/events"]),
    ("Homestay Admin · Thông báo", [r"^admin/notifications"]),
    ("Homestay Admin · Thông báo đẩy", [r"^admin/push-notification"]),
    ("Homestay Admin · Giới thiệu bạn bè", [r"^admin/games/referral"]),
    ("Homestay Admin · Chat", [r"^admin/chat"]),
    ("Homestay Admin · Lỗi ứng dụng", [r"^admin/app-errors"]),
    ("Homestay Admin · Mini game - Bộ sưu tập", [r"^admin/games/collections"]),
    ("Homestay Admin · Mini game - Thẻ cào", [r"^admin/games/scratch-card"]),
    ("Homestay Admin · Mini game - Công cụ thử", [r"^admin/games/dev"]),
    ("Homestay Admin · Nhân viên", [r"^admin/employees"]),
    ("Homestay Admin · Phòng ban", [r"^admin/departments"]),
    ("Homestay Admin · Chức vụ", [r"^admin/positions"]),
    ("Homestay Admin · Mẫu lương", [r"^admin/salary-templates"]),
    ("Homestay Admin · Loại lương", [r"^admin/salary-types"]),
    ("Homestay Admin · Phụ cấp", [r"^admin/allowance-types"]),
    ("Homestay Admin · Khấu trừ", [r"^admin/deduction-types"]),
    ("Homestay Admin · Camera", [r"^admin/cameras"]),
    ("Homestay Admin · Camera - Sự kiện & bản ghi", [rf"^admin/cameras/{ID}/(events|recording|recordings|playback-url)"]),
    ("Homestay Admin · Camera - Cấu hình", [r"^admin/camera-(settings|options)"]),
    ("Homestay Admin · Kho - Danh mục", [r"^admin/warehouse/categories"]),
    ("Homestay Admin · Kho - Đơn vị tính", [r"^admin/warehouse/units"]),
    ("Homestay Admin · Kho - Vật tư", [r"^admin/warehouse/(items|scan)"]),
    ("Homestay Admin · Kho - Nhập kho", [r"^admin/warehouse/stock-ins"]),
    ("Homestay Admin · Kho - Xuất kho", [r"^admin/warehouse/stock-outs"]),
    ("Homestay Admin · Kho - Kiểm kho", [r"^admin/warehouse/stock-checks"]),
    ("Homestay Admin · Kho - Trả kho", [r"^admin/warehouse/stock-returns"]),
    ("Homestay Admin · Gói dịch vụ", [r"^admin/subscription"]),
    ("Homestay Admin · Cấu hình ký hợp đồng", [r"^admin/signing-settings"]),
    ("Homestay Admin · Dữ liệu mẫu", [r"^admin/sample-data"]),
    # ── Super Admin (quản trị đối tác) ──
    ("Super Admin · Đối tác Homestay", [r"^admin/partners$", rf"^admin/partners/{ID}$", r"^admin/partners/(scan-dossier|free-trial|legacy-orders)", rf"^admin/partners/{ID}/(suspend|reactivate|resend-credentials|status-logs|free-trial|legacy-orders)"]),
    ("Super Admin · Đối tác Minihouse", [r"^admin/minihouse/partners$", rf"^admin/minihouse/partners/{ID}$", rf"^admin/minihouse/partners/{ID}/(suspend|reactivate|resend-credentials|status-logs|signup|subscription)"]),
    ("Super Admin · Phân công đối tác", [rf"^admin/(minihouse/)?partners/{ID}/(branch-assignments|building-assignments|user-assignments)"]),
    ("Super Admin · Cơ sở đối tác", [rf"^admin/partners/{ID}/facilities"]),
    ("Super Admin · Tài chính đối tác", [rf"^admin/(minihouse/)?partners/{ID}/financial"]),
    ("Super Admin · Hợp đồng đối tác Homestay", [rf"^admin/partners/{ID}/contract"]),
    ("Super Admin · Hợp đồng đối tác Minihouse", [rf"^admin/minihouse/partners/{ID}/contract"]),
    ("Super Admin · Hồ sơ pháp lý", [rf"^admin/(minihouse/)?partners/{ID}/legal-documents"]),
    ("Super Admin · Điều khoản", [rf"^admin/(minihouse/)?(partners/{ID}/)?terms"]),
    ("Super Admin · Đối soát", [rf"^admin/(partners/{ID}/)?settlements"]),
    ("Super Admin · Ký quỹ (Escrow)", [rf"^admin/(partners/{ID}/escrow|escrow-settings)"]),
    ("Super Admin · Kênh thanh toán đối tác", [rf"^admin/partners/{ID}/payment-channel"]),
    ("Super Admin · Hoàn tiền", [rf"^admin/partners/{ID}/refund-claims", rf"^admin/orders/{ID}/refund-claims"]),
    ("Super Admin · Chiến dịch coupon", [rf"^admin/partners/{ID}/coupon-campaigns"]),
    ("Super Admin · Duyệt thay đổi", [r"^admin/approvals"]),
    ("Super Admin · Thanh toán gói Minihouse", [r"^admin/minihouse/subscription-payments"]),
    # ── Minihouse Admin ──
    ("Minihouse Admin · Tòa nhà", [r"^admin/minihouse/buildings"]),
    ("Minihouse Admin · Tiện ích", [r"^admin/minihouse/amenities"]),
    ("Minihouse Admin · Phòng", [rf"^admin/minihouse/rooms$", rf"^admin/minihouse/rooms/{ID}$"]),
    ("Minihouse Admin · Khóa khẩn cấp & mở khóa phòng", [r"^admin/minihouse/rooms/emergency-lock", rf"^admin/minihouse/rooms/{ID}/(emergency-lock|lock|unlock)"]),
    ("Minihouse Admin · Hợp đồng", [r"^admin/minihouse/contracts"]),
    ("Minihouse Admin · Hợp đồng điện tử", [rf"^admin/minihouse/contracts/{ID}/document"]),
    ("Minihouse Admin · Mã khóa cửa hợp đồng", [rf"^admin/minihouse/contracts/{ID}/lock-code"]),
    ("Minihouse Admin · Cư dân", [r"^admin/minihouse/tenants"]),
    ("Minihouse Admin · Phương tiện", [r"^admin/minihouse/vehicles"]),
    ("Minihouse Admin · Bảng giá gửi xe", [r"^admin/minihouse/vehicle-rates"]),
    ("Minihouse Admin · Khai báo lưu trú", [r"^admin/minihouse/residence-declarations"]),
    ("Minihouse Admin · Quét CCCD", [r"^admin/minihouse/cccd"]),
    ("Minihouse Admin · Hóa đơn", [r"^admin/minihouse/invoices"]),
    ("Minihouse Admin · Thanh toán hóa đơn", [rf"^admin/minihouse/invoices/{ID}/payments"]),
    ("Minihouse Admin · Giao dịch", [r"^admin/minihouse/transactions"]),
    ("Minihouse Admin · Chỉ số điện nước", [r"^admin/minihouse/metering-readings"]),
    ("Minihouse Admin · Phụ thu", [r"^admin/minihouse/surcharges"]),
    ("Minihouse Admin · TTLock - Thẻ từ", [r"^admin/minihouse/ttlock/cards"]),
    ("Minihouse Admin · TTLock - Vân tay", [r"^admin/minihouse/ttlock/fingerprints"]),
    ("Minihouse Admin · TTLock - Mật mã", [r"^admin/minihouse/ttlock/passcodes"]),
    ("Minihouse Admin · TTLock - Khóa & bản ghi", [r"^admin/minihouse/ttlock/(locks|records)"]),
    ("Minihouse Admin · TTLock - Cấu hình", [r"^admin/minihouse/ttlock-settings"]),
    ("Minihouse Admin · Camera", [r"^admin/minihouse/cameras"]),
    ("Minihouse Admin · Camera - Sự kiện & bản ghi", [rf"^admin/minihouse/cameras/{ID}/(events|recording|recordings|playback-url)"]),
    ("Minihouse Admin · Camera - Cấu hình", [r"^admin/minihouse/camera-(settings|options)"]),
    ("Minihouse Admin · Kho - Danh mục", [r"^admin/minihouse/warehouse-categories"]),
    ("Minihouse Admin · Kho - Đơn vị tính", [r"^admin/minihouse/warehouse-units"]),
    ("Minihouse Admin · Kho - Vật tư", [r"^admin/minihouse/warehouse-items"]),
    ("Minihouse Admin · Kho - Nhập kho", [r"^admin/minihouse/warehouse-stock-ins"]),
    ("Minihouse Admin · Kho - Xuất kho", [r"^admin/minihouse/warehouse-stock-outs"]),
    ("Minihouse Admin · Kho - Kiểm kho", [r"^admin/minihouse/warehouse-stock-checks"]),
    ("Minihouse Admin · Kho - Trả kho", [r"^admin/minihouse/warehouse-stock-returns"]),
    ("Minihouse Admin · Chat", [r"^admin/minihouse/chat"]),
    ("Minihouse Admin · Thông báo đẩy", [r"^admin/minihouse/push-notification"]),
    ("Minihouse Admin · Nhắc nhở", [r"^admin/minihouse/reminders"]),
    ("Minihouse Admin · Thông báo chung", [r"^admin/minihouse/announcements"]),
    ("Minihouse Admin · Báo cáo", [r"^admin/minihouse/reports"]),
    # ── Thiết bị & hệ thống ──
    ("Thiết bị · Thẻ từ", [r"^ttlock-card-app/cards"]),
    ("Thiết bị · Vân tay", [r"^ttlock-card-app/fingerprints"]),
    ("Thiết bị · Mật mã", [r"^ttlock-card-app/passcodes"]),
    ("Thiết bị · Khóa & bản ghi", [r"^ttlock-card-app/(locks|lock-data|records|unlock)"]),
    ("Hệ thống · Callback khóa cửa", [r"^lock/callback"]),
    ("Hệ thống · Media camera", [r"^camera-media"]),
    ("Hệ thống · Thư viện media", [r"^media-manager"]),
    ("Hệ thống · Khác", []),  # route chưa có module riêng
]
AREAS = [
    ("Homestay Client", "App/web khách đặt phòng Homestay (token Sanctum của khách; nhiều API không cần đăng nhập)."),
    ("Homestay Admin", "App/CMS quản trị Homestay (token Sanctum của admin hoặc đối tác Homestay)."),
    ("Minihouse Client", "Phía người thuê Minihouse: cổng cư dân (token riêng của khách thuê), tìm phòng, mua gói, xác minh hợp đồng, webhook thanh toán."),
    ("Minihouse Admin", "Quản trị Minihouse: tòa nhà, hợp đồng, hóa đơn, khóa cửa… Chỉ đối tác loại minihouse."),
    ("Super Admin", "Quản trị nền tảng: đối tác, hợp đồng, hồ sơ pháp lý, đối soát, ký quỹ. Chỉ Super Admin / nhân viên 365home."),
    ("Đối tác (công khai)", "Không cần đăng nhập: đăng ký hợp tác và ký hợp đồng đối tác bằng link."),
    ("Thiết bị", "Ứng dụng đọc thẻ TTLock (token cố định X-Card-App-Token)."),
    ("Hệ thống", "Callback thiết bị và tiện ích nội bộ."),
]
_area_idx = {a: i for i, (a, _) in enumerate(AREAS)}
MODULES.sort(key=lambda m: _area_idx[m[0].split(" · ")[0]])  # sắp ổn định theo khu vực
TAG_ORDER = [t for t, _ in MODULES]
_COMPILED = [(re.compile(p), t) for t, pats in MODULES for p in pats]

AUDIENCE_DESC = AREAS


def module_of(uri: str):
    """Module của một đường dẫn: biểu thức khớp dài nhất thắng; None nếu chưa có module nào khớp."""
    u = uri[4:] if uri.startswith("api/") else uri.lstrip("/")
    best, best_len = None, 0
    for rx, tag in _COMPILED:
        m = rx.search(u)
        if m and m.end() > best_len:
            best, best_len = tag, m.end()
    return best


def slugify_vi(text: str) -> str:
    import unicodedata
    t = unicodedata.normalize("NFD", text.replace("đ", "d").replace("Đ", "D"))
    t = "".join(c for c in t if unicodedata.category(c) != "Mn").lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


# ───────────────────────────── PHP đọc nhanh ─────────────────────────────
class Raw(str):
    """Biểu thức PHP không đánh giá được (biến, lời gọi hàm...)."""


class Arr:
    def __init__(self, items):
        self.items = items  # list[(key|None, value)]

    def is_list(self):
        return all(k is None for k, _ in self.items)


def skip_str(t, i):
    q = t[i]
    i += 1
    while i < len(t):
        if t[i] == "\\":
            i += 2
            continue
        if t[i] == q:
            return i + 1
        i += 1
    return i


def skip_ws(t, i):
    n = len(t)
    while i < n:
        if t[i].isspace():
            i += 1
        elif t.startswith("//", i) or (t[i] == "#" and not t.startswith("#[", i)):
            j = t.find("\n", i)
            i = n if j < 0 else j + 1
        elif t.startswith("/*", i):
            j = t.find("*/", i + 2)
            i = n if j < 0 else j + 2
        else:
            break
    return i


def balanced(t, i, o, c):
    """t[i] == o -> chỉ số ngay sau ký tự đóng tương ứng."""
    depth = 0
    n = len(t)
    while i < n:
        ch = t[i]
        if ch in "'\"":
            i = skip_str(t, i)
            continue
        if t.startswith("//", i) or t.startswith("/*", i) or (ch == "#" and not t.startswith("#[", i)):
            i = skip_ws(t, i)
            continue
        if ch == o:
            depth += 1
        elif ch == c:
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    return n


def split_args(s):
    out, depth, cur, i = [], 0, [], 0
    while i < len(s):
        ch = s[i]
        if ch in "'\"":
            j = skip_str(s, i)
            cur.append(s[i:j])
            i = j
            continue
        if ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
        if ch == "," and depth == 0:
            out.append("".join(cur).strip())
            cur = []
        else:
            cur.append(ch)
        i += 1
    last = "".join(cur).strip()
    if last:
        out.append(last)
    return out


def parse_value(t, i):
    i = skip_ws(t, i)
    start = i
    if i >= len(t):
        return Raw(""), i
    ch = t[i]
    val = None
    if ch in "'\"":
        j = skip_str(t, i)
        body = t[i + 1 : j - 1]
        if ch == "'":
            body = body.replace("\\'", "'").replace("\\\\", "\\")
        else:
            body = body.replace('\\"', '"').replace("\\n", "\n")
        val, i = body, j
        if ch == '"' and re.search(r"(?<!\\)\$", body):
            # "{$required}|string|max:50": $required nghĩa là bắt buộc khi tạo; các biến khác (vd {$ignoreId}) bỏ đi
            body = re.sub(r"\{\$required\}|\$required", "required", body)
            body = re.sub(r"\{\$\w+\}|\$\w+", "", body)
            val = body
    elif ch == "[" or t.startswith("array(", i):
        if ch == "[":
            o, c, i2 = "[", "]", i
        else:
            o, c, i2 = "(", ")", i + 5
        end = balanced(t, i2, o, c)
        val, i = parse_array(t, i2 + 1, end - 1), end
    else:
        m = re.match(r"-?\d+(?:\.\d+)?(?![\w$])", t[i:])
        if m:
            s = m.group(0)
            val, i = (float(s) if "." in s else int(s)), i + len(s)
        else:
            m = re.match(r"(true|false|null)(?![\w$(:])", t[i:], re.I)
            if m:
                val, i = {"true": True, "false": False, "null": None}[m.group(1).lower()], i + len(m.group(1))
    if val is not None or (ch not in "'\"[" and t[i:i + 1] in ",]);" and i > start):
        j = skip_ws(t, i)
        if j >= len(t) or t[j] in ",]);" or t.startswith("=>", j):
            return val, i
    # biểu thức phức tạp: gom đến dấu , ] ) ở cấp ngoài cùng
    i = start
    depth = 0
    while i < len(t):
        c = t[i]
        if c in "'\"":
            i = skip_str(t, i)
            continue
        if c in "([{":
            depth += 1
        elif c in ")]}":
            if depth == 0:
                break
            depth -= 1
        elif depth == 0 and (c == "," or t.startswith("=>", i)):
            break
        i += 1
    return Raw(t[start:i].strip()), i


def parse_array(t, i, end):
    items = []
    while True:
        i = skip_ws(t, i)
        if i >= end:
            break
        if t[i] == ",":
            i += 1
            continue
        if t.startswith("...", i):
            v, i = parse_value(t, i + 3)
            continue
        v, i = parse_value(t, i)
        j = skip_ws(t, i)
        if t.startswith("=>", j):
            v2, i = parse_value(t, j + 2)
            items.append((v, v2))
        else:
            items.append((None, v))
    return Arr(items)


# ───────────────────────────── đọc controller ─────────────────────────────
class Src:
    def __init__(self, project: Path):
        self.project = project
        self.cache = {}

    def path_of(self, fqcn: str):
        parts = fqcn.split("\\")
        rel = None
        if parts[0] == "App":
            rel = Path("app").joinpath(*parts[1:])
        elif parts[0] == "Modules":
            a = self.project / "Modules" / parts[1] / "app" / Path(*parts[2:])
            b = self.project / "Modules" / parts[1] / Path(*parts[2:])
            for c in (a, b):
                if c.with_suffix(".php").exists():
                    return c.with_suffix(".php")
            return None
        else:
            return None
        p = (self.project / rel).with_suffix(".php")
        return p if p.exists() else None

    def text(self, fqcn):
        if fqcn not in self.cache:
            p = self.path_of(fqcn)
            self.cache[fqcn] = p.read_text(encoding="utf8", errors="replace") if p else None
        return self.cache[fqcn]


def find_method(src: str, name: str):
    m = re.search(r"\bfunction\s+" + re.escape(name) + r"\s*\(", src)
    if not m:
        return None
    pre = src[: m.start()]
    pre = re.sub(r"(?:\s*(?:public|protected|private|static|final|abstract))*\s*$", "", pre)
    doc = ""
    if pre.endswith("*/"):
        k = pre.rfind("/**")
        if k >= 0:
            doc = pre[k:]
    pstart = m.end() - 1
    pend = balanced(src, pstart, "(", ")")
    j = src.find("{", pend)
    if j < 0:
        return None
    # chặn trường hợp abstract/interface
    if ";" in src[pend:j]:
        return None
    bend = balanced(src, j, "{", "}")
    return {"doc": doc, "sig": src[pstart:pend], "body": src[j:bend]}


def clean_doc(doc: str) -> str:
    if not doc:
        return ""
    lines = []
    for ln in doc.strip().splitlines():
        ln = re.sub(r"^\s*/\*\*+|\*+/\s*$", "", ln)
        ln = re.sub(r"^\s*\*\s?", "", ln)
        lines.append(ln.rstrip())
    while lines and not lines[0].strip():
        lines.pop(0)
    while lines and not lines[-1].strip():
        lines.pop()
    lines = [l for l in lines if not re.match(r"^\s*@(?:param|return|throws|var)\b", l)]
    return "\n".join(lines).strip()


FIELD_LINE = re.compile(r"^\s*[-•*+]\s*[`'\"]?([A-Za-z_][\w.\[\]*]*)[`'\"]?\s*(?:\(([^)]*)\))?\s*[:：–—-]\s*(.+)$")


def doc_fields(text: str):
    """Các dòng "- ten : mô tả" trong docblock (gộp cả dòng nối tiếp), kèm section (query/body/other)."""
    out = {}
    section = None
    cur = None
    cur_indent = 0
    for ln in text.splitlines():
        low = ln.lower()
        if re.search(r"^\s*(query( params?| string)?|tham số query|query:)", low):
            section = "query"
        elif re.search(r"^\s*(body|request body|body params?|payload|json body|form)\b", low):
            section = "body"
        elif re.search(r"^\s*(response|trả về|returns?|kết quả)\b", low):
            section = "resp"
        m = FIELD_LINE.match(ln)
        if m and section != "resp":
            name, _, desc = m.groups()
            if name not in out:
                out[name] = [desc.strip(), section]
                cur, cur_indent = name, len(ln) - len(ln.lstrip())
            else:
                cur = None
            continue
        if cur and ln.strip() and (len(ln) - len(ln.lstrip())) > cur_indent and not re.match(r"^\s*[-•*+]\s", ln):
            out[cur][0] += " " + ln.strip()
        else:
            cur = None
    return {k: (re.sub(r"\s+", " ", v[0]).strip(), v[1]) for k, v in out.items()}


HEADING = re.compile(r"^\s*(query(\s+(params?|string))?|body(\s+params?)?|request body|response|params?|tham số[^:]*|lưu ý|ghi chú|note|ví dụ|returns?|trả về)\s*:?\s*$", re.I)


def summary_from(doc_text: str):
    lines = doc_text.splitlines()
    # bỏ dòng "GET /api/..." đầu tiên
    while lines and (not lines[0].strip() or re.match(r"^\s*(GET|POST|PUT|PATCH|DELETE|ANY)\b[^\n]*/", lines[0])):
        lines.pop(0)
    desc = "\n".join(lines).strip()
    if not desc:
        return "", ""
    first = next((l.strip() for l in desc.splitlines() if l.strip() and not HEADING.match(l) and not re.match(r"^[-•*+]\s", l.strip())), "")
    if not first:
        return "", desc
    first = re.sub(r"\s+", " ", first)
    head = re.split(r"\s+[—–]\s+|(?<=[.!?])\s|[:：]\s", first, maxsplit=1)[0].strip().rstrip(".:")
    if len(head) > 4 and head.isupper():
        head = head.capitalize()
    if len(head) > 110:
        head = head[:107].rstrip() + "…"
    return head, desc


# ───────────────────────────── quy tắc validate -> schema ─────────────────────────────
def rule_tokens(v):
    toks = []
    if isinstance(v, str) and not isinstance(v, Raw):
        toks += [x.strip() for x in v.split("|") if x.strip()]
    elif isinstance(v, Arr):
        for _, e in v.items:
            if isinstance(e, Raw):
                m = re.search(r"Rule::in\(\s*(\[.*\])\s*\)", e, re.S)
                if m:
                    try:
                        arr, _ = parse_value(m.group(1), 0)
                        vals = [x for _, x in arr.items if isinstance(x, (str, int)) and not isinstance(x, Raw)]
                        toks.append("in:" + ",".join(str(x) for x in vals))
                    except Exception:
                        pass
                m = re.search(r"Rule::(?:exists|unique)\(\s*['\"]([\w.]+)['\"]", e)
                if m:
                    toks.append(("exists:" if "exists" in e else "unique:") + m.group(1))
                if re.search(r"Rule::in\(\s*(?:self::|static::)?[A-Z_]+", e):
                    toks.append("in-const")
            elif isinstance(e, str):
                toks += [x.strip() for x in e.split("|") if x.strip()]
            elif isinstance(e, Arr):
                toks += rule_tokens(e)
    elif isinstance(v, Raw):
        toks.append("raw")
    return toks


def schema_from_tokens(toks, name=""):
    if toks and all(t == "raw" for t in toks):
        return {}, False, []
    s = {"type": "string"}
    desc = []
    required = False
    nullable = False
    kinds = [t.split(":")[0] for t in toks]
    has = lambda k: k in kinds  # noqa: E731
    arg = lambda k: next((t.split(":", 1)[1] for t in toks if t.split(":")[0] == k and ":" in t), None)  # noqa: E731
    if has("boolean") or has("accepted") or has("declined"):
        s["type"] = "boolean"
    elif has("integer") or has("digits"):
        s["type"] = "integer"
    elif has("numeric") or has("decimal") or has("decimal"):
        s["type"] = "number"
    elif has("array"):
        s["type"] = "array"
        s["items"] = {}
    elif has("file") or has("image") or has("mimes") or has("mimetypes"):
        s["type"] = "string"
        s["format"] = "binary"
        if arg("mimes"):
            desc.append("Định dạng: " + arg("mimes"))
    if has("email"):
        s["format"] = "email"
    elif has("date") or has("date_format") or has("after") or has("before") or has("after_or_equal") or has("before_or_equal"):
        if has("date_format"):
            fmt = arg("date_format") or ""
            s["format"] = "date" if fmt in ("Y-m-d", "Y-m-d\\TH:i") or fmt == "Y-m-d" else "date-time" if "H:i" in fmt and "Y" in fmt else "string"
            if fmt:
                desc.append(f"Định dạng ngày/giờ PHP `{fmt}`")
            if s["format"] == "string":
                s.pop("format")
        else:
            s["format"] = "date"
    elif has("url"):
        s["format"] = "uri"
    elif has("uuid"):
        s["format"] = "uuid"
    enum = arg("in")
    if enum is not None and enum != "":
        vals = enum.split(",")
        if s["type"] == "integer":
            try:
                vals = [int(v) for v in vals]
            except ValueError:
                pass
        s["enum"] = vals
    mn, mx = arg("min"), arg("max")
    try:
        if s["type"] == "string" and s.get("format") != "binary":
            if mn is not None:
                s["minLength"] = int(mn)
            if mx is not None:
                s["maxLength"] = int(mx)
        elif s["type"] in ("integer", "number"):
            if mn is not None:
                s["minimum"] = float(mn) if s["type"] == "number" else int(mn)
            if mx is not None:
                s["maximum"] = float(mx) if s["type"] == "number" else int(mx)
        elif s["type"] == "array":
            if mn is not None:
                s["minItems"] = int(mn)
            if mx is not None:
                s["maxItems"] = int(mx)
    except ValueError:
        pass
    if has("required") and not has("sometimes"):
        required = True
    if any(k.startswith("required_") for k in kinds) or has("exclude_if"):
        desc.append("Bắt buộc có điều kiện (phụ thuộc trường khác).")
    if has("nullable"):
        nullable = True
        s["nullable"] = True
    ex = next((t.split(":", 1)[1] for t in toks if t.startswith("exists:")), None)
    if ex:
        desc.append("Phải tồn tại trong `" + ex.split(",")[0] + "`.")
    if any(t.startswith("unique:") for t in toks):
        desc.append("Không được trùng với giá trị đã có.")
    if has("confirmed"):
        desc.append("Cần gửi kèm trường `" + name + "_confirmation` trùng khớp.")
    return s, required, desc


class Node:
    def __init__(self):
        self.toks = None
        self.children = OrderedDict()
        self.item = None


def build_tree(rules: "OrderedDict[str, list]"):
    root = Node()
    for key, toks in rules.items():
        node = root
        for seg in key.split("."):
            if seg == "*":
                node.item = node.item or Node()
                node = node.item
            else:
                node = node.children.setdefault(seg, Node())
        node.toks = (node.toks or []) + toks
    return root


def node_schema(node: Node, name="", descs=None):
    descs = descs or {}
    toks = node.toks or []
    s, req, desc = schema_from_tokens(toks, name) if toks else ({}, False, [])
    if node.item is not None:
        s["type"] = "array"
        s["items"] = node_schema(node.item, name)[0]
        s.pop("format", None)
    if node.children:
        if node.item is None and s.get("type") != "array":
            s["type"] = "object"
        target = s["items"] if node.item is not None and not node.item.children and s.get("items") == {} else None
        props, reqs = OrderedDict(), []
        for k, ch in node.children.items():
            cs, creq, cdesc = node_schema(ch, k, descs)
            d = " ".join(([descs[k][0]] if k in descs else []) + cdesc)
            if d:
                cs["description"] = d
            props[k] = cs
            if creq:
                reqs.append(k)
        holder = s["items"] if (s.get("type") == "array" and node.item is not None and node.item.children) else s
        if holder is s:
            s["properties"] = props
            if reqs:
                s["required"] = reqs
        _ = target
    if not s:
        s = {"type": "object"} if node.children else {"type": "string"}
    return s, req, desc


def collect_validation(body: str, src: str):
    """Hợp nhất các lệnh ->validate([...]) trong method."""
    rules = OrderedDict()
    for m in re.finditer(r"->validate(?:WithBag)?\s*\(", body):
        start = m.end() - 1
        end = balanced(body, start, "(", ")")
        args = split_args(body[start + 1 : end - 1])
        if not args:
            continue
        a0 = args[0].strip()
        arr = None
        if a0.startswith("[") or a0.startswith("array("):
            arr, _ = parse_value(a0, 0)
        else:
            mv = re.match(r"\$(\w+)$", a0)
            if mv:
                mm = re.search(r"\$" + mv.group(1) + r"\s*=\s*\[", body[: m.start()])
                if mm:
                    # lấy lần gán cuối trước lệnh validate
                    for mm in re.finditer(r"\$" + mv.group(1) + r"\s*=\s*(\[)", body[: m.start()]):
                        pass
                    arr, _ = parse_value(body, mm.start(1))
            else:
                mc = re.match(r"(?:self|static)::(\w+)$", a0)
                if mc:
                    mm = re.search(r"const\s+" + mc.group(1) + r"\s*=\s*(\[)", src)
                    if mm:
                        arr, _ = parse_value(src, mm.start(1))
                else:
                    # $request->validate($this->rules(...)) / self::rules(...): đọc `return [...]` của method đó
                    mf = re.match(r"(?:\$this->|self::|static::)(\w+)\s*\(", a0)
                    if mf:
                        sub = find_method(src, mf.group(1))
                        if sub:
                            mm = re.search(r"return\s*(\[|array\()", sub["body"])
                            if mm:
                                arr, _ = parse_value(sub["body"], mm.start(1))
        if not isinstance(arr, Arr):
            continue
        for k, v in arr.items:
            if isinstance(k, str) and not isinstance(k, Raw):
                toks = rule_tokens(v)
                rules[k] = (rules.get(k, []) if False else []) + toks
    return rules


# ───────────────────────────── response / lỗi ─────────────────────────────
def to_example(v, depth=0):
    if isinstance(v, Arr):
        if depth > 4:
            return None, {}
        if v.is_list():
            vals = [to_example(e, depth + 1) for _, e in v.items][:3]
            ex = [e for e, _ in vals if e is not None]
            sch = vals[0][1] if vals else {}
            return ex, {"type": "array", "items": sch or {}}
        ex, props = OrderedDict(), OrderedDict()
        for k, e in v.items:
            if not isinstance(k, str) or isinstance(k, Raw):
                continue
            ev, es = to_example(e, depth + 1)
            props[k] = es
            if ev is not None:
                ex[k] = ev
        return dict(ex), {"type": "object", "properties": dict(props)}
    if isinstance(v, bool):
        return v, {"type": "boolean"}
    if isinstance(v, int):
        return v, {"type": "integer"}
    if isinstance(v, float):
        return v, {"type": "number"}
    if isinstance(v, Raw):
        r = str(v)
        if re.search(r"->count\(|\(int\)|intval\(|->id\b|_id\b", r):
            return None, {"type": "integer"}
        if re.search(r"\(bool\)|->is[A-Z]\w*\(|^!|\bisset\(|\bempty\(", r):
            return None, {"type": "boolean"}
        if re.search(r"\(float\)|round\(|->sum\(|->avg\(", r):
            return None, {"type": "number"}
        if re.search(r"->map\(|->values\(\)|->toArray\(\)|collect\(|->all\(\)", r):
            return None, {"type": "array", "items": {}}
        if re.search(r"\(string\)|->format\(|->toIso8601String|->name\b|->title\b", r):
            return None, {"type": "string"}
        return None, {}
    if isinstance(v, str):
        return v, {"type": "string"}
    return None, {"nullable": True} if v is None else {}


def collect_responses(body: str):
    """{status: (example, schema)} từ response()->json(...) và abort(status,'msg')."""
    out = OrderedDict()
    for m in re.finditer(r"response\(\)\s*->\s*json\s*\(", body):
        start = m.end() - 1
        end = balanced(body, start, "(", ")")
        args = split_args(body[start + 1 : end - 1])
        if not args or not (args[0].startswith("[") or args[0].startswith("array(")):
            continue
        status = 200
        if len(args) > 1 and re.fullmatch(r"\d{3}", args[1].strip()):
            status = int(args[1])
        try:
            arr, _ = parse_value(args[0], 0)
            ex, sch = to_example(arr)
        except Exception:
            continue
        if status not in out and isinstance(arr, Arr) and arr.items:
            out[status] = (ex, sch)
    for m in re.finditer(r"abort(?:_if|_unless)?\s*\(([^;]*?)\)\s*;", body, re.S):
        args = split_args(m.group(1))
        for i, a in enumerate(args):
            if re.fullmatch(r"\d{3}", a.strip()):
                st = int(a)
                msg = args[i + 1].strip().strip("'\"") if i + 1 < len(args) and args[i + 1].strip()[:1] in "'\"" else None
                if st not in out:
                    out[st] = ({"message": msg} if msg else None, {"type": "object", "properties": {"message": {"type": "string"}}})
                break
    return out


def input_names(body: str):
    names = []
    for m in re.finditer(r"\$(?:request|req)\s*->\s*(?:query|input|get|string|integer|boolean|date|float|filled|has|file|hasFile)\s*\(\s*['\"]([A-Za-z_][\w.\-]*)['\"]", body):
        if m.group(1) not in names:
            names.append(m.group(1))
    return names


# ───────────────────────────── dựng operation ─────────────────────────────
STATUS_TEXT = {
    200: "Thành công.", 201: "Đã tạo.", 204: "Thành công (không có nội dung).", 400: "Yêu cầu không hợp lệ.",
    401: "Chưa đăng nhập hoặc token hết hạn.", 402: "Gói dịch vụ đã hết hạn.", 403: "Không có quyền thực hiện.",
    404: "Không tìm thấy.", 409: "Xung đột dữ liệu.", 410: "Không còn khả dụng.", 422: "Dữ liệu không hợp lệ.",
    423: "Đang bị khoá.", 429: "Gửi quá nhiều yêu cầu, thử lại sau.", 500: "Lỗi máy chủ.", 502: "Dịch vụ bên thứ ba lỗi.",
}
ACTION_VI = {"index": "Danh sách", "list": "Danh sách", "show": "Chi tiết", "store": "Tạo mới", "create": "Tạo mới", "update": "Cập nhật", "destroy": "Xóa", "delete": "Xóa"}


SEG_VI = {
    "partners": "đối tác", "contracts": "hợp đồng", "contract": "hợp đồng", "invoices": "hóa đơn", "invoice": "hóa đơn", "settlements": "đợt đối soát",
    "ttlock": "khóa TTLock", "customers": "khách hàng", "chat": "chat", "warehouse": "kho", "terms": "điều khoản", "escrow": "ký quỹ",
    "price-boards": "bảng giá", "price-templates": "mẫu giá", "events": "sự kiện", "buildings": "tòa nhà", "payments": "thanh toán", "camera-settings": "cấu hình camera",
    "subscription": "gói dịch vụ", "versions": "phiên bản hợp đồng", "provinces": "tỉnh/thành", "room-types": "loại phòng", "categories": "danh mục/chi nhánh",
    "locks": "khóa cửa", "payment-channel": "kênh thanh toán", "approvals": "yêu cầu duyệt", "manual-lock-passwords": "mật mã khóa thủ công",
    "push-notification": "thông báo đẩy", "residence-declarations": "khai báo lưu trú", "tenants": "cư dân (khách thuê)", "cards": "thẻ từ", "fingerprints": "vân tay",
    "passcodes": "mật mã", "reports": "báo cáo", "documents": "tài liệu", "document": "hồ sơ hợp đồng điện tử", "otp": "OTP", "amenities": "tiện ích",
    "unlock": "mở khóa", "coupons": "mã giảm giá", "phone-blocks": "chặn số điện thoại", "settings": "cài đặt", "employees": "nhân viên",
    "salary-templates": "mẫu lương", "salary-types": "loại lương", "financial": "thông tin tài chính", "deductions": "khoản khấu trừ", "refund-claims": "yêu cầu hoàn tiền",
    "transactions": "giao dịch", "metering-readings": "chỉ số điện nước", "ttlock-settings": "cấu hình TTLock", "warehouse-stock-checks": "phiếu kiểm kho",
    "warehouse-stock-ins": "phiếu nhập kho", "warehouse-stock-outs": "phiếu xuất kho", "warehouse-stock-returns": "phiếu trả kho",
    "stock-checks": "phiếu kiểm kho", "stock-ins": "phiếu nhập kho", "stock-outs": "phiếu xuất kho", "stock-returns": "phiếu trả kho",
    "reminders": "nhắc nhở", "search": "tìm kiếm", "hold": "giữ chỗ", "time-slot-hold": "giữ khung giờ", "ratings": "đánh giá", "reviews": "đánh giá", "scan": "quét giấy tờ",
    "lock-code": "mã khóa cửa", "notifications": "thông báo", "messages": "tin nhắn", "membership-tiers": "hạng thành viên", "date-pricing": "giá theo ngày",
    "promotions": "khuyến mãi", "companions": "người đi cùng", "referral": "giới thiệu", "referrals": "giới thiệu", "prizes": "giải thưởng", "allowance-types": "loại phụ cấp",
    "deduction-types": "loại khấu trừ", "departments": "phòng ban", "positions": "chức vụ", "recording": "bản ghi camera", "recordings": "bản ghi camera", "facilities": "cơ sở",
    "user-assignments": "phân công nhân viên", "branch-assignments": "phân công chi nhánh", "building-assignments": "phân công tòa nhà", "acceptances": "lượt chấp nhận điều khoản",
    "surcharges": "phụ thu", "warehouse-categories": "danh mục kho", "warehouse-units": "đơn vị tính", "units": "đơn vị tính",
    "webhook": "webhook", "emergency-lock": "khóa khẩn cấp", "presets": "mẫu cấu hình", "announcements": "thông báo chung", "config": "cấu hình", "address": "địa chỉ",
    "ward": "phường/xã", "wards": "phường/xã", "wishlist": "yêu thích", "scratch-cards": "thẻ cào", "scratch-card": "thẻ cào", "services": "dịch vụ", "cccd-declarations": "khai báo CCCD",
    "cccd": "CCCD", "stats": "thống kê", "winners": "người trúng thưởng", "camera-options": "tùy chọn camera", "vehicle-rates": "bảng giá gửi xe", "vehicles": "phương tiện",
    "collections": "bộ sưu tập", "games": "mini game", "mini-games": "mini game", "branches": "chi nhánh", "rooms": "phòng", "orders": "đơn đặt phòng", "legal-documents": "hồ sơ pháp lý",
    "partner-onboarding": "đăng ký hợp tác", "cameras": "camera", "tags": "thẻ", "products": "phòng (sản phẩm)", "time-slots": "khung giờ", "items": "vật tư",
    "zones": "khu vực", "plans": "gói", "legacy-orders": "đơn cũ", "disputes": "tranh chấp", "dispute": "tranh chấp", "chargebacks": "hoàn tiền ngược", "deposits": "tiền cọc",
    "entries": "bút toán", "movements": "lịch sử xuất nhập", "qr": "mã QR", "qrcode": "mã QR", "overview": "tổng quan", "rankings": "xếp hạng", "occupancy": "tỷ lệ lấp đầy",
    "debts": "công nợ", "threads": "hội thoại", "extra": "thanh toán phát sinh", "app-errors": "lỗi ứng dụng", "modules": "module", "status-logs": "nhật ký trạng thái",
    "signing-settings": "cấu hình ký", "escrow-settings": "cấu hình ký quỹ", "subscription-payments": "thanh toán gói", "coupon-campaigns": "chiến dịch coupon", "audit": "nhật ký thao tác",
    "records": "bản ghi", "lock-data": "dữ liệu khóa", "media-url": "URL media", "latest-image-url": "URL ảnh mới nhất", "live-options": "tùy chọn xem trực tiếp", "playback-url": "URL xem lại",
    "health-check": "kiểm tra sức khỏe camera", "profile": "hồ sơ", "password": "mật khẩu", "dashboard": "tổng quan", "feedback": "phản hồi", "push-token": "token thông báo đẩy",
    "device-token": "token thiết bị", "me": "tài khoản", "account": "tài khoản", "checkin": "check-in", "membership": "thành viên", "slots": "khung giờ", "home": "trang chủ",
    "popups": "popup", "banks": "ngân hàng", "pages": "trang nội dung", "ask-user": "câu hỏi gửi khách", "folders": "thư mục", "minihouse-plans": "gói Minihouse",
    "minihouse-purchase": "mua gói Minihouse", "legal-document-types": "loại hồ sơ pháp lý", "partner-contracts": "hợp đồng đối tác",
    "sample-data": "dữ liệu mẫu", "context": "ngữ cảnh thử", "token": "token",
    "dates": "lịch giá theo ngày", "pricing": "giá phòng", "price-preview": "xem trước giá", "block": "chặn phòng", "copy": "sao chép phòng", "promotion": "khuyến mãi",
    "pdf": "PDF", "html": "HTML", "warehouse-items": "vật tư kho", "contract-info": "thông tin hợp đồng",
    "minihouse-purchase": "yêu cầu mua gói Minihouse", "lock-data": "dữ liệu khóa", "locks": "khóa cửa",
}
VERB_VI = {
    "send": "Gửi", "approve": "Duyệt", "reject": "Từ chối", "cancel": "Hủy", "confirm": "Xác nhận", "export": "Xuất", "download": "Tải xuống", "submit": "Gửi",
    "read": "Đánh dấu đã đọc", "read-all": "Đánh dấu đã đọc tất cả", "resolve": "Xử lý", "toggle": "Bật/tắt", "preview": "Xem trước", "test": "Kiểm tra", "start": "Bắt đầu",
    "stop": "Dừng", "regenerate": "Tạo lại", "suspend": "Tạm ngưng", "reactivate": "Kích hoạt lại", "renew": "Gia hạn", "terminate": "Chấm dứt", "extend": "Gia hạn", "sign": "Ký",
    "verify": "Xác minh", "request": "Yêu cầu", "select": "Chọn", "login": "Đăng nhập", "logout": "Đăng xuất", "apply": "Áp dụng", "redeem": "Đổi thưởng", "duplicate": "Nhân bản",
    "refund": "Hoàn tiền", "reset": "Đặt lại", "seed": "Tạo dữ liệu mẫu", "complete": "Hoàn tất", "withdraw": "Rút lại", "recover": "Khôi phục", "accept": "Chấp nhận",
    "resend": "Gửi lại", "generate": "Tạo", "lookup": "Tra cứu", "sync-source": "Đồng bộ nguồn", "bulk": "Cập nhật hàng loạt", "delete-batch": "Xóa hàng loạt", "mark-paid": "Đánh dấu đã thanh toán",
    "invalidate": "Vô hiệu hóa", "assign-coupon": "Gán mã giảm giá", "assign-tier": "Gán hạng thành viên", "recall": "Thu hồi", "deactivate": "Vô hiệu hóa", "summary": "Tổng hợp",
    "platform-sign": "Ký bên nền tảng", "platform-resign": "Ký lại bên nền tảng", "platform-upload": "Tải lên bản của nền tảng", "partner-upload": "Tải lên bản của đối tác",
    "partner-manual-upload": "Tải lên bản đối tác ký tay", "addendum": "Thêm phụ lục", "pay": "Thanh toán", "retry-payment": "Thanh toán lại", "payment-status": "Kiểm tra trạng thái thanh toán",
    "checkout": "Trả phòng", "checkout-request": "Yêu cầu trả phòng", "renewal-request": "Yêu cầu gia hạn", "mark-declared": "Đánh dấu đã khai báo", "transfer-room": "Chuyển phòng",
    "approve-dossier": "Duyệt hồ sơ", "reject-dossier": "Từ chối hồ sơ", "scan-dossier": "Quét hồ sơ", "from-dossier": "Tạo từ hồ sơ", "free-trial": "Dùng thử miễn phí",
    "auto-renew": "Bật/tắt tự gia hạn", "mark-read": "Đánh dấu đã đọc", "unread-count": "Số thông báo chưa đọc", "unread": "Số tin chưa đọc", "paid-out": "Đã chi trả", "payment-link": "Tạo link thanh toán",
    "deposit-link": "Tạo link đặt cọc", "deposit-paid": "Xác nhận đã đặt cọc", "confirm-webhook": "Xác nhận webhook", "confirm-manual": "Xác nhận thủ công", "confirm-cks": "Xác nhận chữ ký số",
    "resubmit": "Gửi lại", "participation": "Tham gia chiến dịch", "partner-refund": "Hoàn tiền cho đối tác", "refund-on-behalf": "Hoàn tiền thay đối tác", "settle": "Chốt đối soát",
    "unlock": "Mở khóa", "playback-url": "Lấy URL xem lại", "media-url": "Lấy URL media", "latest-image-url": "Lấy URL ảnh mới nhất",
    "live-options": "Lấy tùy chọn xem trực tiếp", "commission-reprice": "Tính lại hoa hồng", "pdf": "Xuất PDF", "signed-pdf": "Tải bản PDF đã ký", "display-pdf": "Xem bản PDF hợp đồng", "send-due": "Gửi nhắc nợ", "detect": "Nhận diện", "suggest": "Gợi ý", "record": "Ghi nhận", "use": "Sử dụng",
}
STATIC_SKIP = {"admin", "minihouse", "portal", "public", "guest", "v1", "v2", "api", "dev"}
SINGULAR = {"occupancy", "rankings", "debts", "context", "lock-code", "health-check", "document", "financial", "contract", "profile", "config", "subscription", "dashboard", "summary", "me", "account", "password", "payment-channel", "signing-settings", "escrow-settings", "settings", "scan", "recording", "overview", "stats", "home"}


def vi_seg(sg: str) -> str:
    return SEG_VI.get(sg, sg.replace("-", " "))


def auto_summary(method: str, path: str) -> str:
    """Tiêu đề tiếng Việt dựng từ đường dẫn khi mã nguồn không có docblock."""
    segs = path.strip("/").split("/")
    static = [x for x in segs if not x.startswith("{")]
    core = [x for x in static if x not in STATIC_SKIP] or static
    ends_param = bool(segs) and segs[-1].startswith("{")
    last = core[-1] if core else ""
    if last in VERB_VI and (len(core) > 1 or method != "GET") and not ends_param:
        noun = core[-2] if len(core) > 1 else ""
        solo = last in ("login", "logout", "bulk", "summary", "read-all", "unread-count", "unread", "mark-read", "read")
        return (VERB_VI[last] + (" " + vi_seg(noun) if noun and not solo else "")).strip()
    noun = vi_seg(last)
    parent = vi_seg(core[-2]) if len(core) > 1 and core[-2] != last else ""
    suffix = f" (thuộc {parent})" if parent and any(x.startswith("{") for x in segs[:-1]) else ""
    if method == "GET":
        if ends_param:
            return f"Chi tiết {noun}{suffix}"
        if last in SINGULAR:
            return f"Xem {noun}{suffix}"
        return f"Danh sách {noun}{suffix}"
    if last == "password":
        return "Đổi mật khẩu"
    if method == "POST":
        return f"Cập nhật {noun}{suffix}" if ends_param else f"Tạo {noun}{suffix}"
    if method in ("PUT", "PATCH"):
        return f"Cập nhật {noun}{suffix}"
    if method == "DELETE":
        return f"Xóa {noun}{suffix}"
    return f"{method} {path}"


def camel_op_id(method, uri):
    u = re.sub(r"\{(\w+)\??\}", r"by_\1", uri[4:] if uri.startswith("api/") else uri)
    parts = [p for p in re.split(r"[^A-Za-z0-9]+", u) if p]
    return method.lower() + "".join(p[:1].upper() + p[1:] for p in parts)


def op_security(mw):
    joined = " ".join(mw)
    if "AuthorizeTtlockCardApp" in joined:
        return [{"ttlockCardToken": []}], "Header `X-Card-App-Token` (token cố định của ứng dụng đọc thẻ)."
    if "TenantApiAuth" in joined:
        return [{"tenantAuth": []}], "Token Sanctum của **khách thuê (cư dân)** Minihouse."
    if "AdminApiAuth" in joined:
        return [{"bearerAuth": []}], "Token Sanctum của **tài khoản admin/đối tác**. Super Admin gửi thêm header `X-Partner-Id` để thao tác hộ một đối tác."
    if "Authenticate:sanctum" in joined:
        return [{"bearerAuth": []}], "Cần đăng nhập (Bearer token Sanctum)."
    return [], ""


def throttle_note(mw):
    for m in mw:
        mm = re.search(r"ThrottleRequests:(\d+),(\d+)$", m)
        if mm:
            return f"Giới hạn {mm.group(1)} request / {mm.group(2)} phút."
        mm = re.search(r"ThrottleRequests:([a-z][\w-]*)$", m)
        if mm:
            return f"Giới hạn tần suất theo cấu hình `{mm.group(1)}`."
    return ""


def build_operation(route, method, src: Src, tag: str):
    uri, action, mw = route["uri"], route["action"], route["middleware"]
    path = "/" + (uri[4:] if uri.startswith("api/") else uri)
    cls, _, meth = action.partition("@")
    meth = meth or "__invoke"
    code = src.text(cls) if cls and cls != "Closure" else None
    info = find_method(code, meth) if code else None
    docblock = clean_doc(info["doc"]) if info else ""
    summary, desc = summary_from(docblock)
    body = info["body"] if info else ""
    base_action = meth

    if not summary:
        summary = auto_summary(method, path)
    notes = []
    sec, sec_note = op_security(mw)
    if sec_note:
        notes.append(sec_note)
    types = [re.search(r"EnsurePartnerType:(\w+)", m) for m in mw]
    types = [t.group(1) for t in types if t]
    if types:
        notes.append(f"Chỉ áp dụng cho đối tác loại `{types[0]}`.")
    tn = throttle_note(mw)
    if tn:
        notes.append(tn)
    if "ValidateSignature" in " ".join(mw):
        notes.append("URL phải có chữ ký hợp lệ (signed URL).")
    if "PUT|PATCH" in route["method"]:
        notes.append("Cũng nhận `PATCH` với cùng nội dung.")
    if "GET" in route["method"] and "POST" in route["method"]:
        notes.append("Nhận cả `GET` và `POST`.")
    full_desc = desc
    if notes:
        full_desc = (full_desc + "\n\n" if full_desc else "") + "\n".join("- " + n for n in notes)
    if len(full_desc) > 6000:
        full_desc = full_desc[:5990].rstrip() + "…"

    fields = doc_fields(docblock)

    # tham số đường dẫn
    parameters = []
    for p in re.findall(r"\{(\w+)\??\}", path):
        parameters.append({"name": p, "in": "path", "required": True, "schema": {"type": "string"},
                           **({"description": fields[p][0]} if p in fields else {})})

    rules = collect_validation(body, code or "") if body else OrderedDict()
    names = input_names(body) if body else []
    tree = build_tree(rules) if rules else None
    is_body = method in ("POST", "PUT", "PATCH")

    request_body = None
    if tree:
        if is_body:
            props, reqs, multipart = OrderedDict(), [], False
            for k, ch in tree.children.items():
                cs, creq, cdesc = node_schema(ch, k, fields)
                d = " ".join(([fields[k][0]] if k in fields else []) + cdesc)
                if d:
                    cs["description"] = d
                props[k] = cs
                if creq:
                    reqs.append(k)
                if cs.get("format") == "binary" or cs.get("items", {}).get("format") == "binary":
                    multipart = True
            for n in names + [f for f, (_, sct) in fields.items() if sct == "body"]:
                if n not in props and re.fullmatch(r"[A-Za-z_]\w*", n):
                    props[n] = {**({"description": fields[n][0]} if n in fields else {})}
            schema = {"type": "object", "properties": dict(props)}
            if reqs:
                schema["required"] = reqs
            request_body = {"required": bool(reqs), "content": {("multipart/form-data" if multipart else "application/json"): {"schema": schema}}}
        else:
            for k, ch in tree.children.items():
                cs, creq, cdesc = node_schema(ch, k, fields)
                d = " ".join(([fields[k][0]] if k in fields else []) + cdesc)
                prm = {"name": k, "in": "query", "required": bool(creq), "schema": cs}
                if cs.get("type") == "object":
                    prm["schema"] = {"type": "string"}
                if d:
                    prm["description"] = d
                parameters.append(prm)
    else:
        extra = [n for n in names if re.fullmatch(r"[A-Za-z_]\w*", n)]
        extra += [f for f, (_, sct) in fields.items() if sct in ("query", "body") and f not in extra and re.fullmatch(r"[A-Za-z_]\w*", f)]
        if is_body and extra:
            props = {n: ({"description": fields[n][0]} if n in fields else {}) for n in extra if n not in re.findall(r"\{(\w+)\??\}", path)}
            if props:
                request_body = {"required": False, "content": {"application/json": {"schema": {"type": "object", "properties": props}}}}
        elif extra:
            for n in extra:
                if n in re.findall(r"\{(\w+)\??\}", path):
                    continue
                parameters.append({"name": n, "in": "query", "required": False, "schema": {"type": "string"},
                                   **({"description": fields[n][0]} if n in fields else {})})
    # tham số query khai báo trong docblock của request có body (hiếm) -> bỏ qua

    # responses
    found = collect_responses(body) if body else OrderedDict()
    responses = OrderedDict()
    success = next((s for s in found if 200 <= s < 300), None)
    if success is not None:
        ex, sch = found[success]
        content = {"schema": sch or {"type": "object"}}
        if ex not in (None, {}, []):
            content["example"] = ex
        responses[str(success)] = {"description": STATUS_TEXT.get(success, "Thành công."), "content": {"application/json": content}}
    else:
        responses["200"] = {"description": "Thành công.", "content": {"application/json": {"schema": {"type": "object"}}}}
    for st, (ex, sch) in found.items():
        if st < 300 or st in (301, 302):
            continue
        content = {"schema": {"$ref": "#/components/schemas/ValidationError"} if st == 422 else {"$ref": "#/components/schemas/Message"}}
        if ex:
            content["example"] = ex
        responses[str(st)] = {"description": STATUS_TEXT.get(st, "Lỗi."), "content": {"application/json": content}}
    implicit = []
    if sec and "401" not in responses:
        implicit.append(401)
    if sec and "AdminApiAuth" in " ".join(mw) and "403" not in responses:
        implicit.append(403)
    if re.search(r"\{\w+\??\}", path) and "404" not in responses:
        implicit.append(404)
    if (rules or request_body) and is_body and "422" not in responses:
        implicit.append(422)
    if tn and "429" not in responses:
        implicit.append(429)
    for st in implicit:
        ref = "ValidationError" if st == 422 else "Message"
        responses[str(st)] = {"description": STATUS_TEXT[st], "content": {"application/json": {"schema": {"$ref": f"#/components/schemas/{ref}"}}}}
    responses = OrderedDict(sorted(responses.items(), key=lambda kv: int(kv[0])))

    op = OrderedDict()
    op["tags"] = [tag]
    op["operationId"] = camel_op_id(method, uri)
    op["summary"] = summary
    if full_desc:
        op["description"] = full_desc
    if parameters:
        op["parameters"] = parameters
    if request_body:
        op["requestBody"] = request_body
    op["security"] = sec
    op["responses"] = dict(responses)
    if route.get("name"):
        op["x-route-name"] = route["name"]
    if info is None and cls != "Closure":
        op["x-source"] = "chưa đọc được mã controller"
    return path, op


# ───────────────────────────── chạy ─────────────────────────────
def load_routes(project: Path):
    cmd = ["php", "artisan", "route:list", "--json", "--path=api"]
    r = subprocess.run(cmd, cwd=project, capture_output=True, text=True, encoding="utf8")
    out = r.stdout
    i = out.find('[{"')
    if i < 0:
        sys.exit("Không đọc được route:list:\n" + r.stderr[-800:])
    return json.loads(out[i:])


METHOD_ORDER = {"GET": 0, "POST": 1, "PUT": 2, "PATCH": 3, "DELETE": 4}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--project", required=True, help="Thư mục dự án Laravel 365home-cms")
    ap.add_argument("--out", default="samples/365home-full.openapi.yaml")
    ap.add_argument("--overrides", nargs="*", default=["samples/365home-user.openapi.yaml", "samples/365home-admin-phong-banggia.openapi.yaml"],
                    help="File OpenAPI viết tay, ghi đè lên bản tự sinh khi trùng method + path")
    ap.add_argument("--server", default="https://365home.vn/api")
    ap.add_argument("--audience-dir", default="samples/365home-theo-doi-tuong", help="Thư mục file theo đối tượng ('' để bỏ qua)")
    ap.add_argument("--module-dir", default="samples/365home-theo-module", help="Thư mục file theo từng module ('' để bỏ qua)")
    args = ap.parse_args()

    project = Path(args.project)
    src = Src(project)
    routes = [r for r in load_routes(project) if r["uri"].startswith("api/") and not r["uri"].startswith("api/documentation")]

    ops = []  # (tag_idx, path, method, op)
    seen = set()
    unmatched = []
    for r in routes:
        tag = module_of(r["uri"])
        if tag is None:
            unmatched.append((r["uri"], tag))
            tag = "Hệ thống · Khác"
        methods = [m for m in r["method"].split("|") if m not in ("HEAD", "OPTIONS")]
        if "PUT" in methods and "PATCH" in methods:
            methods.remove("PATCH")
        for m in methods:
            key = (m, "/" + r["uri"][4:])
            if key in seen:
                continue
            seen.add(key)
            path, op = build_operation(r, m, src, tag)
            ops.append((path, m, op))

    # ghi đè bằng file viết tay
    overridden = 0
    extra = {"schemas": {}, "responses": {}}
    for f in args.overrides:
        p = Path(f)
        if not p.exists():
            continue
        doc = yaml.safe_load(p.read_text(encoding="utf8"))
        sec_default = doc.get("security")
        renames = {}
        for kind in ("schemas", "responses"):
            for name, definition in (doc.get("components", {}).get(kind) or {}).items():
                if kind == "schemas" and name in ("Message", "ValidationError"):
                    continue  # dùng bản chung của file tự sinh
                if name in extra[kind] and extra[kind][name] != definition:
                    new = f"{name}_{p.stem.split('.')[0].replace('365home-', '').replace('-', '_')}"
                    renames[(kind, name)] = new
                    extra[kind][new] = definition
                else:
                    extra[kind][name] = definition

        def rewrite(o):
            txt = json.dumps(o, ensure_ascii=False)
            for (kind, name), new in renames.items():
                txt = txt.replace(f'#/components/{kind}/{name}"', f'#/components/{kind}/{new}"')
            return json.loads(txt)

        for path, item in doc["paths"].items():
            common = item.get("parameters", [])
            for m, o in item.items():
                if m.upper() not in METHOD_ORDER:
                    continue
                o = rewrite(o)
                if common and "parameters" not in o:
                    o["parameters"] = common
                elif common:
                    o["parameters"] = common + o["parameters"]
                if "security" not in o and sec_default is not None:
                    o["security"] = sec_default
                o["tags"] = [module_of("api" + path) or "Hệ thống · Khác"]
                o["x-curated"] = True
                idx = next((i for i, (pp, mm, _) in enumerate(ops) if pp == path and mm == m.upper()), None)
                if idx is not None:
                    o["tags"] = ops[idx][2]["tags"]
                    ops[idx] = (path, m.upper(), o)
                else:
                    ops.append((path, m.upper(), o))
                overridden += 1

    # cùng path -> cùng nhóm; sắp xếp theo nhóm, path, method
    first_tag = {}
    for path, m, o in ops:
        first_tag.setdefault(path, o["tags"][0])
    for path, m, o in ops:
        o["tags"] = [first_tag[path]]
    tag_idx = {t: i for i, t in enumerate(TAG_ORDER)}
    ops.sort(key=lambda x: (tag_idx.get(x[2]["tags"][0], 999), x[0].replace("{", "~"), METHOD_ORDER.get(x[1], 9)))

    # operationId duy nhất
    used = set()
    for path, m, o in ops:
        oid = o.get("operationId") or camel_op_id(m, "api" + path)
        base, n = oid, 2
        while oid in used:
            oid, n = f"{base}{n}", n + 1
        used.add(oid)
        o["operationId"] = oid

    paths = OrderedDict()
    for path, m, o in ops:
        paths.setdefault(path, OrderedDict())[m.lower()] = o

    counts = OrderedDict()
    for _, _, o in ops:
        counts[o["tags"][0]] = counts.get(o["tags"][0], 0) + 1
    tags = [{"name": t, "description": ""} for t in TAG_ORDER if t in counts]

    toc = []
    for aud, d in AUDIENCE_DESC:
        mods = [(t, counts[t]) for t in TAG_ORDER if t in counts and t.split(" · ")[0] == aud]
        if mods:
            toc.append(f"### {aud} ({sum(c for _, c in mods)} endpoint)\n{d}\n" + "\n".join(f"- {t.split(' · ', 1)[1]} — {c}" for t, c in mods))
    description = (
        "Toàn bộ API của dự án **365home-cms** (Laravel), sinh tự động từ `php artisan route:list` và mã nguồn controller.\n\n"
        f"Tổng cộng **{len(ops)} endpoint** trong **{len(tags)} nhóm**. Tên nhóm có dạng `Đối tượng · Module` để dễ lọc và tìm.\n\n"
        "**Xác thực:** gửi `Authorization: Bearer <token>`. Có 3 loại token: khách/admin (Sanctum), khách thuê Minihouse (Sanctum riêng) "
        "và token cố định của ứng dụng đọc thẻ (`X-Card-App-Token`). Mỗi endpoint ghi rõ loại cần dùng.\n\n"
        "**Lỗi:** body lỗi luôn có `message`; lỗi dữ liệu (422) có thêm `errors` theo từng trường.\n\n"
        + "\n\n".join(toc)
    )

    spec = OrderedDict()
    spec["openapi"] = "3.0.3"
    spec["info"] = {"title": "365Home API - Toàn bộ hệ thống", "version": "1.0.0", "description": description}
    spec["servers"] = [{"url": args.server, "description": "Hệ thống 365Home (tiền tố /api)"}]
    spec["tags"] = [{"name": t["name"]} for t in tags]
    spec["components"] = {
        "securitySchemes": {
            "bearerAuth": {"type": "http", "scheme": "bearer", "description": "Laravel Sanctum token (khách hoặc admin/đối tác tùy endpoint)."},
            "tenantAuth": {"type": "http", "scheme": "bearer", "description": "Laravel Sanctum token của khách thuê (cư dân) Minihouse."},
            "ttlockCardToken": {"type": "apiKey", "in": "header", "name": "X-Card-App-Token", "description": "Token cố định của ứng dụng đọc thẻ TTLock."},
        },
        "schemas": {
            "Message": {"type": "object", "properties": {"message": {"type": "string"}}, "example": {"message": "Thông báo lỗi."}},
            "ValidationError": {
                "type": "object", "description": "Lỗi dữ liệu (HTTP 422).",
                "properties": {"message": {"type": "string"}, "errors": {"type": "object", "additionalProperties": {"type": "array", "items": {"type": "string"}}}},
                "example": {"message": "Trường phone là bắt buộc.", "errors": {"phone": ["Trường phone là bắt buộc."]}},
            },
        },
    }
    spec["components"]["schemas"].update(extra["schemas"])
    if extra["responses"]:
        spec["components"]["responses"] = extra["responses"]
    spec["paths"] = paths

    class D(yaml.SafeDumper):
        pass

    D.add_representer(OrderedDict, lambda d, v: d.represent_dict(v.items()))
    D.add_representer(str, lambda d, v: d.represent_scalar("tag:yaml.org,2002:str", v, style="|" if "\n" in v else None))
    D.ignore_aliases = lambda self, data: True

    def dump(path: Path, sp):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(yaml.dump(json.loads(json.dumps(sp), object_pairs_hook=OrderedDict), Dumper=D, allow_unicode=True, sort_keys=False, width=1000), encoding="utf8")

    out = Path(args.out)
    dump(out, spec)

    # ── File chia nhỏ ──
    # 1) theo đối tượng (6 file): import nhanh từng mảng lớn
    # 2) theo module (mỗi module 1 file): import đúng một phần nhỏ, ví dụ chỉ "Admin · Camera"
    def refs_of(obj, acc):
        for k, v in (obj.items() if isinstance(obj, dict) else enumerate(obj) if isinstance(obj, list) else []):
            if k == "$ref" and isinstance(v, str) and v.startswith("#/components/"):
                acc.add(v[len("#/components/"):])
            else:
                refs_of(v, acc)

    def sub_spec(title, description, tag_names, only_tags):
        sub_paths = OrderedDict()
        for pth, item in paths.items():
            keep = OrderedDict((m, o) for m, o in item.items() if o["tags"][0] in only_tags)
            if keep:
                sub_paths[pth] = keep
        # chỉ giữ components được dùng (kể cả gián tiếp)
        used, todo = set(), set()
        refs_of(sub_paths, todo)
        while todo:
            ref = todo.pop()
            if ref in used:
                continue
            used.add(ref)
            kind, _, name = ref.partition("/")
            node = spec["components"].get(kind, {}).get(name)
            if node is not None:
                refs_of(node, todo)
        comps = OrderedDict()
        comps["securitySchemes"] = spec["components"]["securitySchemes"]
        for kind in ("schemas", "responses"):
            picked = OrderedDict((n, v) for n, v in spec["components"].get(kind, {}).items() if f"{kind}/{n}" in used)
            if picked:
                comps[kind] = picked
        sub = OrderedDict(spec)
        sub["info"] = {"title": title, "version": "1.0.0", "description": description}
        sub["tags"] = [{"name": t} for t in tag_names]
        sub["components"] = comps
        sub["paths"] = sub_paths
        return sub, sum(len(v) for v in sub_paths.values())

    import shutil
    audience_files, module_files = [], []
    if args.audience_dir:
        ad = Path(args.audience_dir)
        shutil.rmtree(ad, ignore_errors=True)
        parts = [
            ("1-homestay-client", "Homestay Client (app/web khách)", ["Homestay Client"]),
            ("2-homestay-admin", "Homestay Admin", ["Homestay Admin"]),
            ("3-minihouse-client", "Minihouse Client (cư dân & công khai)", ["Minihouse Client"]),
            ("4-minihouse-admin", "Minihouse Admin", ["Minihouse Admin"]),
            ("5-super-admin", "Super Admin (nền tảng)", ["Super Admin"]),
            ("6-doi-tac-thiet-bi-he-thong", "Đối tác (công khai), Thiết bị & Hệ thống", ["Đối tác (công khai)", "Thiết bị", "Hệ thống"]),
        ]
        for fname, label, auds in parts:
            sub_tags = [t for t in TAG_ORDER if t in counts and t.split(" · ")[0] in auds]
            desc = f"Một phần của bộ API 365home-cms: **{label}** — {sum(counts[t] for t in sub_tags)} endpoint, {len(sub_tags)} module.\n\n" + "\n".join(f"- {t.split(' · ', 1)[1]} — {counts[t]}" for t in sub_tags)
            sub, n_ops = sub_spec(f"365Home API - {label}", desc, sub_tags, set(sub_tags))
            f = ad / f"{fname}.openapi.yaml"
            dump(f, sub)
            audience_files.append((f, n_ops, len(sub_tags)))

    if args.module_dir:
        md = Path(args.module_dir)
        shutil.rmtree(md, ignore_errors=True)
        index = ["# File import theo từng module", "", "Mỗi file là **một module nhỏ** của API 365home-cms, import độc lập (chế độ *gộp* hoặc *thay thế*).",
                 "Muốn import cả nhóm lớn thì dùng `samples/365home-theo-doi-tuong/`, muốn import tất cả thì dùng `samples/365home-full.openapi.yaml`.", ""]
        aud_order = [a for a, _ in AUDIENCE_DESC]
        for ai, aud in enumerate(aud_order, 1):
            mods = [t for t in TAG_ORDER if t in counts and t.split(" · ")[0] == aud]
            if not mods:
                continue
            folder = f"{ai}-{slugify_vi(aud)}"
            index += [f"## {aud} — {sum(counts[t] for t in mods)} endpoint, {len(mods)} module", ""]
            for mi, t in enumerate(mods, 1):
                label = t.split(" · ", 1)[1]
                desc_ops = [f"- `{m.upper()} {pth}` — {o['summary']}" for pth, item in paths.items() for m, o in item.items() if o["tags"][0] == t]
                desc = f"Module **{t}** của API 365home-cms — {counts[t]} endpoint.\n\n" + "\n".join(desc_ops)
                sub, n_ops = sub_spec(f"365Home API - {t}", desc, [t], {t})
                f = md / folder / f"{mi:02d}-{slugify_vi(label)}.openapi.yaml"
                dump(f, sub)
                module_files.append((f, n_ops))
                index.append(f"- `{folder}/{f.name}` — {label} ({n_ops})")
            index.append("")
        (md / "README.md").write_text("\n".join(index), encoding="utf8")

    print(f"routes: {len(routes)} -> endpoints: {len(ops)} | groups: {len(tags)} | overridden by hand-written: {overridden}")
    print(f"unmatched uris falling to default: {len(unmatched)}")
    for u, t in unmatched[:15]:
        print("   ", u)
    print("wrote", out, f"({out.stat().st_size/1024:.0f} KB)")
    for f, n_ops, n_tags in audience_files:
        print("wrote", f, f"({n_ops} endpoint, {n_tags} module, {f.stat().st_size/1024:.0f} KB)")
    print(f"wrote {len(module_files)} module files under {args.module_dir}")
    print(f"modules: {len(counts)}")


if __name__ == "__main__":
    main()
