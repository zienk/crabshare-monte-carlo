# Bản kiểm tra độc lập bằng Python

`model.py` viết lại mô hình một lô chỉ từ mục 3 và 4 của [bản thiết kế](../../docs/superpowers/specs/2026-12-27-crabshare-monte-carlo-design.md), không đọc và không dùng lại mã TypeScript. Hai bản do hai bên viết riêng mà ra cùng số thì khó có chuyện cùng sai một chỗ.

Cần Python 3.12, không cần cài thêm gì.

```sh
python tools/python-check/model.py --selftest   # tự kiểm tra, khoảng 15 giây
python tools/python-check/model.py --write      # chạy lại và ghi fixtures/python-check.json, khoảng 15 giây
```

## Tệp kết quả

`fixtures/python-check.json` có bốn kịch bản, mỗi kịch bản 200.000 lô:

| Kịch bản | Khác gì mặc định |
|---|---|
| `meat-default` | Cua thịt, không khác |
| `roe-default` | Cua gạch, không khác |
| `roe-liquidate50` | Cua gạch, thanh lý khi đàn còn 50% |
| `meat-triangular` | Cua thịt, mọi số ngẫu nhiên theo phân phối tam giác |

- `investor`, `farmer`, `platform`: tỷ lệ lô lỗ, trung bình, P5, P50, P95 và CVaR 5%. Tiền tính bằng đồng, tỷ lệ từ 0 đến 1.
- `massDeath`: tỷ lệ lô gặp sự cố chết hàng loạt. `liquidated`: tỷ lệ lô bán thanh lý. `shortage`: tỷ lệ lô giao thiếu cho người đặt trước.
- Khóa có đuôi `Se` là sai số chuẩn: độ lệch chuẩn của chỉ số đó trên 100 nhóm 2.000 lô, chia cho 10.

Hạt giống cố định theo kịch bản và nhóm, nên chạy lại ra đúng số cũ, chỉ `generatedAt` thay đổi. Bộ sinh số khác bản TypeScript, vì vậy so hai bản phải tính sai số của cả hai, không so bằng nhau tuyệt đối.
