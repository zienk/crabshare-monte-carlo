# Chuẩn bị bảo vệ phần mô phỏng

Các số dưới đây là của bộ số mặc định, 100.000 lô, số khởi đầu 1, mỗi lô 100 con. Đổi giả định thì số sẽ khác, nên khi trình bày hãy đọc số trên màn hình.

## 1. Nói trong một câu

> CrabShare chưa có dữ liệu thật, nên nhóm cho máy thử 100.000 lô cua với giá, tỷ lệ sống và chi phí ngẫu nhiên trong khoảng có nguồn, để xem mô hình chia tiền có ổn không và yếu tại đâu.

Công cụ này **kiểm tra mô hình**, không phải để chứng minh dự án có lời. Kết quả xấu cũng là kết quả.

## 2. Nó giúp gì cho CrabShare

| Điều tìm được | Việc CrabShare có thể làm |
|---|---|
| Cua thịt lỗ ngay từ trước khi chia tiền: cả lô trung bình lỗ 2,26 triệu | Chưa nên mở lô cua thịt với giá và chi phí hiện tại. Giá bán phải khoảng 466.000 đ/kg mới hòa vốn, trong khi giá thường gặp là 330.000 đ/kg |
| Cua gạch gần hòa vốn: cả lô trung bình lời 0,14 triệu, nhưng đổi cách rải số thì thành lỗ 0,62 triệu | Nếu thử thật thì bắt đầu từ cua gạch, lô nhỏ, và phải giảm chi phí hoặc bán giá tốt hơn |
| Người nuôi lỗ gần như mọi lô. Hệ thống trả khoảng 704 đ mỗi con mỗi ngày, còn chi phí trung bình khoảng 1.495 đ, gồm 965 đ thức ăn, điện nước và 530 đ công, máy móc | Xem lại định mức chi phí trước khi ký với trại |
| Tiền thức ăn trả theo số cua lúc thả, nên với cua thịt, cua sống nhiều hơn thì người nuôi lại lỗ nhiều hơn | Cân nhắc trả theo số cua còn sống |
| Tiền thức ăn là số ảnh hưởng nhiều nhất trong các số chưa có nguồn chắc | Hỏi trại thật con số này trước |

Các gợi ý này là hướng để nhóm bàn tiếp. Mô phỏng chưa thử hết hệ quả của chúng, ví dụ chưa thử cách trả theo số cua còn sống.

## 3. Kịch bản demo, khoảng 5 phút

Bấm "Trình bày" ở góc trên. Mỗi màn chỉ nói một ý.

| Màn | Nói gì | Khoảng |
|---|---|---|
| Câu hỏi | "Khi chưa có dữ liệu thật, làm sao biết cách chia tiền của CrabShare có ổn không?" | 20 giây |
| Một lô ra tiền thế nào | Nhà đầu tư góp vốn, người nuôi nuôi, bán cua, trừ phí 2%, rồi chia phần lời | 45 giây |
| Số nào là giả định | Giá bán và tỷ lệ sống có nguồn. Điện nước là số yếu nhất | 40 giây |
| Kết quả hiện tại | Đọc số lô lỗ trên 100 của từng bên, cho cả hai loại cua. Nói thẳng kết quả của người nuôi | 60 giây |
| Vì sao | Cua thịt lỗ trước khi chia. Người nuôi được trả ít hơn chi phí thật | 50 giây |
| Cải thiện được gì | Đã thử 65 cách chia. Trả người nuôi cao hơn thì họ đỡ lỗ, nhưng nhà đầu tư chịu phần đó | 50 giây |
| Làm sao biết tính đúng, và giới hạn | "Phép tính đã được kiểm. Dự báo thì chưa, vì chưa có lô thật nào để so" | 45 giây |

Nếu còn thời gian, mở trang "Một lô cua" và để hội đồng chọn một số để đổi, ví dụ giá bán. Kết quả đổi ngay là phần dễ thuyết phục nhất.

## 4. Câu hội đồng dễ hỏi

**1. Mô phỏng này để làm gì khi dự án chưa chạy?**
Để tìm chỗ yếu trước khi dùng tiền thật. Ví dụ nó cho thấy người nuôi lỗ gần như mọi lô với định mức hiện tại, điều nhìn vào quy tắc chia tiền khó thấy ngay.
*Mở:* trang "Có ổn không".

**2. Monte Carlo là gì?**
Là cho máy làm thử rất nhiều lần, mỗi lần bốc ngẫu nhiên giá, tỷ lệ sống, chi phí, rồi đếm bao nhiêu lần lời, bao nhiêu lần lỗ. Mỗi ô vuông trên hình là một lô trong 100 lô.
*Mở:* trang "Một lô cua".

**3. Các con số lấy ở đâu?**
Từ báo, một nghiên cứu ở Cà Mau và quy tắc trong hệ thống. Mỗi số ghi rõ là có nguồn, có nguồn một phần hay giả định, kèm liên kết. Nhóm chọn số trước khi xem kết quả.
*Mở:* trang "Giả định và nguồn".

**4. Làm sao biết máy tính đúng?**
Có bốn cách kiểm:
- Phần chia tiền khớp từng đồng với code C# của CrabShare trên 3.000 ca.
- Một bản viết riêng bằng Python cho ra cùng kết quả, trong mức sai số ngẫu nhiên.
- Tiền luôn cân: ba bên cộng lại đúng bằng tiền bán trừ chi phí thật.
- Công thức cho ra gần đúng lợi nhuận của bốn nhóm cua trong nghiên cứu Cà Mau, lệch dưới 1.500 đ/kg.

*Mở:* trang "Độ tin cậy", chọn "Giải một lô từng bước".

**5. Vậy có tin được là ngoài đời sẽ như thế không?**
Chưa. Phép tính đã được kiểm, còn dự báo thì chưa, vì chưa có lô thật để so. Kết quả đúng tới đâu tùy giả định đúng tới đó. Khi có vài lô thật, thay số vào là so được ngay.
Nói thêm nếu bị hỏi sâu: nghiên cứu Cà Mau không ghi giá bán, giá 340.000 đ/kg là nhóm tính ngược từ bảng của họ. Vì vậy phép so này kiểm công thức, không kiểm dự báo giá.

**6. Kết quả lỗ vậy thì dự án thất bại à?**
Không hẳn. Cua thịt không ổn với giá hiện tại. Cua gạch thì quanh mức hòa vốn, chưa đủ chắc để nói là có lời. Công cụ còn chỉ ra cần đạt mức nào: với cua gạch, chi phí thức ăn và điện nước phải dưới khoảng 1.016 đ mỗi con mỗi ngày, hiện trung bình là 965 đ.

**7. Giá hòa vốn của cua thịt khoảng 324.000 đ/kg, giá thường gặp 330.000 đ/kg, sao vẫn 54 trên 100 lô lỗ?**
Giá hòa vốn tính khi mọi số khác ở mức thường gặp và không có sự cố. Trong mô phỏng, cua có thể chết nhiều hơn, nuôi lâu hơn, hoặc bán giá thấp hơn. Mức thường gặp chỉ cao hơn mức hòa vốn một chút, nên lệch nhẹ là lỗ.
*Mở:* phần "Yếu tố nào quyết định lời lỗ?" ở trang "Một lô cua".

**8. Sao CrabShare không lỗ lô nào?**
Vì chưa trừ chi phí vận hành của CrabShare, và trang có ghi rõ điều này. Muốn biết CrabShare có sống được không thì xem trang "Cả nền tảng".

**9. Sao không chỉnh số cho có lời?**
Vì khi đó kết quả không còn dùng để quyết định được. Nhóm chọn số từ nguồn trước, rồi chạy.

**10. Vì sao không dùng Excel?**
Excel làm được bản đơn giản. Bản này chạy đúng quy tắc của CrabShare, thử 100.000 lô mỗi khi đổi một số, và có bài kiểm tra tự động. Làm vậy trong Excel khó kiểm lỗi hơn nhiều.

**11. Vì sao là 100.000 lô?**
Để sai số do may rủi nhỏ, khoảng 0,2 lô trên 100 lô ở số lô lỗ. Chạy nhiều hơn không làm giả định đúng hơn.
*Mở:* biểu đồ "Kết quả ổn định dần" ở trang "Độ tin cậy".

**12. Vì sao chọn cách rải số này?**
Chỉ có ba mức: thấp, thường gặp, cao. PERT là cách quen dùng khi chỉ có ba mức, vì nó dồn nhiều lô quanh mức thường gặp. Nhóm cũng thử cách rải rộng hơn (tam giác) và kết quả xấu hơn:

| Cả lô, trung bình | PERT, đang dùng | Tam giác |
|---|---|---|
| Cua thịt | lỗ 2,26 triệu | lỗ 3,00 triệu |
| Cua gạch | lời 0,14 triệu | lỗ 0,62 triệu |

Kết luận về cua thịt và người nuôi không đổi. Riêng "cua gạch gần hòa vốn" thì **chưa chắc**: nó tùy cách rải số, nên cần số thật từ trại mới biết.
*Mở:* bảng "Kết luận có đổi không?" ở trang "Độ tin cậy".

**13. Các yếu tố có ảnh hưởng nhau không?**
Có hai cặp: giá mua đi theo giá bán, và bán càng chậm thì giảm giá càng nhiều. Mức liên hệ là giả định và chỉnh được. Các số khác được xem là độc lập.

**14. Nó khác gì với phần đã có trong hệ thống?**
Hệ thống CrabShare không hiện lợi nhuận dự kiến cho nhà đầu tư, vì quy tắc nghiệp vụ cấm (BR-219). Công cụ này nằm ngoài, chỉ nhóm dùng để thiết kế quy tắc.

## 5. Đừng nói

- "Dự án chắc chắn có lời" hoặc "an toàn 85%". Nên nói "trong mô phỏng, nhà đầu tư cua gạch lỗ khoảng 15 trên 100 lô".
- "Mô phỏng đã được kiểm chứng với thực tế." Mới kiểm phép tính.
- "Người nuôi có lời." Với bộ số mặc định thì không.

## 6. Từ cần hiểu trước khi lên bảng

| Từ | Nghĩa |
|---|---|
| Mức giữa (P50) | Một nửa số lô cao hơn mức này, một nửa thấp hơn |
| 5 lô xấu nhất trong 100 (CVaR 5%) | Trung bình của nhóm lô tệ nhất. Dùng để nói khi xấu thì xấu tới đâu |
| Số khởi đầu (seed) | Giữ nguyên thì chạy lại ra đúng kết quả cũ. Đổi số là thử loạt lô khác |
| Cùng một loạt lô | Khi so hai quy tắc, cả hai chạy trên đúng những lô giống nhau, nên khác biệt là do quy tắc |

## 7. Trước giờ bảo vệ

- [ ] Mỗi người tự giải được một lô ở phần "Giải một lô từng bước", không nhìn đáp án.
- [ ] Mỗi người nói được ba số nào có nguồn và ba số nào là giả định.
- [ ] Mở thử trên đúng máy và máy chiếu sẽ dùng, tắt mạng để chắc là vẫn chạy.
- [ ] Bấm "Đặt lại mặc định" trước khi vào phòng.
- [ ] Hỏi thầy thời gian được nói và tiêu chí chấm. Nhóm chưa tìm được bản công khai.
