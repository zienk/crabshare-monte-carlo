<div align="center">

<img src="docs/images/banner.png" alt="Mô phỏng CrabShare: thử 100.000 lô cua trước khi bỏ tiền thật" width="100%">

**Tiếng Việt** · [English](README.en.md)

<h3>Một lô cua nuôi hộp có lời không, và ai chịu khi lỗ?</h3>

[**Mở trên web: zienk.github.io/crabshare-monte-carlo**](https://zienk.github.io/crabshare-monte-carlo/)

<p>
  <img src="https://img.shields.io/badge/TypeScript-7-092924?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 7">
  <img src="https://img.shields.io/badge/React-19-092924?style=flat-square&logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/Vite-8-092924?style=flat-square&logo=vite&logoColor=white" alt="Vite 8">
  <a href="LICENSE"><img src="https://img.shields.io/badge/gi%E1%BA%A5y%20ph%C3%A9p-MIT-092924?style=flat-square" alt="Giấy phép MIT"></a>
  <img src="https://img.shields.io/badge/m%C3%A1y%20ch%E1%BB%A7-kh%C3%B4ng%20c%E1%BA%A7n-dc4a1c?style=flat-square" alt="Không cần máy chủ">
</p>

[**Kết quả**](#kết-quả) · [**Các trang**](#các-trang) · [**Cách hoạt động**](#cách-hoạt-động) · [**Chạy thử**](#chạy-thử) · [**Tài liệu**](#tài-liệu)

</div>

<img src="docs/images/tung-ngay.gif" alt="Trang Từng ngày đang chạy: tiền của một lô cua gạch đi từ âm lên dương qua 49 ngày, 100 ô cua chuyển dần từ đang nuôi sang đã bán hoặc đã chết" width="100%">

<p align="center"><sub>Trang "Từng ngày": một lô cua gạch từ lúc thả tới lúc quyết toán. Đường đậm là lô đang xem, 100 ô bên dưới là 100 con cua của lô đó.</sub></p>

[CrabShare](https://github.com/thienhoibai/crabshare) cho nhà đầu tư góp vốn vào từng lô cua nuôi hộp, người nuôi chăm, bán xong thì chia tiền. Chưa có lô thật nào chạy, nên chưa ai biết cách chia đó có ổn không.

Công cụ này bốc ngẫu nhiên giá, tỷ lệ sống và chi phí cho **100.000 lô cua** (phương pháp Monte Carlo), chia tiền theo đúng quy tắc của CrabShare, rồi đếm xem mỗi bên lỗ bao nhiêu lô.

> **Đọc trước khi dùng số:** công cụ dùng để **kiểm tra mô hình**, không phải để chứng minh dự án có lời. Phép tính đã được kiểm, còn dự báo thì chưa, vì chưa có lô cua thật để so.

## Kết quả

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/results-dark.png">
  <img src="docs/images/results-light.png" alt="Số lô lỗ trên 100 lô. Cua thịt: nhà đầu tư 68, người nuôi hơn 99, cả ba bên cộng lại 95. Cua gạch: nhà đầu tư 10, người nuôi 98, cả ba bên cộng lại 32." width="100%">
</picture>

<p align="center"><sub>Mỗi ô là 1 trong 100 lô, cam là lỗ, xanh là lời. Số của người nuôi đã trừ công và máy móc.</sub></p>

- **Cua thịt chưa ổn.** Lô lỗ ngay từ trước khi chia tiền, nên đổi cách chia không cứu được. Giá bán của quý nào trong hai năm qua cũng không đủ.
- **Cua gạch có thể ổn, với điều kiện.** Cả lô có lời nhưng người nuôi đang chịu lỗ. Trả họ khoảng 1.400 đ mỗi con mỗi ngày thay vì 704 đ thì trong mô phỏng cả hai bên cùng có lời trung bình.
- **Giá mua cua gạch là chỗ dễ sai nhất.** Số này mới có hai lần ghi nhận. Mua trung bình từ khoảng 265.000 đ/kg thì cả lô hết lời.
- **Bán lúc nào cũng quan trọng.** Với giá của quý rẻ nhất, quý 4/2025, 72 trên 100 lô cua gạch lỗ tính gộp ba bên.

<details>
<summary>Xem bảng số</summary>

| Trung bình mỗi lô 100 con | Cua thịt | Cua gạch |
|---|---|---|
| Nhà đầu tư | lỗ 0,76 triệu, 68 trên 100 lô lỗ | lời 2,27 triệu, 10 trên 100 lô lỗ |
| Người nuôi, đã trừ công và máy móc | lỗ 2,66 triệu, hơn 99 trên 100 lô lỗ | lỗ 1,39 triệu, 98 trên 100 lô lỗ |
| CrabShare, chưa trừ chi phí vận hành | thu 0,10 triệu | thu 0,18 triệu |
| Cả ba bên cộng lại | lỗ 3,32 triệu, 95 trên 100 lô lỗ | lời 1,06 triệu, 32 trên 100 lô lỗ |

</details>

## Các trang

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/mot-lo-cua.png" alt="Trang Một lô cua">
      <p><b>Một lô cua</b><br>Sửa một số thì lời lỗ của từng bên đổi ra sao, và số nào ảnh hưởng nhiều nhất.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/co-on-khong.png" alt="Trang Có ổn không">
      <p><b>Có ổn không</b><br>Kết luận cho từng bên, vì sao, cải thiện được gì, và bán vào quý nào thì hơn.</p>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/images/so-sanh-quy-tac.png" alt="Trang So sánh quy tắc">
      <p><b>So sánh quy tắc</b><br>Đổi một quy tắc chia tiền thì ai được, ai mất, trên cùng những lô cua.</p>
    </td>
    <td valign="top">
      <img src="docs/images/ca-nen-tang.png" alt="Trang Cả nền tảng">
      <p><b>Cả nền tảng</b><br>CrabShare cần mở bao nhiêu lô mỗi tháng để đủ bù chi phí.</p>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/images/gia-dinh-va-nguon.png" alt="Trang Giả định và nguồn">
      <p><b>Giả định và nguồn</b><br>Từng số lấy từ đâu, giá thật theo tháng, từng nghiên cứu, và số nào còn yếu.</p>
    </td>
    <td valign="top">
      <img src="docs/images/trinh-bay.png" alt="Màn Trình bày">
      <p><b>Trình bày</b><br>Chín màn chữ lớn, mỗi màn một ý, để nói trước hội đồng.</p>
    </td>
  </tr>
</table>

Còn hai trang nữa: **Từng ngày** ở đầu README này, và **Độ tin cậy**, nơi giải một lô từng bước để ai cũng dò lại được.

## Cách hoạt động

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/steps-dark.png">
  <img src="docs/images/steps-light.png" alt="Năm bước: lấy số đầu vào từ báo, nghiên cứu và giả định; rồi lặp lại 100.000 lần việc bốc ngẫu nhiên giá, tỷ lệ sống và chi phí, nuôi và bán một lô cua, chia tiền theo quy tắc CrabShare; cuối cùng đếm số lô lỗ của từng bên" width="100%">
</picture>

- **Bốc số có chừng mực.** Mỗi số có mức thấp, thường gặp và cao. Máy hay bốc gần mức thường gặp, lâu lâu mới ra mức xấu.
- **Có tính sự cố.** Lô chết hàng loạt, người đặt trước bỏ cọc, cua bán không hết phải bán xả.
- **So sánh công bằng.** Khi thử hai quy tắc, cả hai chạy trên cùng những lô cua, nên chênh lệch là do quy tắc chứ không do may rủi.
- **Chạy ngay trong trình duyệt.** 100.000 lô mất khoảng nửa giây trên máy của nhóm, không gửi dữ liệu đi đâu.

## Số liệu lấy từ đâu

- **Giá cua:** 53 trang của 16 nơi đăng, từ tháng 1/2025 tới 12/2026.
- **Tỷ lệ sống:** sáu nghiên cứu, dự án ở Cà Mau, Kiên Giang, Nghệ An, Cần Thơ, Hà Tĩnh và Phú Yên.
- **Quy tắc chọn số** được viết trước khi chạy, để không ai chỉnh số cho kết quả đẹp lên.

Trong 18 số đầu vào có 4 số đủ nguồn, 5 số có nguồn một phần và 9 số còn là giả định. Nguồn của từng số nằm ở [Số liệu tham khảo](docs/so-lieu-tham-khao.md).

## Đã kiểm thế nào

| Kiểm | Kết quả |
|---|---|
| Bước chia tiền, so với code C# của CrabShare | 3.000 ca, không lệch đồng nào. Các bước trước đó kiểm bằng ca tính tay |
| Cả mô hình, so với một bản Python viết riêng từ cùng bản thiết kế | 84 con số, đều trong ngưỡng sai số cho phép |
| Công thức tiền bán, so với [nghiên cứu nuôi cua ở Cà Mau](docs/so-lieu-tham-khao.md) | lệch nhiều nhất 935 đ/kg, với giá bán suy ra từ chính bảng của họ |
| Kiểm tra tự động | `npm test`, và `npm run e2e` trên trình duyệt Edge |

## Chạy thử

Dùng ngay trên web, không cần cài gì: <https://zienk.github.io/crabshare-monte-carlo/>

Muốn chạy trên máy mình thì cần [Node.js](https://nodejs.org) 22.12 trở lên.

```sh
git clone https://github.com/zienk/crabshare-monte-carlo.git
cd crabshare-monte-carlo
npm install
npm run dev
```

Rồi mở <http://localhost:5173>. Khi trình bày thì chạy bản đã đóng gói, nhanh hơn, ở <http://localhost:4173>:

```sh
npm run build
npm run preview
```

<details>
<summary>Trong mã nguồn có gì</summary>

| Thư mục | Chứa gì |
|---|---|
| `src/engine` | Mô hình và phép tính, không dính tới giao diện |
| `src/worker` | Chia việc cho nhiều luồng chạy cùng lúc |
| `src/data` | Giá cua và nghiên cứu đã thu thập, kèm nguồn |
| `src/charts`, `src/pages` | Hình vẽ và các trang |
| `tools` | Đối chiếu với C# và Python, dựng ảnh cho README |

</details>

## Giới hạn

- Kết quả đúng tới đâu là tùy giả định đúng tới đó.
- Số đầu vào đã đổi hai lần sau khi thấy kết quả. Lần sau, ngày 28/12/2026, nhóm viết quy tắc chọn số trước, nhập một lượt rồi mới chạy: cua thịt xấu đi, cua gạch khá lên. Bảng trước và sau ở [Cách chọn số](docs/cach-chon-so.md).
- Chưa có số đo cua chết theo ngày ở Việt Nam. Mô phỏng cho cua chết nhiều ở đầu vụ, theo bốn nghiên cứu nước ngoài.
- Hai cặp số có liên hệ với nhau, còn lại xem như độc lập.
- Cả lô dùng chung một giá và một khối lượng trung bình.
- Số đã sửa được lưu trong trình duyệt. Mở hai thẻ cùng lúc thì thẻ sửa sau ghi đè thẻ trước.

## Tài liệu

| Đọc gì | Có gì |
|---|---|
| [Số liệu tham khảo](docs/so-lieu-tham-khao.md) | Nguồn của từng con số |
| [Cách chọn số](docs/cach-chon-so.md) | Quy tắc viết trước khi chạy, và kết quả trước, sau |
| [Bản thiết kế](docs/superpowers/specs/2026-12-27-crabshare-monte-carlo-design.md) | Công thức và quy tắc |
| [Chuẩn bị bảo vệ](docs/bao-ve.md) | Kịch bản 5 phút và các câu hội đồng dễ hỏi |
| [Đối chiếu C#](tools/parity/README.md), [Python](tools/python-check/README.md) | Cách tạo lại dữ liệu kiểm tra |

## Giấy phép

Mã nguồn theo [giấy phép MIT](LICENSE): được dùng lại, sửa và chia sẻ, miễn giữ dòng tên tác giả. Bài báo và nghiên cứu được dẫn nguồn vẫn thuộc về nơi đăng. Phông chữ Be Vietnam Pro theo giấy phép OFL.
