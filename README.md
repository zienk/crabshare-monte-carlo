# Mô phỏng CrabShare

CrabShare cho nhà đầu tư góp vốn vào từng lô cua nuôi hộp, người nuôi chăm, bán xong thì chia tiền. Hệ thống chưa có lô thật nào, nên chưa ai biết cách chia đó có ổn không.

Công cụ này cho máy thử 100.000 lô cua với giá, tỷ lệ sống và chi phí ngẫu nhiên (phương pháp Monte Carlo), rồi trả lời:

- Nhà đầu tư, người nuôi và CrabShare, mỗi bên lời lỗ ra sao?
- Vì sao ra kết quả đó, và đổi điều gì thì khá hơn?
- Kết quả tin được tới đâu?

Nó dùng để **kiểm tra mô hình**, không phải để chứng minh dự án có lời.

![Trang "Có ổn không" với cua thịt: không ổn cho cả nhà đầu tư và người nuôi](docs/images/co-on-khong.png)

## Kết quả với bộ số mặc định

| Trung bình mỗi lô 100 con | Cua thịt | Cua gạch |
|---|---|---|
| Nhà đầu tư | lỗ 0,76 triệu, 68 trên 100 lô lỗ | lời 2,27 triệu, 10 trên 100 lô lỗ |
| Người nuôi, đã trừ công và máy móc | lỗ 2,66 triệu, gần như lô nào cũng lỗ | lỗ 1,39 triệu, 98 trên 100 lô lỗ |
| CrabShare, chưa trừ chi phí vận hành | thu 0,10 triệu | thu 0,18 triệu |
| Cả ba bên cộng lại | lỗ 3,32 triệu | lời 1,06 triệu |

- **Cua thịt chưa ổn.** Lô lỗ ngay từ trước khi chia tiền, nên đổi cách chia không cứu được. Giá bán của quý nào trong hai năm qua cũng không đủ.
- **Cua gạch có thể ổn, với điều kiện.** Cả lô có lời, nhưng người nuôi đang chịu lỗ. Trả họ khoảng 1.400 đ mỗi con mỗi ngày thay vì 704 đ thì trong mô phỏng cả hai bên cùng có lời trung bình.
- **Kết quả cua gạch dựa nhiều vào giá mua cua**, mà số này mới có hai lần ghi nhận. Mua trung bình từ khoảng 265.000 đ/kg thì cả lô hết lời.
- **Bán lúc nào cũng quan trọng.** Với giá của quý rẻ nhất đã ghi được, quý 4/2025, 72 trên 100 lô cua gạch lỗ tính gộp ba bên.

Trong 18 số đầu vào có 4 số đủ nguồn, 5 số có nguồn một phần và 9 số còn là giả định. Trang "Giả định và nguồn" ghi rõ từng số lấy từ đâu.

## Các trang

| Trang | Trả lời câu gì |
|---|---|
| Một lô cua | Sửa một số thì lời lỗ của từng bên đổi ra sao |
| Từng ngày | Một lô diễn ra thế nào từ lúc thả tới lúc quyết toán, tiền của ai hụt lúc nào |
| Có ổn không | Kết luận cho từng bên, vì sao, cải thiện được gì, và bán vào quý nào thì hơn |
| So sánh quy tắc | Hai cách chia tiền khác nhau thế nào trên cùng những lô cua |
| Cả nền tảng | CrabShare cần mở bao nhiêu lô mỗi tháng |
| Giả định và nguồn | Từng số lấy từ đâu, giá thật theo tháng, từng nghiên cứu và trại nuôi, số nào còn yếu |
| Độ tin cậy | Phép tính đã được kiểm thế nào, điều gì chưa kiểm được |
| Trình bày | Chín màn chữ lớn để nói trước hội đồng |

## Chạy thử

Cần [Node.js](https://nodejs.org) 22.12 trở lên. Mọi phép tính chạy ngay trong trình duyệt, không cần máy chủ, không cần mạng sau khi đã cài.

```sh
npm install
npm run dev
```

Khi trình bày thì chạy bản đã đóng gói, nhanh hơn:

```sh
npm run build
npm run preview
```

## Đã kiểm thế nào

| Kiểm | Kết quả |
|---|---|
| Bước chia tiền, so với code C# của CrabShare | 3.000 ca, không lệch đồng nào. Các bước trước đó kiểm bằng ca tính tay |
| Cả mô hình, so với một bản Python viết riêng từ cùng bản thiết kế | 84 con số, đều trong ngưỡng sai số cho phép |
| Công thức tiền bán, so với [nghiên cứu nuôi cua ở Cà Mau](docs/so-lieu-tham-khao.md) | lệch nhiều nhất 935 đ/kg, với giá bán suy ra từ chính bảng của họ |
| Kiểm tra tự động | `npm test`, và `npm run e2e` trên trình duyệt Edge |

Phép tính đã được kiểm. **Dự báo thì chưa**, vì chưa có lô cua thật để so.

## Giới hạn

- Kết quả đúng tới đâu là tùy giả định đúng tới đó.
- Số đầu vào đã đổi hai lần sau khi thấy kết quả. Lần sau, ngày 28/12/2026, nhóm viết quy tắc chọn số trước, nhập một lượt rồi mới chạy: cua thịt xấu đi, cua gạch khá lên. Bảng trước và sau ở [Cách chọn số](docs/cach-chon-so.md).
- Chưa có số đo cua chết theo ngày ở Việt Nam. Mô phỏng cho cua chết nhiều ở đầu vụ, theo bốn nghiên cứu nước ngoài.
- Hai cặp số có liên hệ với nhau, còn lại xem như độc lập.
- Cả lô dùng chung một giá và một khối lượng trung bình.
- Số đã sửa được lưu trong trình duyệt. Mở hai thẻ cùng lúc thì thẻ sửa sau ghi đè thẻ trước.

## Tài liệu

- [Chuẩn bị bảo vệ](docs/bao-ve.md): kịch bản 5 phút và các câu hội đồng dễ hỏi
- [Số liệu tham khảo](docs/so-lieu-tham-khao.md): nguồn của từng con số
- [Cách chọn số](docs/cach-chon-so.md): quy tắc viết trước khi chạy, và kết quả trước, sau
- [Bản thiết kế](docs/superpowers/specs/2026-12-27-crabshare-monte-carlo-design.md): công thức và quy tắc
- Tạo lại dữ liệu đối chiếu: [C#](tools/parity/README.md), [Python](tools/python-check/README.md)
