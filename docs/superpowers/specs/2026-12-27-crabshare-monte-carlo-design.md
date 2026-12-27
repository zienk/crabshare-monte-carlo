# Thiết kế: Mô phỏng Monte Carlo cho CrabShare

Ngày 27/12/2026. Trạng thái: hướng làm và năm trang đã được duyệt trong trao đổi. Repo: `C:\CODE\crabshare-monte-carlo`.

## 1. Mục đích

Thầy hướng dẫn yêu cầu mô phỏng nhiều trường hợp lời lỗ khi chưa có số liệu thật. Công cụ này trả lời ba câu hỏi cho đồ án CrabShare:

1. Một lô cua có khả năng lỗ bao nhiêu, và ai chịu phần lỗ đó?
2. Yếu tố nào quyết định lời lỗ?
3. Nếu đổi một quy tắc của nền tảng thì bên nào lợi, bên nào thiệt?
4. Có bộ quy tắc nào mà nhà đầu tư và người nuôi cùng chịu được không? Loại cua nào chưa nên mở?
5. Nhóm nên đi hỏi con số nào trước?

Câu 4 và 5 là phần giúp CrabShare ra quyết định, và là mạch chính khi trình bày trước hội đồng (mục 10 và 11).

**Nguyên tắc: thử trung thực, rồi góp ý xây dựng.** Công cụ kiểm tra mô hình có ổn không, không phải để chứng minh dự án thành công.
- Số đầu vào và thước đo được chọn trước khi xem kết quả. Chỉ đổi khi có nguồn mới, và ghi lại lý do, dù kết quả đẹp lên hay xấu đi. Đã đổi hai lần sau khi thấy kết quả: chi phí của người nuôi (27/12/2026), rồi chọn lại toàn bộ số theo quy tắc viết sẵn (28/12/2026). Quy tắc và kết quả trước, sau nằm trong `docs/cach-chon-so.md`.
- Luôn hiện kết quả của quy tắc đang dùng trước, tốt hay xấu đều nói rõ.
- Sau đó mới chỉ nguyên nhân và cách cải thiện. Được phép kết luận "đổi quy tắc không giải quyết được".

Người dùng là nhóm làm đồ án, lúc viết báo cáo và lúc bảo vệ. Họ không rành thống kê, nên chữ trên màn hình phải dễ hiểu, thuật ngữ chỉ là chú thích nhỏ.

**Mục tiêu**
- Mô phỏng đúng quy tắc tiền đang chạy trong CrabShare, chứng minh được bằng so khớp với code C#.
- Kéo số là thấy kết quả đổi ngay. Chạy ngoại tuyến trên máy, không cần server.
- Mọi số đầu vào ghi rõ có nguồn hay tự đặt. Xuất được bảng và hình cho báo cáo.
- Cùng seed thì ra cùng kết quả, trên mọi máy và mọi số luồng.

**Không làm**
- Không nối API hay CSDL CrabShare, không đăng nhập, không nhiều người dùng.
- Không có giao diện tối. Không có loại "cua cái non" vì chưa tìm được số tham khảo.
- Không dự báo giá theo mùa. Trang "Có ổn không" chỉ thử lại lô với giá đã ghi được ở từng quý (mục 10.3).

**Coi như hỏng nếu**
- Người xem tưởng đây là lời hứa lợi nhuận. Vì vậy mọi trang kết quả có dòng "Kết quả đúng theo giả định đã nhập, không phải dự báo".
- Công cụ bị gắn vào web CrabShare, nơi cấm hiển thị lợi nhuận kỳ vọng (BR-219).

## 2. Các hướng đã cân nhắc

| Hướng | Được | Mất |
|---|---|---|
| **TypeScript + React + Vite, tính bằng Web Worker (đã chọn)** | Không cần server, kéo số thấy ngay, giao diện đẹp, cùng công nghệ với web CrabShare | Phải viết lại công thức chia tiền |
| Python + Streamlit | Viết nhanh | Giao diện hạn chế, cần server, công thức cũng phải viết lại |
| C# + Blazor | Dùng thẳng thư viện quyết toán | Tải nặng, làm biểu đồ lâu |

Bù cho điểm mất: so khớp từng đồng với thư viện C#, và một bản tính độc lập bằng Python viết từ tài liệu này, không chép từ TypeScript.

## 3. Mô hình một lô

Tiền là số nguyên đồng. `round` là làm tròn nửa ra xa số 0. Khối lượng tính bằng gam. Mọi công thức ở mục này là chuẩn để viết cả hai bản TypeScript và Python.

### 3.1 Số ngẫu nhiên của mỗi lô

Mỗi số có ba mức thấp, thường gặp, cao, theo phân phối PERT: Beta trên [a, c] với α = 1 + 4(b−a)/(c−a), β = 1 + 4(c−b)/(c−a). Khi a = c thì số đó cố định. Có tùy chọn chuyển tất cả sang phân phối tam giác để kiểm tra.

| Khóa | Ý nghĩa | Cua thịt | Cua gạch | Nguồn |
|---|---|---|---|---|
| `survivalPct` | Tỷ lệ sống khi không có sự cố, % | 54 / 84 / 100 | 54 / 84 / 100 | Có nguồn |
| `buyPrice` | Giá mua cua, đ/kg | 120.000 / 150.000 / 150.000 | 180.000 / 210.000 / 250.000 | Cua thịt có nguồn, cua gạch có nguồn một phần |
| `sellPrice` | Giá bán chào khi mở lô, đ/kg | 160.000 / 270.000 / 550.000 | 280.000 / 550.000 / 900.000 | Có nguồn |
| `days` | Số ngày nuôi, làm tròn thành số nguyên | 7 / 30 / 60 | 10 / 20 / 35 | Có nguồn |
| `startWeightG` | Khối lượng cua mua vào, g | 150 / 200 / 250 | 150 / 200 / 250 | Có nguồn |
| `gainPerDayG` | Tăng trọng, g/ngày | 0,38 / 0,53 / 0,61 | 0,38 / 0,53 / 0,61 | Có nguồn một phần |
| `feedActual` | Thức ăn thực tế, đ/con/ngày | 30 / 250 / 1.000 | 30 / 250 / 1.000 | Có nguồn một phần |
| `utilActual` | Điện nước thực tế, đ/con/ngày | 350 / 500 / 1.000 | 350 / 500 / 1.000 | Giả định |
| `grade2Pct` | Phần cua sống bị xếp loại 2, % | 0 / 10 / 30 | 0 / 10 / 30 | Giả định |
| `sellThroughPct` | Phần cua chưa đặt trước bán hết trong 14 ngày theo giá đã khóa, % | 60 / 85 / 100 | 60 / 85 / 100 | Giả định |
| `surplusDiscountPct` | Mức giảm khi bán xả cua còn dư, % | 10 / 25 / 50 | 10 / 25 / 50 | Giả định |

Các mức này được tính từ số liệu lưu trong `src/data/prices.json` và `src/data/studies.json`, theo quy tắc ở `docs/cach-chon-so.md`. `tests/engine/studies.test.ts` giữ cho mức mặc định luôn khớp với số liệu đó.

`buyPrice` và `sellPrice` lấy mẫu xong thì làm tròn tới đồng.

**Liên hệ giữa các số** dùng Gaussian copula, tức nối hai số chuẩn z trước khi đổi sang PERT:
- giá bán và giá mua: hệ số 0,6 (giả định), `z_mua = ρ·z_bán + √(1−ρ²)·e`
- mức bán hết và mức giảm giá xả: hệ số −0,5 (giả định), cùng cách nối
- các số còn lại độc lập

**Sự cố riêng**
- Chết hàng loạt: xác suất 5% mỗi lô (giả định). Thời điểm τ đều trong (0, 1) của vụ nuôi. Phần đàn còn lại sau sự cố m đều trong (0, 50%).
- Người đặt trước bỏ cọc: xác suất 5% mỗi lô (giả định), coi mỗi lô có một người đặt trước.

**Số chọn, không ngẫu nhiên**
- Số con của lô N: 100. Phần đặt trước: 30% số con (giả định, hệ thống cho tối đa 50%).
- Tiền công của người nuôi: 400 đ/con/ngày. Khấu hao máy móc: 320 đ/con/ngày. Cả hai có nguồn một phần, cách tính ở `docs/so-lieu-tham-khao.md` mục 3. Để trống thì hiện "chưa tính" và tính là 0.
- Chi phí vận hành của CrabShare cho mỗi lô, đ: để trống, hiện "chưa tính", tính là 0.

### 3.2 Quy tắc của CrabShare

Giá trị mặc định đọc từ code tại commit `2a0dd2bf`.

| Khóa | Mặc định | Khoảng cho phép |
|---|---|---|
| `platformFeePct` | 2% | 0–20 |
| `baseSharePct` (phần người nuôi) | 20% | 0–50, hệ thống cho 10–30 |
| `survivalThresholdPct` | 85% | 70–100, hệ thống cho 75–95 |
| `lowTierPct` (dưới mốc này không có thù lao) | 70% | 0–100 |
| `midTierFactorPct` (giữa hai mốc) | 50% của phần người nuôi | 0–100 |
| `grade2DiscountPct` | 15% | 0–50 |
| `depositPct` | 20% | 0–100 |
| `feedPctPerDay` | 4,5% khối lượng ban đầu | 0–15 |
| `feedPricePerKg` | 35.000 đ | 0–200.000 |
| `utilPerCrabDay` | 350 đ | 0–5.000 |
| `liquidateAtPct` | không thanh lý | không, 70, 50, 30 |

### 3.3 Khóa vốn khi mở lô

1. Khối lượng dự toán `budgetG` theo khoảng chứa mức thường gặp của `startWeightG`: 100–125→113, 125–150→138, 150–200→175, 200–250→225, 250–300→275, 300–350→325, 350–400→375 (đầu dưới thuộc khoảng, đầu trên không). Ngoài khoảng thì lấy khoảng gần nhất.
2. `seedBudget = round(N × budgetG/1000 × buyPrice)`
3. `feedKg = max(1, làm tròn tới 0,1 kg của N × budgetG/1000 × feedPctPerDay × (days + 3,5))`, nửa làm tròn lên, tính bằng số nguyên để không sai ở điểm giữa. `feedBudget = round(feedKg × feedPricePerKg)`. Theo `CostNormEvaluator.FeedKg`.
4. `utilBudget = round(N × utilPerCrabDay × (days + 7))`
5. `costPerCrab = ceil((seedBudget + feedBudget + utilBudget) / N)`; `capital = standard = costPerCrab × N`
6. `opsBudget = feedBudget + utilBudget`; đợt 1 `opsM1 = trunc(opsBudget × 50%)`; đợt 2 `opsM2 = opsBudget − opsM1`

### 3.4 Nuôi

- Phần đàn còn sống tại thời điểm t (0 đến 1): `f(t) = 1 − (1 − s)·g(t)` với `g(t) = 1 − (1 − t)²`, nhân thêm m khi có sự cố và t ≥ τ. Cua chết nhiều nhất lúc mới thả, giảm dần tới lúc thu hoạch; lý do ở `docs/cach-chon-so.md` mục 8. `alive(t) = round(N × f(t))`.
- Tiền mua cua thực tế `seedPayable = round(N × startWeightG/1000 × buyPrice)`. Đã chi `seedPaid = min(seedBudget, seedPayable)`. Phần tiết kiệm `savings = max(0, seedBudget − seedPayable)`. Phần vượt `overage = max(0, seedPayable − seedBudget)` do người nuôi chịu.
- Số ngày-con ăn tới t: `N × days × ∫₀ᵗ f`, trong đó `∫₀ᵗ g = t² − t³/3`.

**Dừng sớm.** Nếu `liquidateAtPct = X`: tìm `t_c` nhỏ nhất, `t_c < 1`, mà `f(t_c) ≤ X/100`. Ngày bán `dL = ceil(t_c × days) + 3` (72 giờ bỏ phiếu). Nếu `dL ≥ days` thì không kịp thanh lý, thu hoạch bình thường.

**Chết hết.** Xảy ra khi có thanh lý mà `alive(dL/days) = 0`, hoặc không thanh lý mà `alive(1) = 0`. Khi đó không còn là thanh lý: `t_c` là lúc sớm nhất `N × f(t) < 0,5`, doanh thu 0, tỷ lệ sống 0.

**Lúc dừng nuôi** `tEnd`: thu hoạch bình thường là 1, thanh lý là `dL/days`, chết hết là `t_c`. Thức ăn, điện nước, công, khấu hao đều tính tới `tEnd`, tức `tEnd × days` ngày, không làm tròn. Riêng việc có nhận đợt 2 hay không xét theo `t_c`, vì hệ thống tạm dừng giải ngân từ lúc mở bỏ phiếu.

### 3.5 Bán hàng

**Thu hoạch bình thường.** A = alive(1); khối lượng mỗi con `w = startWeightG + gainPerDayG × days`.

1. `g2 = round(A × grade2Pct)`; cua đạt `P = A − g2`.
2. Số đặt trước `Q = floor(N × preorderShare)`.
3. Người mua không bỏ cọc: giao `min(Q, P)` theo giá đã khóa; thiếu thì hoàn cọc, ghi nhận số con thiếu. Người mua bỏ cọc: giao 0, doanh thu thêm `round(depositPct × Q × wPlan/1000 × sellPrice)` với `wPlan` là khối lượng tính từ ba mức thường gặp.
4. Cua đạt còn lại và cua loại 2 bán trong 14 ngày: `round(số con × sellThroughPct)` cho từng loại. Cua đạt theo giá khóa, cua loại 2 theo `round(sellPrice × (1 − grade2DiscountPct))`.
5. Phần dư bán xả với giá `round(giá của loại đó × (1 − surplusDiscountPct))`.
6. Mỗi dòng doanh thu `round(số con × w/1000 × giá)`. Doanh thu là tổng các dòng và tiền cọc bị mất.

**Thanh lý.** Bán hết `alive(dL/days)` con, khối lượng tới ngày dL, giá `round((buyPrice + (sellPrice − buyPrice) × dL/days) × (1 − surplusDiscountPct))`. Người đặt trước được hoàn cọc.

**Số con giao thiếu cho người đặt trước:** thu hoạch bình thường là `max(0, Q − P)`, hoặc 0 nếu người mua bỏ cọc. Thanh lý hoặc chết hết là Q.

### 3.6 Quyết toán

1. Đã giải ngân `disbursed`: bình thường là `seedPaid + opsBudget`. Thanh lý hoặc chết hết: `seedPaid + opsM1`, cộng `opsM2` nếu `t_c ≥ 0,5`.
2. Chi phí được trừ `deductible`: bình thường `max(0, standard − savings)`. Thanh lý hoặc chết hết: `min(standard, max(disbursed, seedPayable + thức ăn thực tế + điện nước thực tế))`.
3. Phí `fee = round(revenue × platformFeePct)`. `pool = revenue − fee − deductible`.
4. Tỷ lệ sống tính bậc: cắt 2 chữ số thập phân, `trunc2(100 × (1 − chết/N))`, tại lúc thu hoạch hoặc thanh lý. Dưới `lowTierPct` thì 0; dưới `survivalThresholdPct` thì `baseSharePct × midTierFactorPct`, làm tròn 4 chữ số thập phân; còn lại `baseSharePct`.
5. `remuneration = floor(max(0, pool) × tỷ lệ)`. `distributable = pool − remuneration` khi pool dương, ngược lại là pool. Nhà đầu tư lỗ tối đa bằng `capital`, phần vượt là `uncovered`.
6. Bù cho người nuôi `topUp = max(0, deductible − disbursed − uncovered)`.

### 3.7 Kết quả từng bên

- **Nhà đầu tư** (gộp cả lô): `max(distributable, −capital)`.
- **Người nuôi**: tiền vận hành đã nhận + `topUp` + `remuneration` − `overage` − thức ăn thực tế − điện nước thực tế − công − khấu hao.
  - Hai số hạng 7 ngày và 14 ngày dưới đây chỉ có khi thu hoạch bình thường.
  - Thức ăn thực tế: `round(feedActual × (ngày-con tới tEnd + 7 × số con bán trong kỳ 14 ngày + 14 × số con bán xả))`.
  - Điện nước thực tế: `round(utilActual × (N × tEnd × days + 7 × số con bán trong kỳ + 14 × số con bán xả))`. Hộp trống vẫn chạy trong vụ.
  - Công và khấu hao: `round(đơn giá × N × tEnd × days)`.
- **CrabShare**: `fee` − chi phí vận hành mỗi lô.
- **Người mua đặt trước**: lô có bị thiếu hàng hay không, thiếu bao nhiêu con.

**Bảo toàn tiền** trong mọi lô: `capital + revenue = (capital + kết quả nhà đầu tư) + remuneration + fee + disbursed + topUp + phần làm tròn chưa chi`, trong đó phần làm tròn chưa chi luôn bằng 0 vì `topUp` đã nhận nó.

### 3.8 Điều đơn giản hóa, phải ghi trên trang Độ tin cậy

- Ngoài sự cố chết hàng loạt, cua chết theo một đường cố định: nhiều nhất lúc mới thả, giảm dần. Đường này lấy từ bốn nghiên cứu nước ngoài, vì chưa có số đo theo ngày ở Việt Nam. Không có cua chết trong 14 ngày bán.
- Cả lô dùng một giá và một khối lượng trung bình.
- Giá chào bị khóa từ lúc duyệt lô, đúng như hợp đồng, nên biến động thị trường thể hiện ở phần không bán hết và mức giảm khi bán xả.
- Quy tắc thanh lý mô phỏng quyết định của nhà đầu tư, không mô phỏng từng phiếu bầu.
- Phí của lô mở tháng này về tài khoản CrabShare vào tháng sau, vì nuôi, bán và quyết toán mất hơn một tháng.
- Chưa trừ thuế thu nhập của nhà đầu tư.

## 4. Thống kê

- Mặc định 100.000 lô, chọn được 10.000 hoặc 1.000.000. Lấy mẫu ngẫu nhiên thường.
- Bộ sinh số xoshiro128++. Chia khối 10.000 lô, khối thứ k dùng luồng nhảy k lần `jump()`. Kết quả không phụ thuộc số luồng.
- Mỗi lô luôn rút đủ số ngẫu nhiên theo thứ tự cố định, kể cả số không dùng. Nhờ vậy hai bộ quy tắc được so trên cùng những lô ngẫu nhiên.
- Mỗi bên báo: số lô lỗ trên 100, mức giữa, trung bình của 5 lô xấu nhất trong 100 (CVaR), trung bình, và trong bảng số có thêm P5, P95.
- **Số chính cho trường hợp xấu là trung bình của 5 lô xấu nhất trong 100 (CVaR), không phải P5.** Chết hàng loạt xảy ra ở đúng 5% số lô, nên P5 rơi vào chỗ gãy giữa lô có sự cố và lô không có, nhảy từ −2,2 đến −2,8 triệu tùy seed (đo trên cua gạch). P5 chỉ nằm trong bảng số.
- Lỗ nghĩa là kết quả nhỏ hơn 0 đồng.
- Sai số của tỷ lệ lỗ: ±1,96 × √(p(1−p)/n).
- Phân vị nội suy tuyến tính (kiểu 7). CVaR là trung bình của `ceil(0,05n)` lô thấp nhất.
- Yếu tố ảnh hưởng tính trên một lượt chạy riêng 20.000 lô với **hai hệ số liên hệ đặt bằng 0**. Nếu giữ liên hệ, lô mua cua đắt thường cũng bán đắt, bảng sẽ khiến người xem tưởng mua đắt thì bớt lỗ. Mỗi yếu tố có hệ số Spearman xếp hạng theo giá trị trước làm tròn, kèm tỷ lệ lỗ trong 10% lô có giá trị thấp nhất và 10% cao nhất. Chết hàng loạt và bỏ cọc so "không xảy ra" với "có xảy ra".
- Nhiều lô cùng tháng chịu chung cú sốc: một phần phương sai của z giá bán (mặc định 50%) và của z chết hàng loạt (mặc định 30%) là chung trong tháng, chung cho cả hai loại cua. Tỷ lệ chết hàng loạt của từng lô vẫn đúng 5%. Các tháng độc lập nhau, ghi rõ là đơn giản hóa.

## 5. Các trang

Menu trên cùng, địa chỉ dạng `#/lo`, `#/quy-tac`, `#/on-khong`, `#/nen-tang`, `#/gia-dinh`, `#/tin-cay`. Trang "Có ổn không" ở mục 10. Chế độ trình bày `#/trinh-bay` ở mục 11. Kịch bản dùng chung cho mọi trang, tự lưu trong trình duyệt, có nút "Đặt lại mặc định".

### 5.1 Một lô cua
```
[ Cua thịt | Cua gạch ]              37 trên 100 lô bị lỗ
 Tỷ lệ sống    54 · 84 · 100         (100 hộp xếp như kệ nuôi, mỗi hộp 1 lô, vạch 0, vạch kéo được)
 Giá bán       280 · 550 · 900       "Khả năng mất hơn [2 triệu]: 14 trên 100 lô"
 ...                                 Nhà đầu tư | Người nuôi | CrabShare | Người đặt trước
 Chết hàng loạt 5 trên 100           Yếu tố nào quyết định lời lỗ? (chọn bên)
 [Tải số liệu] [Tải kịch bản]        Hòa vốn: giá bán từ X đ/kg, tỷ lệ sống từ Y%
```
- Cột trái: mỗi số có ba ô thấp, thường gặp, cao và nhãn "Có nguồn", "Có nguồn một phần" hoặc "Giả định". Nhóm ít dùng thu gọn được.
- Thẻ người nuôi nêu rõ hệ thống trả bao nhiêu đ/con/ngày, chi phí thực tế trung bình và mức thường gặp là bao nhiêu. Với số mặc định, định mức khoảng 704 đ cho thức ăn và điện nước, còn thực tế trung bình 897 đ (thường gặp 750 đ), thêm công và máy móc 720 đ. Trung bình quyết định tiền lâu dài nên đứng trước. Tiêu đề chỉ so hai mức này, không nói tổng tiền thiếu hay đủ: hệ thống trả theo số cua lúc thả, còn thức ăn chỉ tốn cho cua còn sống. Khoản nào chưa nhập thì ghi rõ là chưa tính. Kết quả ra sao thì hiện đúng như vậy, và ghi rõ phần này còn yếu nguồn.
- Yếu tố ảnh hưởng: ghi "Xét từng yếu tố riêng, các số khác thay đổi độc lập". Mỗi hàng một yếu tố, hai chấm nối nhau là tỷ lệ lỗ khi yếu tố đó ở 10% thấp nhất và 10% cao nhất, xếp theo mức ảnh hưởng.
- Hòa vốn: giữ các số khác ở mức thường gặp, không sự cố, tìm giá bán và tỷ lệ sống để nhà đầu tư vừa đủ vốn.
- Lô bị thanh lý hoặc thiếu hàng đặt trước hiện số trên 100 lô.

### 5.2 So sánh quy tắc
- Cột trái: các quy tắc ở mục 3.2 và phần đặt trước. Bộ A là quy tắc đang dùng, bộ B là bộ đang sửa.
- Bảng cho từng bên: số lô lỗ trên 100, mức giữa, trung bình 5 lô xấu nhất trong 100 ở A và B, chênh lệch trung bình, và "B tốt hơn ở X trên 100 lô, kém hơn ở Y".
- Một câu tóm tắt tự sinh: ai lợi, ai thiệt khi chuyển từ A sang B.
- "Thử từng mức": chọn một số (giá bán, giá mua, tỷ lệ sống, phần đặt trước, phí, phần người nuôi, mốc sống), chạy 11 mức cách đều, mỗi mức 20.000 lô. Số đang thử được cố định ở mức đó, các số khác giữ nguyên số ngẫu nhiên. Số đầu vào chạy từ mức thấp đến mức cao, quy tắc chạy trong khoảng hệ thống cho phép (phí 0–10%, đặt trước 0–50%, phần người nuôi 10–30%, mốc sống 75–95%). Hai hình: số lô lỗ trên 100 của nhà đầu tư, và mức giữa mỗi lô của nhà đầu tư và người nuôi.
- Với người nuôi, mức giữa và chênh lệch trung bình là số chính, vì tỷ lệ lỗ đã gần kịch trần.

### 5.3 Cả nền tảng
- Số nhập: số lô mỗi tháng (1–100), tỷ lệ lô cua gạch, chi phí cố định mỗi tháng (mặc định 10 triệu, ghi "số ví dụ, hãy thay bằng chi phí thật"), chi phí mỗi lô.
- Kết quả: "Cần ít nhất X lô mỗi tháng" để sau 12 tháng tiền phí đủ bù chi phí trong 90 trên 100 kịch bản. Tháng đầu có chi phí mà chưa có phí về. Hơn 100 lô thì ghi "hơn 100 lô".
- Biểu đồ quạt: số dư của CrabShare qua 12 tháng, dải 5–95, dải 25–75, đường giữa. 2.000 kịch bản.
- "Chia vốn ra nhiều lô": khả năng lỗ của một nhà đầu tư khi chia đều tiền vào 1, 2, 3, 5, 10, 20, 50 lô cùng tháng, tính bằng trung bình của kết quả trên vốn từng lô.

### 5.4 Giả định và nguồn
Bảng mọi số đang dùng: tên, ba mức hoặc giá trị, loại nguồn, ghi chú, liên kết. Số bị sửa khác mặc định có nhãn "Đã sửa". Xuất CSV. Nguồn nằm trong `src/data/prices.json` và `src/data/studies.json`.

Dưới bảng có ba phần: chỗ còn yếu, hình giá theo tháng (mục 12.4), và "Từng nghiên cứu và trại nuôi": mỗi hàng một nơi, vạch là khoảng nơi đó ghi được, nền là ba mức đang dùng. Nguồn không dùng để đặt mức vẫn hiện, kèm lý do.

### 5.5 Độ tin cậy
- Tỷ lệ lỗ theo số lô đã chạy, kèm dải sai số.
- Chạy lại với 5 seed khác, với phân phối tam giác, và không nối các số. Bảng cho thấy kết luận có đổi không.
- So khớp với C#: số ca, số ca lệch, commit CrabShare. Ghi rõ phạm vi: phí, phần người nuôi, trần lỗ và chia cho nhà đầu tư. Dự toán, tiết kiệm, giải ngân và bậc tỷ lệ sống được kiểm bằng các ca tính tay.
- So với bản tính độc lập bằng Python: từng chỉ số, hai kết quả, chênh lệch và ngưỡng cho phép.
- Đối chiếu nghiên cứu Cà Mau (Nguyễn Việt Bắc và cộng sự, 2024): dùng một giá bán 340.000 đ/kg suy ra từ bảng của bài, công thức `tỷ lệ sống × khối lượng thu / khối lượng thả × giá − chi phí` ra lời lỗ của bốn độ mặn lệch dưới 1.500 đ/kg. Ghi rõ giá này do nhóm suy ra, bài không nêu.
- "Giải một lô từng bước": chọn lô mức thường gặp hoặc lô ngẫu nhiên số k, hiện từng phép tính từ vốn tới tiền mỗi bên, kèm chia cho ba nhà đầu tư mẫu góp 50%, 30%, 20%.
- Bảng "Đã kiểm gì, chưa kiểm được gì":
  - Đã kiểm: phép tính so với C#, mô hình so với bản Python, chạy lại nhiều seed, trường hợp cực đoan (giá bán bằng 0, không con nào sống, sống hết, phí 0), mọi số cố định thì ra đúng ca tính tay, một nghiên cứu đã công bố. Các ca cực đoan chạy ngay trên trang.
  - Cần người: hỏi 2–3 chủ trại xem kết quả có hợp lý không.
  - Chưa thể kiểm: so với lô thật. Ghi rõ kế hoạch: khi có lô thật đầu tiên, đối chiếu với khoảng P5–P95.
  - Câu chốt: "Phép tính đã được kiểm chứng. Dự đoán thì chưa, vì chưa có lô thật."
- Danh sách đơn giản hóa ở mục 3.8.

## 6. Giao diện

- Chi tiết ở `docs/ui-direction.md`. Theo màu CrabShare: chữ Be Vietnam Pro, vùng nhập liệu nền giấy `#f4f1ea`, vùng kết quả nền trắng, thanh trên xanh rừng, nhấn cam `#ec5a1f`. Phẳng, viền mảnh, không gradient, không bóng lớn.
- Màu có nghĩa: lỗ là cam đỏ `#dc4a1c`, lời là xanh `#1d8a5a`, luôn đi kèm chữ. Ba bên phân biệt bằng nhãn và vị trí, không bằng màu.
- Chữ ngắn, đời thường: "5 lô xấu nhất trong 100" là chữ chính, "CVaR 5%" là chú thích nhỏ. Tiền hiện "1,25 triệu" hoặc "12.300 đ".
- Biểu đồ có chú thích khi rê chuột, dùng được bằng bàn phím ở phần điều khiển, có nút tải PNG.
- Dùng tốt ở màn hình 1366 px trở lên và máy chiếu. Ở 390 px không vỡ khung.
- Kéo số: kết quả 100.000 lô hiện trong 0,5 giây trên máy này. Kết quả cũ mờ nhẹ trong lúc tính, không nhảy khung.

## 7. Khi nhập sai hoặc có lỗi

- Ô sai (không phải số, thấp hơn mức cho phép, thứ tự ba mức sai) báo ngay cạnh ô, nói cách sửa. Kết quả giữ theo bộ số hợp lệ gần nhất, kèm dòng báo.
- Kịch bản tải lên sai định dạng thì báo lỗi và giữ kịch bản cũ.
- Worker lỗi thì hiện thông báo và nút thử lại.

## 8. Chứng minh đúng

1. **So khớp C#:** chương trình nhỏ trong `tools/parity` biên dịch trực tiếp mã nguồn `CrabShare.SettlementEngine`, sinh tối thiểu 2.000 ca, gồm ca lỗ, ca chạm trần, ca lẻ đồng. TypeScript phải khớp từng đồng. Các quy tắc nằm ngoài thư viện đó được kiểm bằng ca tính tay có ghi dòng code C# tương ứng. File kết quả nằm trong repo để chạy test không cần C#.
2. **Bản Python độc lập:** viết từ mục 3 và 4 của tài liệu này bằng thư viện chuẩn, không đọc mã TypeScript. So trên bốn kịch bản: hai loại cua mặc định, cua gạch dừng nuôi khi còn 50%, cua thịt với phân phối tam giác. Mỗi bên so tỷ lệ lỗ, trung bình, P5, P50, P95, CVaR; thêm tỷ lệ chết hàng loạt, thanh lý, thiếu hàng. Sai số chuẩn tính từ 100 nhóm, mỗi nhóm 2.000 lô. Sai lệch phải nằm trong 4 lần sai số chuẩn gộp. Riêng P5, P50, P95 so theo xác suất: tỷ lệ lô TypeScript thấp hơn phân vị của Python phải bằng 5%, 50%, 95% trong 4 lần `√(2p(1−p)/n)`, vì sai số tính bằng tiền không đáng tin ở chỗ phân phối bị gãy.
3. **Tính chất:** bảo toàn tiền trong mọi lô; nhà đầu tư không lỗ quá vốn; tỷ lệ sống 0 thì doanh thu bán cua bằng 0; PERT có trung bình (a+4b+c)/6; hệ số liên hệ đạt giá trị đã nhập; kết quả không đổi khi đổi số luồng.
4. **Giao diện:** test trình duyệt cho năm trang, nhập sai, tải lên sai, và chiều rộng 390 px.

## 9. Để người dựng tự quyết

Cách chia file, thư viện vẽ (gợi ý tự vẽ SVG với d3-scale), cách chia việc cho worker, cách nội suy hàm ngược của PERT, tên test.

## 10. Trang "Có ổn không" (`#/on-khong`)

Ba phần theo thứ tự: hiện tại có ổn không, vì sao, và cải thiện được gì. Trang này luôn xét quy tắc và giả định người xem đang nhập, trước mọi gợi ý.

### 10.1 Hiện tại có ổn không

Kết luận cho từng bên bằng thước đo cố định, không cần ai chọn ngưỡng:

| Kết luận | Điều kiện |
|---|---|
| "Ổn" | trung bình mỗi lô dương và dưới 50 trên 100 lô bị lỗ |
| "Bấp bênh" | trung bình dương nhưng từ 50 trên 100 lô trở lên bị lỗ, hoặc trung bình âm nhưng dưới 50 trên 100 lô bị lỗ |
| "Không ổn" | trung bình âm và từ 50 trên 100 lô trở lên bị lỗ |
| "Chưa đủ rõ" | trung bình cách 0 không quá 2 lần sai số chuẩn |

- Xét "Chưa đủ rõ" trước. Mỗi kết luận kèm hai con số dẫn tới nó.
- CrabShare: nếu chưa nhập chi phí vận hành mỗi lô thì ghi "Chưa đủ số để kết luận", vì phí luôn dương.
- Người nuôi có hai dòng: "đã trừ công và máy móc" (dùng để kết luận) và "chỉ trừ tiền mặt phải chi" (cộng lại công và khấu hao). Nếu hai ô này để trống thì ghi "chưa tính công và máy móc, thực tế sẽ thấp hơn".

### 10.2 Vì sao

- `total = investor + farmer + platform` của từng lô, trên cùng các lô ngẫu nhiên. Đây là tiền bán cua trừ chi phí thật, trước khi chia.
- Có thêm bản chưa trừ công và máy móc, tính bằng `total + công + khấu hao` của từng lô.
- Hiện số lô có `total < 0` trên 100 lô và mức giữa, kèm câu "Đổi phí, phần chia, mốc sống hay định mức không làm số này đổi. Quy tắc chỉ quyết định ai nhận bao nhiêu."
- Test: khi không thanh lý, đổi `platformFeePct`, `baseSharePct`, `survivalThresholdPct`, `lowTierPct`, `midTierFactorPct`, `feedPctPerDay`, `feedPricePerKg`, `utilPerCrabDay` thì `total` của từng lô có thu hoạch giữ nguyên từng đồng.

**Quy tắc có khuyến khích nuôi tốt không?**
- Hình đường: trung bình mỗi lô của người nuôi và nhà đầu tư khi tỷ lệ sống cố định ở 55, 60, ... 95%. Các số khác vẫn ngẫu nhiên, dùng chung các lô.
- Kết luận tự sinh từ cả đường của người nuôi, không chỉ hai đầu, để không che đoạn đi xuống ở giữa:
  - "Chưa: cua sống nhiều hơn mà người nuôi lại được ít hơn", khi sống 95% không được nhiều hơn sống 55%.
  - "Một phần: cua phải sống từ khoảng X% thì người nuôi mới được nhiều hơn mức sống 55%", khi sống 95% được nhiều hơn nhưng có mức ở giữa thấp hơn mức 55%. X là mức nhỏ nhất mà từ đó trở lên luôn cao hơn mức 55%.
  - "Có", khi sống 95% được nhiều hơn và không mức nào ở giữa thấp hơn mức 55%.
- Lý do ghi cạnh hình: tiền thức ăn và điện nước được trả cố định theo số cua lúc thả, còn cua chết thì không ăn. Ghi rõ mô hình không tính việc người nuôi đổi cách làm vì tiền.

### 10.3 Cải thiện được gì

- **Thử đổi quy tắc.** Hai quy tắc: mức hệ thống trả người nuôi mỗi con mỗi ngày, từ 500 đến 1.700 đ, cách 100 đ; và phần người nuôi 10, 15, 20, 25, 30%. Tổng 65 bộ, mỗi bộ 10.000 lô, dùng chung các lô ngẫu nhiên.
- Mức trả mỗi con mỗi ngày là `budgetG/1000 × feedPctPerDay × feedPricePerKg + utilPerCrabDay`. Khi thử chỉ đổi `utilPerCrabDay`. Mức làm số này âm thì bỏ qua. Quy tắc đang dùng cũng được chạy như một bộ thử, để bộ được gợi ý không bao giờ tệ hơn nó.
- Lưới màu theo số lô lỗ trên 100 của **bên thiệt hơn** giữa nhà đầu tư và người nuôi. Mỗi ô ghi cả hai số. Quy tắc đang dùng luôn được đánh dấu. Không đặt sẵn giới hạn "đạt".
- **Bộ chia đều rủi ro nhất** là bộ có bên thiệt hơn lỗ ít lô nhất. Bằng nhau thì chọn bộ gần quy tắc đang dùng hơn. Kiểm lại bằng 100.000 lô với seed khác, hiện cả hai kết quả, và xét lại bằng đúng bảng ở 10.1. Bộ này vẫn có thể "Không ổn", khi đó nói thẳng. Nếu đó chính là quy tắc đang dùng thì ghi "Không bộ nào trong số đã thử chia rủi ro đều hơn quy tắc đang dùng".
- Câu kết luận tự sinh nói ai được, ai mất khi đổi. Nếu trung bình của `investor + farmer` không dương thì ghi "Không mức trả hay phần chia nào giúp cả hai bên cùng có lời về lâu dài", vì hai quy tắc này chỉ chuyển tiền giữa hai bên. Câu tiếp theo tùy trung bình của `total`: không dương thì "Cần giá bán cao hơn, chi phí thấp hơn hoặc cua sống nhiều hơn"; dương thì "Cả lô vẫn dư một ít, nhưng phần dư nhỏ hơn phí CrabShare thu". Trang ghi số bộ đã thử.
- **Cần đạt bao nhiêu.** Với từng yếu tố giá bán, giá mua, tỷ lệ sống, chi phí nuôi mỗi ngày: mức phải đạt để `total` trung bình bằng 0 khi các số khác giữ nguyên, tìm trong khoảng cho phép của ô nhập. Bên cạnh ghi cả mức thường gặp và mức trung bình đang dùng, vì khoảng thấp đến cao lệch nên hai mức này khác nhau và chỉ nhìn mức thường gặp thì tưởng còn dư nhiều hơn thực tế. Không có mức nào thì ghi "không đủ nếu chỉ đổi số này".
- **Bán vào quý nào thì hơn.** Chạy lại lô đang xem, mỗi quý 20.000 lô, chỉ thay giá bán bằng ba mức ghi được trong quý đó. Hiện trung bình cả lô và số lô lỗ. Ghi rõ giá mua được giữ nguyên, nên quý đắt có thể không lời nhiều như vậy ngoài đời. Đây là thử lại với giá đã qua, không phải dự báo.
- Nút "So sánh với quy tắc đang dùng" chuyển bộ đang xem sang trang So sánh quy tắc.

### 10.4 Thử tình huống xấu

Bốn tình huống có tên, chạy cho quy tắc đang dùng và cho bộ chia đều rủi ro nhất, cùng các lô ngẫu nhiên: giá bán giảm 20%, chết hàng loạt ở 20 trên 100 lô (nếu đang nhập cao hơn thì giữ số đang nhập), chi phí thức ăn và điện nước tăng 30%, và cả ba cùng lúc. Bảng ghi số lô lỗ trên 100 của từng bên và số lô có `total` âm. Các mức này là ví dụ đặt sẵn, không phải dự báo. Khi chết hàng loạt nhiều hơn mà trung bình của người nuôi lại tăng thì ghi lý do ngay cạnh: cua chết không ăn, trong khi tiền thức ăn vẫn được trả theo số cua lúc thả.

Thêm một phép thử ngược: giá bán giảm bao nhiêu phần trăm thì trung bình mỗi lô của nhà đầu tư về 0.

### 10.5 Nên đi hỏi con số nào trước

- Với từng số trong 11 số ngẫu nhiên, cộng thêm tiền công và khấu hao: dời mức thường gặp nửa đường về mức thấp, rồi nửa đường về mức cao (giữ nguyên hai đầu; với công và khấu hao là giảm nửa và tăng gấp rưỡi). Mỗi lần chạy 20.000 lô dùng chung các lô ngẫu nhiên.
- Mỗi hàng ghi: trung bình của `investor + farmer` khi dời xuống và dời lên, kết luận của từng bên ở 10.1 có đổi không, và loại nguồn hiện có. Xếp theo độ rộng thay đổi. Độ rộng và loại nguồn để cạnh nhau, không trộn thành một điểm.
- Câu gợi ý tự sinh: trong các số chưa có nguồn hoặc có nguồn một phần, số nào làm đổi kết quả nhiều nhất thì nên hỏi trước.

Đã cân nhắc và không làm: giá trị thông tin EVPPI và hệ số ngại rủi ro. Cả hai cần thêm số tự đặt mà không trả lời rõ hơn bảng này.

## 11. Chế độ trình bày (`#/trinh-bay`)

- Toàn màn hình, chữ lớn, mỗi màn một ý. Chuyển bằng phím mũi tên, dấu cách, bút trình chiếu (PageUp, PageDown) hoặc nút. Esc để thoát. Có số màn và đồng hồ nhỏ, ẩn được.
- Mọi số lấy từ bộ tính đang chạy, không gõ tay. Kết quả được tính sẵn khi mở để chuyển màn không phải chờ.
- Nếu bộ tính lỗi thì dùng kết quả đã lưu trong `fixtures/`, và màn hình ghi rõ "Kết quả đã lưu".
- Chế độ này luôn dùng kịch bản mặc định, không dùng số người dùng đang sửa dở, để buổi bảo vệ luôn ra cùng một kết quả.
- Chín màn, theo thứ tự kể:
  1. Câu hỏi.
  2. Một lô ra tiền thế nào.
  3. Số nào có nguồn, số nào là giả định, số nào yếu nhất.
  4. Kết quả hiện tại của cua thịt: nhà đầu tư và người nuôi, mỗi bên 100 hộp.
  5. Kết quả hiện tại của cua gạch, cùng cách trình bày, kèm kết quả cả lô nếu bán theo giá của quý rẻ nhất đã ghi được.
  6. Vì sao: cả lô lời hay lỗ trước khi chia, và người nuôi được trả bao nhiêu so với chi phí thật.
  7. Cải thiện được gì: đã thử 65 cách chia, bộ chia đều nhất vẫn ra sao, số nào phải đổi tới đâu.
  8. Làm sao biết tính đúng, và điều chưa biết: phép tính đã kiểm, dự báo thì chưa. Nêu rõ cả lô cua gạch đổi từ lời sang lỗ khi đổi cách rải số.
  9. CrabShare nên làm gì tiếp: ba việc, mỗi việc gắn với một kết quả. Đây là hướng để bàn, không phải điều đã chứng minh.
- Kết quả xấu được nói thẳng ở đúng chỗ của nó. Màn cuối mang tính xây dựng nhưng không hứa có lời.

## 12. Trang "Từng ngày" (`#/tung-ngay`) và biểu đồ theo thời gian

Yêu cầu ngày 28/12/2026: nhìn được mô phỏng thay đổi theo thời gian, biểu đồ chuyên sâu, và phải đúng với cách một lô thật diễn ra.

### 12.1 Cách vẽ và lý do

| Chọn | Vì |
|---|---|
| Vẽ 20 đường lô tiêu biểu đè lên dải 50 và 90 trên 100 lô | Dải đứng một mình làm người xem tưởng trong dải là an toàn, ngoài dải là không thể (Padilla, Kay, Hullman 2020, phần Cone of Uncertainty). Vẽ hết mọi đường thì rối, nên chọn ít đường tách nhau (Zou và cộng sự 2024, mục 6.1) |
| Mỗi đường đại diện đúng 5 trên 100 lô, chọn theo thứ hạng kết quả cuối | Người xem phản ứng quá mức khi thấy một đường xấu trong nhóm ít đường không rõ đại diện cho bao nhiêu (Padilla, Kay, Hullman 2020, phần Ensemble displays) |
| Chỉ cho chạy theo ngày, không cho chạy qua các lô ngẫu nhiên trong cùng hình | Khi hình có trục thời gian, người xem dễ hiểu nhầm hoạt hình lấy mẫu là sự việc đang diễn ra (cùng chương, phần Ensemble displays) |
| Người xem tự bấm chạy, kéo tới ngày bất kỳ, chạy xong thì dừng | Hình tĩnh vẫn đọc được đủ ý, in vào báo cáo được |
| Giữ 100 hộp cho phân bố kết quả cuối | Đếm trên 100 giúp quyết định khi có rủi ro tốt hơn dải và đường mật độ (cùng chương, phần Quantile dotplots) |

Nguồn: Padilla L., Kay M., Hullman J. (2020), Uncertainty Visualization, Handbook of Computational Statistics and Data Science. Zou R. và cộng sự (2024), Designing and Evaluating Sampling Strategies for Multiple-Forecast Visualization, arXiv:2411.02576.

### 12.2 Dòng tiền từng ngày của một lô

Ngày 0 là ngày thả cua. Tính ở mỗi ngày nguyên d từ 0 tới ngày quyết toán `dEnd`; sau đó giữ nguyên. `t = min(d, tEnd × days) / days`.

- **Nuôi:** số con còn sống `round(N × f(t))`. Thức ăn, điện nước, công, khấu hao cộng dồn theo đúng công thức mục 3.7 tại t.
- **Bán, khi thu hoạch bình thường:** ngày `days` giao đủ cho người đặt trước và thu tiền, kể cả cọc bị mất. Phần bán lẻ bán đều trong 14 ngày sau đó, nên trung bình mỗi con chờ 7 ngày như mục 3.7. Phần dư bán xả vào ngày `days + 14`. `dEnd = days + 14`.
- **Thanh lý:** bán hết và thu tiền ngày dL, `dEnd = dL`. **Chết hết:** `dEnd` là ngày nguyên đầu tiên không còn con nào.
- **Tiền CrabShare chuyển cho người nuôi:** ngày 0 là tiền mua cua và đợt 1; đợt 2 khi `d ≥ days / 2` (`HoldingStartPolicy.ComputeMidCycleEligibleAt`), nếu lô có nhận đợt 2. Trả bù và thù lao vào `dEnd`.
- **Số dư cộng dồn từng bên:**
  - Cả lô: tiền bán − tiền mua cua − thức ăn − điện nước − công − khấu hao, và trừ chi phí vận hành của CrabShare vào `dEnd`.
  - Nhà đầu tư: `−capital` từ ngày 0, tới `dEnd` là kết quả của nhà đầu tư.
  - Người nuôi: tiền đã nhận − tiền đã chi.
- **Ràng buộc kiểm được:** tại `dEnd`, từng đồng bằng đúng kết quả mục 3.7 của lô đó, cho cả ba dòng.

Đơn giản hóa: quyết toán ngay khi bán xong con cuối. Tiền góp vốn vào trước ngày 0 không tính thêm ngày.

### 12.3 Trang

- 10.000 lô đầu của cùng số khởi đầu với trang "Một lô cua". Chọn xem: cả lô, người nuôi, nhà đầu tư.
- Hình chính: trục ngang là ngày, dải 50 và 90 trên 100 lô, 20 đường tiêu biểu, một đường đang chọn nổi lên, vạch ngày kéo được, cột phải là 20 kết quả cuối.
- Lô đang chọn: 100 ô, mỗi ô một con cua, đổi trạng thái theo ngày: đang nuôi, đã chết, chờ bán, đã bán. Kèm câu nói việc xảy ra trong ngày đó và tiền đã chi, đã thu.
- Nút chạy, nút chọn lô: thường gặp, tệ nhất, tốt nhất trong 20 lô, và bấm vào đường bất kỳ.
- Một câu rút ra cho từng bên: cả lô đã bỏ ra bao nhiêu vào ngày ngay trước khi thu được đồng đầu tiên; bao nhiêu lô người nuôi hụt tiền giữa vụ, và còn bao nhiêu nếu đợt đầu trả 80%; nhà đầu tư bị giữ vốn bao lâu.
- Người bật chế độ giảm chuyển động thì nút chạy nhảy theo ngày, không trượt.

### 12.4 Giá thật theo tháng

Trang "Giả định và nguồn" có hình các mức giá đã thu thập: trục ngang là tháng, mỗi chấm là một tỉnh trong một tháng, nền là khoảng thấp, thường gặp, cao đang dùng. Hình cho thấy số nhập có nằm đúng chỗ giá thật hay không, và chỗ nào chưa có số liệu.
