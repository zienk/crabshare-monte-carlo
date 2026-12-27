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
| Nhà đầu tư | lỗ 0,29 triệu, 54 trên 100 lô lỗ | lời 1,53 triệu, 15 trên 100 lô lỗ |
| Người nuôi, đã trừ công và máy móc | lỗ 2,09 triệu, gần như lô nào cũng lỗ | lỗ 1,60 triệu, 99 trên 100 lô lỗ |
| CrabShare, chưa trừ chi phí vận hành | thu 0,12 triệu | thu 0,22 triệu |
| Cả ba bên cộng lại | lỗ 2,26 triệu | lời 0,14 triệu |

- Cua thịt lỗ ngay từ trước khi chia tiền, nên đổi cách chia không cứu được.
- Cua gạch quanh mức hòa vốn, và chưa chắc: đổi cách bốc số ngẫu nhiên thì cả lô thành lỗ 0,62 triệu.
- Kết quả cua gạch dựa trên giá bán trung bình 600.000 đ/kg. Báo mới nhất, ngày 3/11/2026, chỉ ghi 350.000–400.000. Với giá đó, nhà đầu tư lỗ hơn 99 trên 100 lô.
- Cả hai loại, tiền hệ thống trả cho người nuôi thấp hơn chi phí nuôi đang giả định.

Một nửa số đầu vào còn là giả định. Trang "Giả định và nguồn" ghi rõ từng số lấy từ đâu.

## Các trang

| Trang | Trả lời câu gì |
|---|---|
| Một lô cua | Sửa một số thì lời lỗ của từng bên đổi ra sao |
| Có ổn không | Kết luận cho từng bên, vì sao, và cải thiện được gì |
| So sánh quy tắc | Hai cách chia tiền khác nhau thế nào trên cùng những lô cua |
| Cả nền tảng | CrabShare cần mở bao nhiêu lô mỗi tháng |
| Giả định và nguồn | Từng số lấy từ đâu, số nào còn yếu |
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
- Chi phí của người nuôi được sửa sau khi đã thấy kết quả đầu tiên, vì lúc đó mới có nguồn. Thức ăn thường gặp giảm làm họ đỡ lỗ, thêm tiền công và hao mòn thì lỗ nặng hơn, gộp lại là lỗ nặng hơn. Các số khác giữ nguyên từ bản đầu.
- Hai cặp số có liên hệ với nhau, còn lại xem như độc lập.
- Cả lô dùng chung một giá và một khối lượng trung bình.
- Số đã sửa được lưu trong trình duyệt. Mở hai thẻ cùng lúc thì thẻ sửa sau ghi đè thẻ trước.

## Tài liệu

- [Chuẩn bị bảo vệ](docs/bao-ve.md): kịch bản 5 phút và các câu hội đồng dễ hỏi
- [Số liệu tham khảo](docs/so-lieu-tham-khao.md): nguồn của từng con số
- [Bản thiết kế](docs/superpowers/specs/2026-12-27-crabshare-monte-carlo-design.md): công thức và quy tắc
- Tạo lại dữ liệu đối chiếu: [C#](tools/parity/README.md), [Python](tools/python-check/README.md)
