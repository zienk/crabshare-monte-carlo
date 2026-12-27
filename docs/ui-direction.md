# Interface direction

Read this before touching anything the user sees. The spec says what each page contains; this says how it looks and speaks.

## Idea

CrabShare farms keep crabs in boxes stacked on racks. The main chart is a rack: **100 small boxes, each box is one batch**, stacked over the money axis. "16 trên 100 lô bị lỗ" is literally 16 orange boxes left of the zero line. This is the one memorable element. Everything else stays quiet.

## Structure

Two zones carry meaning on every page: **paper = what you type, white = what was computed.**

```
┌ forest bar ─ Mô phỏng CrabShare   Một lô cua  So sánh quy tắc  Cả nền tảng  Giả định…  Độ tin cậy        100.000 lô  [⋯] ┐
│ paper, 344 px, own scroll │ white, content max 1040 px, left aligned                                        │
│ [Cua thịt | Cua gạch]     │  Nhà đầu tư        │ Người nuôi         │ CrabShare            ← switch, 3 columns  │
│ Nuôi                      │  +1,78 triệu       │ −1,05 triệu        │ +0,22 triệu            joined to the chart  │
│  Tỷ lệ sống   Có nguồn    │  16 trên 100 lô bị lỗ                                       ← 40 px, the only big type │
│  [55][85][96] %           │  ▫▫ ▫▫▫▫▫▫▫▫ rack, full width                                                    │
│ Giá …                     │  Khả năng mất hơn 2 triệu: 7 trên 100 lô                                          │
│                           │  ─────────────                                                                  │
│                           │  Yếu tố nào quyết định lời lỗ?        │ Hòa vốn, sự cố, đặt trước                     │
```

Pages without inputs (assumptions, trust) are all white. Below 900 px the paper zone sits on top as a collapsed panel titled "Giả định", results follow.

## Tokens

| Role | Value |
|---|---|
| Top bar | `#092924`, text `#f3efe7`, active tab has a 3 px `#ff5b24` underline |
| Input zone | `#f4f1ea`; fields white, border `rgba(21,19,15,.18)` |
| Result zone | `#ffffff` |
| Ink, muted | `#15130f`, `#6b655a` |
| Hairline | `rgba(21,19,15,.12)` |
| Action, focus | `#ec5a1f`; focus ring 2 px with 2 px offset; text links `#a43514` |
| Loss, gain | `#dc4a1c`, `#1d8a5a` (checked for colour blindness) |
| Context marks, set A | `#9a9385`; set B `#15130f` |
| Error | text `#c2262c`, background `#fdeaea` |

Type: Be Vietnam Pro only. 40/600 headline (−0.02em), 18/600 section, 15/400 body, 13/400 secondary. Weights 400, 500, 600. Tabular figures only in tables, axes and input fields. Spacing in steps of 4; sections 40 px apart. Radius 6 px for controls, 3 px for rack boxes, none on zones and sections.

No cards around results, no shadows except popovers, no gradients, no all-caps labels, no small label above headings, no middle dots or arrows as decoration, no tinted pills except the source badges. Sections are separated by space and a hairline.

## Charts

- Rack: boxes 12–16 px with a 2 px gap and 3 px radius, bins on the money axis, loss left in `#dc4a1c`, gain right in `#1d8a5a`, solid zero line in ink with "Lỗ" and "Lời" beside it. The marker is a draggable vertical line with a handle, also moved by arrow keys. The far 1% on each side is kept but the axis may be clamped to P0.5–P99.5 with those boxes in the end bins.
- Lines 2 px, markers 8 px with a 2 px white ring, one axis per chart, hairline solid grid, reference lines 1.5 px dashed in muted ink with their name and number.
- Two series: A grey, B ink; investor solid, farmer dashed long; both named at their ends.
- Every chart: hover and keyboard tooltip, `aria-label` with the key numbers, "Xem bảng số" toggle, "Tải hình" button.
- While a run is in progress the old chart stays at 55% opacity. No skeletons, no layout jump. Boxes move to new positions in 220 ms; nothing moves with reduced motion.

## Words

- Speak to a student who has never had a statistics class. "5 lô xấu nhất trong 100: trung bình lỗ 5,9 triệu", with "CVaR 5%" as a 13 px muted note where the report needs the term. P5 appears only in tables.
- Name the party and the amount: "Nhà đầu tư mất trung bình 1,1 triệu mỗi lô".
- Buttons say what happens: "Tải số liệu", "Mở kịch bản", "Đặt lại mặc định".
- Errors say what to do: "Mức thường gặp phải nằm giữa mức thấp và mức cao."
- Sources: "Có nguồn", "Có nguồn một phần", "Giả định", "Quy tắc CrabShare".
- Never promise: no "lợi nhuận kỳ vọng", "ROI", "lợi suất", "cam kết".
