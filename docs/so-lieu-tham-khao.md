# Số liệu tham khảo cho mô phỏng lời lỗ một lô cua

Cập nhật ngày 28/12/2026. Dùng cho bài mô phỏng trong đồ án, không hiển thị trên web CrabShare (BR-219).

Số liệu gốc nằm trong hai file, mỗi dòng có nơi, thời gian, nơi đăng và liên kết:

- [`src/data/prices.json`](../src/data/prices.json): 264 mức giá cua, từ 94 trang. 120 mức được dùng để đặt số, phần còn lại ghi rõ lý do không dùng.
- [`src/data/studies.json`](../src/data/studies.json): 64 số liệu từ nghiên cứu, hướng dẫn nuôi và trại thật.

Muốn xem bằng hình thì mở trang "Giả định và nguồn". Quy tắc chọn số và kết quả trước, sau nằm ở [Cách chọn số](cach-chon-so.md).

## 1. Ba mức đang dùng

| Số | Thấp | Thường gặp | Cao | Căn cứ |
|---|---|---|---|---|
| Tỷ lệ sống | 54% | 84% | 100% | 6 nghiên cứu, dự án ở 6 tỉnh |
| Giá bán cua thịt, đ/kg | 160.000 | 270.000 | 550.000 | 23 lần ghi nhận, 5 nơi, 7 quý |
| Giá bán cua gạch, đ/kg | 280.000 | 550.000 | 900.000 | 23 lần ghi nhận, 6 nơi, 8 quý |
| Giá mua cua nuôi cua thịt, đ/kg | 120.000 | 150.000 | 150.000 | 3 lần ghi nhận, Cà Mau và An Giang |
| Giá mua cua cái thiếu gạch, đ/kg | 180.000 | 210.000 | 250.000 | Chỉ 2 lần ghi nhận, đều ở Cà Mau |
| Số ngày nuôi cua thịt | 7 | 30 | 60 | 5 nơi |
| Số ngày nuôi cua gạch | 10 | 20 | 35 | 5 nơi |
| Khối lượng cua thả, g | 150 | 200 | 250 | 6 nơi |
| Tăng trọng, g/con/ngày | 0,38 | 0,53 | 0,61 | 2 nghiên cứu |
| Tiền thức ăn, đ/con/ngày | 30 | 250 | 1.000 | 2 trại và một số suy ra, xem mục 3 |
| Điện nước, đ/con/ngày | 350 | 500 | 1.000 | Giả định |
| Tiền công, đ/con/ngày | – | 400 | – | 1 trại, xem mục 3 |
| Hao mòn máy móc, đ/con/ngày | – | 320 | – | 10 nơi có giá hộp, xem mục 3 |
| Lô chết hàng loạt (sống dưới 50%) | – | 5% số lô | – | Giả định, xem mục 4 |

Quy tắc chia tiền theo hệ thống: phí nền tảng 2% doanh thu. Người nuôi nhận 20% tiền lời khi sống từ 85%, 10% khi sống 70–85%, 0% khi dưới 70%.

## 2. Nghiên cứu nên trích trong báo cáo

Nuôi vỗ cua gạch trong bể tuần hoàn tại Cà Mau, cho ăn cá tạp 3% khối lượng thân mỗi ngày. Nguồn: [Nguyễn Việt Bắc, Cao Bích Tuyền, Lê Hoàng Vũ (2024)](https://jad.hcmuaf.edu.vn/index.php/jad/article/view/1100), Tạp chí Nông nghiệp và Phát triển 23(4), 44–57.

| Độ mặn | Tỷ lệ sống | Lợi nhuận, đ/kg cua nuôi | Lợi nhuận trên chi phí |
|---|---|---|---|
| 5‰ | 54,3% | −16.376 | −0,08 |
| 15‰ | 66,8% | 20.116 | 0,10 |
| 25‰ | 95,8% | 133.675 | 0,65 |
| 35‰ | 91,5% | 115.735 | 0,56 |

Khối lượng và chi phí để tính lại, lấy từ Bảng 2, 3 và 6 của bài:

| Độ mặn | Chi phí, đ/kg cua thả | Khối lượng thả, g | Khối lượng thu, g | Số ngày nuôi |
|---|---|---|---|---|
| 5‰ | 200.662 | 306 | 306 | 27,2 |
| 15‰ | 203.129 | 309 | 305 | 26,4 |
| 25‰ | 206.460 | 305 | 319 | 23,1 |
| 35‰ | 206.526 | 325 | 337 | 24,5 |

Bài không nêu giá bán. Tính ngược từ bảng thì cả bốn nhóm đều ra khoảng 339.000–340.000 đ/kg.

Chi phí gần như nhau (200.662–206.526 đ/kg), nên khác biệt chủ yếu đến từ tỷ lệ sống. Phần tóm tắt của bài ghi 64,8% cho độ mặn 15‰, còn Bảng 3 ghi 66,8%. Bảng trên lấy theo Bảng 3.

## 3. Chi phí nuôi mỗi con mỗi ngày

| Khoản | Mức dùng | Cách ra số |
|---|---|---|
| Thức ăn, thấp | 30 đ | Trại Hà Tĩnh tự kể, khoảng 33–42 đ |
| Thức ăn, thường gặp | 250 đ | Số đứng giữa của ba số: hai trại tự kể, và khẩu phần × 200 g × giá cá tạp |
| Thức ăn, cao | 1.000 đ | Trại Hà Nội tự kể |
| Tiền công | 400 đ | Trại Thanh Hóa: gần 1.000 hộp, 2 người, mỗi người 5–7 triệu đồng một tháng |
| Hao mòn máy móc | 320 đ | Giá một hộp ở 10 nơi, lấy số đứng giữa, chia cho 5 năm và 75% số ngày có cua. Hai số chia này là giả định |

Lô 100 con không nuôi nổi một người làm cả ngày. Mức 400 đ chỉ đúng khi trại nuôi khoảng 1.000 hộp cùng lúc.

## 4. Còn thiếu hoặc yếu

- **Giá mua cua gạch:** kết quả cua gạch dựa nhiều vào số này mà chỉ có hai lần ghi nhận. Mua trung bình từ khoảng 265.000 đ/kg thì cả lô hết lời. Một bài đầu năm 2025 ghi 300.000 đ/kg.
- **Tiền điện của trại hộp:** chưa tìm được trại nào công bố hóa đơn. Đo bằng công tơ một tuần là biết.
- **Tổng chi phí nuôi:** cộng các khoản đang dùng ra khoảng 1.600 đ mỗi con mỗi ngày. Hai nguồn nêu chi phí trọn gói thì suy ra 1.700–3.400 đ. Vì vậy chi phí thật có thể cao hơn, và người nuôi có thể lỗ nặng hơn kết quả hiện nay.
- **Tỷ lệ sống:** nghiên cứu được theo dõi kỹ hơn trại thường. Một [bài phân tích trên Tép Bạc](https://tepbac.com/tin-tuc/full/nuoi-cua-trong-hop-nhua-loi-hua-bac-ty-va-cai-bay-hoan-von-39177.html) chỉ nêu 50–73%.
- **Chết hàng loạt:** dự án ở Nghệ An không có lô nào trong 18 lô mất quá nửa. Nhưng năm trại kể trên báo từng mất từ nửa đến cả một đợt, phần lớn là đợt đầu. Mức 5% nằm giữa hai điều này và vẫn là giả định.
- **Lúc cua chết:** Việt Nam chưa có số đo theo ngày.
- **Các trại nuôi hộp trên báo hầu hết bán cua lột, cua cốm.** Đừng lấy lãi của họ gán cho cua thịt.
- **Số trên báo là lời chủ trại kể**, chưa ai kiểm lại.

## 5. Quy tắc và dữ liệu mẫu trong CrabShare nên xem lại

- Hệ thống tính thức ăn 35.000 đ/kg, trong khi cá tạp trên báo khoảng 14.000–20.000 đ/kg. Khẩu phần 4,5% lại thấp hơn mức 5–10% mà các hướng dẫn nêu.
- Cua gạch không đầy gạch thường bán thấp hơn 50–70%, còn hệ thống chỉ giảm 15% cho loại 2.
- Lô mẫu CS-2612-CG01 có vốn 500.000 đ/con, trong khi con to nhất bán được khoảng 202.000 đ (0,42 kg × 480.000 đ/kg).
- Các lô mẫu mua cua khoảng 280–320 g và bán cỡ lớn nhất 420 g. Với mức tăng 0,4–0,6 g/ngày, 35 ngày chỉ thêm khoảng 20 g.

## 6. Nguồn được dùng để đặt số

**Giá cua:** 53 trang của 16 nơi đăng, số trong ngoặc là số trang: Tuổi Trẻ (9), Người Lao Động (8), Báo An Giang (6), Dân trí (4), Thanh Niên (4), VietnamPlus (4), VnExpress (4), Dân Việt (4), Báo Vĩnh Long (2), Phụ Nữ TP.HCM (2), Báo Cà Mau (1), Báo Tin tức (1), Lao Động (1), TTXVN (1), Tiền Phong (1), VOV (1). Từng trang có trong bảng số ở trang "Giả định và nguồn".

**Tỷ lệ sống, %**

- Cà Mau, 2024: 54,3–95,8. [Tạp chí Nông nghiệp và Phát triển 23(4)](https://jad.hcmuaf.edu.vn/index.php/jad/article/view/1100)
- Kiên Giang, 2026: 66,67–88,89. [Tạp chí Nông nghiệp và Môi trường 13/2026](https://tapchikhoahoc.nnmt.net.vn/index.php/vjae/article/download/2735/1734)
- Nghệ An, 2026: 74,2–86,4. [Tạp chí Khoa học và Công nghệ Việt Nam](https://vjst.vn/nghe-an-ung-dung-cong-nghe-tuan-hoan-khep-kin-trong-nuoi-cua-bien-thuong-pham-105197.html)
- Cần Thơ, 2017: 75–100. [Sách của ĐH Cần Thơ](https://sdmd2045.ctu.edu.vn/images/maic/books/8%20-%20Nguy%C3%AAn%20l%C3%BD%20v%C3%A0%20k%E1%BB%B9%20thu%E1%BA%ADt%20nu%C3%B4i%20cua%20bi%E1%BB%83n.pdf)
- Hà Tĩnh, 2026: 90. [Trung tâm Khuyến nông Hà Tĩnh](https://trungtamkhuyennonghatinh.com.vn/nuoi-cua-bien-trong-hop-nhua-o-ha-tinh-hieu-qua-tu-mo-hinh-ung-dung-cong-nghe/)
- Phú Yên, 2020: 88–95. [Tạp chí Khoa học - Công nghệ Thủy sản, ĐH Nha Trang](https://jfst.vn/index.php/ntu/article/download/315/202)

**Ngày nuôi cua thịt, ngày**

- Cần Thơ, 2017: 7. [Sách của ĐH Cần Thơ](https://sdmd2045.ctu.edu.vn/images/maic/books/8%20-%20Nguy%C3%AAn%20l%C3%BD%20v%C3%A0%20k%E1%BB%B9%20thu%E1%BA%ADt%20nu%C3%B4i%20cua%20bi%E1%BB%83n.pdf)
- Cà Mau, 2025: 20–30. [Báo Cà Mau](https://baocamau.vn/tien-si-nguyen-viet-bac-song-tron-dam-me-voi-cua-ca-mau-a38480.html)
- Thanh Hóa, 2023: 20–40. [Dân trí](https://dantri.com.vn/lao-dong-viec-lam/dua-nuoc-bien-len-nui-nuoi-cua-doc-than-kiem-50-trieu-dongthang-20230809163930383.htm)
- Nghệ An, 2022: 20–40. [Báo Nghệ An](https://baonghean.vn/doc-dao-mo-hinh-nuoi-cua-bien-trong-hop-nhua-10241293.html)
- Bến Tre, 2024: 60. [Thanh Niên](https://thanhnien.vn/thay-giao-nong-dan-nuoi-cua-bien-trong-thung-nhua-thu-lai-tren-600-trieu-dong-nam-185240605144452725.htm)

**Ngày nuôi cua gạch, ngày**

- Cà Mau, 2024: 20–30. [Tạp chí Nông nghiệp và Phát triển 23(4)](https://jad.hcmuaf.edu.vn/index.php/jad/article/view/1100)
- Cần Thơ, 2017: 10–30. [Sách của ĐH Cần Thơ](https://sdmd2045.ctu.edu.vn/images/maic/books/8%20-%20Nguy%C3%AAn%20l%C3%BD%20v%C3%A0%20k%E1%BB%B9%20thu%E1%BA%ADt%20nu%C3%B4i%20cua%20bi%E1%BB%83n.pdf)
- Cà Mau (Tân Hưng), 2026: 35. [Nhân Dân](https://nhandan.vn/hieu-qua-mo-hinh-nuoi-cua-trong-hop-post1012791.html)
- Cà Mau (Trần Văn Thời), 2025: 10–30. [Dân Việt](https://danviet.vn/con-cua-vat-nuoi-dac-san-to-bu-nong-dan-ca-mau-nuoi-thanh-cong-truoc-tet-sau-tet-tang-gia-tot-20250205100327661-d1209068.html)
- Cà Mau (Năm Căn), 2011: 15. [Nông nghiệp Việt Nam](https://nongnghiepmoitruong.vn/nuoi-vo-cua-gach-d79861.html)

**Khối lượng thả, g**

- Cà Mau, 2026: 200–250. [UBND tỉnh Cà Mau, Quyết định 114/2026](https://files-vnportalcmu.camau.gov.vn/cmu-chinhquyen/2696/FileVanBanQuyPham/114.639159016243763106.pdf)
- Gia Lai, 2026: 200. [Sở Nông nghiệp và Môi trường Gia Lai](https://khuyennonggialai.vn/Uploads/files/8_TLHDKT%20nuoi%20cua%20xanh%20lot%20trong%20hop%20nhua.pdf)
- Nghệ An, 2026: 196. [Tạp chí Khoa học và Công nghệ Việt Nam](https://vjst.vn/nghe-an-ung-dung-cong-nghe-tuan-hoan-khep-kin-trong-nuoi-cua-bien-thuong-pham-105197.html)
- Cà Mau (khuyến nông), 2026: 150–250. [Nông nghiệp và Môi trường](https://nongnghiepmoitruong.vn/video/nuoi-cua-trong-hop-ung-dung-cong-nghe-tuan-hoan-khep-kin-tv821629.html)
- TP.HCM (Cần Giờ), 2024: 200. [Tạp chí Thủy sản Việt Nam](https://thuysanvietnam.com.vn/hieu-qua-nuoi-cua-bang-he-thong-tuan-hoan-nuoc/)
- Bến Tre, 2024: 250. [Báo Cần Thơ](https://baocantho.com.vn/nuoi-cua-trong-thung-nhua-thu-lai-tram-trieu-dong-moi-vu-a175742.html)

**Tăng trọng, g/ngày**

- Cà Mau, 2024: 0,51–0,6. [Tạp chí Nông nghiệp và Phát triển 23(4)](https://jad.hcmuaf.edu.vn/index.php/jad/article/view/1100)
- Kiên Giang, 2026: 0,38–0,61. [Tạp chí Nông nghiệp và Môi trường 13/2026](https://tapchikhoahoc.nnmt.net.vn/index.php/vjae/article/download/2735/1734)

**Khẩu phần thức ăn, % khối lượng thân mỗi ngày**

- Cà Mau, 2024: 3. [Tạp chí Nông nghiệp và Phát triển 23(4)](https://jad.hcmuaf.edu.vn/index.php/jad/article/view/1100)
- Cần Thơ, 2017: 5–10. [Sách của ĐH Cần Thơ](https://sdmd2045.ctu.edu.vn/images/maic/books/8%20-%20Nguy%C3%AAn%20l%C3%BD%20v%C3%A0%20k%E1%BB%B9%20thu%E1%BA%ADt%20nu%C3%B4i%20cua%20bi%E1%BB%83n.pdf)
- Hà Tĩnh, 2024: 5–10. [Trung tâm Khuyến nông Hà Tĩnh](https://trungtamkhuyennonghatinh.com.vn/ky-thuat-nuoi-cua-bien-trong-hop-nhua-ap-dung-he-thong-loc-nuoc-tuan-hoan-2/)
- Gia Lai, 2026: 5–10. [Sở Nông nghiệp và Môi trường Gia Lai](https://khuyennonggialai.vn/Uploads/files/8_TLHDKT%20nuoi%20cua%20xanh%20lot%20trong%20hop%20nhua.pdf)
- Kiên Giang, 2026: 5–10. [Tạp chí Nông nghiệp và Môi trường 13/2026](https://tapchikhoahoc.nnmt.net.vn/index.php/vjae/article/download/2735/1734)
- Cà Mau (Năm Căn), 2011: 10. [Nông nghiệp Việt Nam](https://nongnghiepmoitruong.vn/nuoi-vo-cua-gach-d79861.html)

**Giá cá tạp, đ/kg**

- Kiên Giang (Nam Du), 2024: 15.000–18.000. [Nông nghiệp và Môi trường](https://nongnghiepmoitruong.vn/danh-bat-ca-de-nuoi-ca-loi-bat-cap-hai-d391774.html)
- Khánh Hòa (Cam Ranh), 2025: 17.000. [Báo Khánh Hòa](https://baokhanhhoa.vn/kinh-te/202502/tom-hum-rot-gia-nguoi-nuoi-thua-lo-84f4952/)
- An Giang (Hòn Nghệ), tháng 6, 2026: 14.000–20.000. [Dân Việt](https://danviet.vn/noi-nuoi-ca-long-be-lon-nhat-tinh-an-giang-truoc-noi-lo-chi-phi-mong-cho-du-an-ke-chan-song-300-ty-d1438795.html)
- An Giang (Hòn Nghệ), tháng 8, 2026: 14.000–15.000. [Dân Việt](https://danviet.vn/gian-nan-nghe-nuoi-ca-long-be-tren-xa-dao-hon-nghe-tim-huong-di-ben-vung-giua-muon-van-song-gio-d1447406.html)

**Tiền thức ăn trại tự kể, đ/con/ngày**

- Hà Nội, 2022: 1.000. [Nông nghiệp và Môi trường](https://nongnghiepmoitruong.vn/nuoi-cua-bien-trong-hop-nhua-moi-thang-thu-ve-hang-tram-trieu-dong-i332331.html)
- Hà Tĩnh, 2023: 33–42. [Tuổi Trẻ](https://tuoitre.vn/mo-hinh-nuoi-cua-trong-hop-nhua-doc-la-xuat-hien-tai-ha-tinh-20230329114224896.htm)

**Tiền công, đ/con/ngày**

- Thanh Hóa, 2023: 333–467. [Nông nghiệp và Môi trường](https://nongnghiepmoitruong.vn/dua-cua-bien-nuoi-tren-rung-d360283.html)

**Giá một hộp, gồm máy lọc, đ**

- Hà Tĩnh (Nghi Xuân), 2023: 116.667. [Báo Hà Tĩnh](https://baohatinh.vn/doc-dao-mo-hinh-nuoi-cua-trong-hop-nhua-dau-tien-o-ha-tinh-post245930.html)
- TP.HCM (Cần Giờ), 2023: 267.857. [Nông nghiệp và Môi trường](https://nongnghiepmoitruong.vn/nuoi-cua-bien-lot-trong-hop-nhua-bang-he-thong-tuan-hoan-nuoc-o-do-thi-d396801.html)
- Quảng Ninh (Quảng Yên), 2023: 308.642. [Báo Quảng Ninh](https://baoquangninh.vn/mo-hinh-nuoi-cua-trong-hop-nhua-dau-tien-tai-quang-yen-3252458.html)
- Hà Nội (Hoài Đức), 2022: 333.333. [Nông nghiệp và Môi trường](https://nongnghiepmoitruong.vn/ha-noi-them-mo-hinh-thanh-cong-nuoi-cua-bien-trong-hop-nhua-d335000.html)
- Cà Mau (Tân Hưng), 2025: 400.000. [Báo Cà Mau](https://baocamau.vn/ung-dung-ky-thuat-tang-gia-tri-cua-nuoi-a36693.html)
- Trà Vinh, 2024: 300.000–625.000. [Thanh Niên](https://thanhnien.vn/ky-su-co-khi-nuoi-cua-bien-trong-hop-nhua-185240419092405393.htm)
- Ninh Bình, 2022: 500.000–555.556. [Cổng thông tin tỉnh Ninh Bình](https://gntt.ninhbinh.gov.vn/mo-hinh-hay/doc-dao-mo-hinh-nuoi-cua-bien-trong-hop-nhua-tai-ninh-binh-609.html)
- Hà Tĩnh (Trần Phú), 2022: 1.000.000. [Dân Việt](https://danviet.vn/cua-bien-trong-hop-nhua-ban-voi-gia-700000-dong-kg-ma-van-chay-hang-thu-ve-200-trieu-dong-thang-20250228220445334-d1213252.html)
- Hà Nội (Thanh Trì), 2024: 1.000.000. [Tạp chí Thủy sản Việt Nam](https://thuysanvietnam.com.vn/hieu-qua-nuoi-cua-bang-he-thong-tuan-hoan-nuoc/)
- Cà Mau (thí điểm), 2024: 1.333.333–2.100.000. [Báo Cà Mau](https://baocamau.vn/ung-dung-thanh-cong-ky-thuat-nuoi-cua-2-da-a34133.html)
