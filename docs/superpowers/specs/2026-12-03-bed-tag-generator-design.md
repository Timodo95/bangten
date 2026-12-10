# Design: Phần mềm tạo & in bảng tên giường quân đội và tem kệ giáp 595

**Ngày:** 2026-12-03
**Quy mô:** Dự án ứng dụng web chạy nội bộ trên máy (nhỏ, độc lập, không cần backend)

---

## 1. Mục tiêu & Lý do (Intent & Why)

Hiện tại người dùng tạo bảng tên dán giường bằng cách copy-paste thủ công từng người trên Word cho danh sách 20–50+ người (ví dụ 2 trung đội, 47 người). Việc này lặp đi lặp lại nhiều lần, tốn thời gian, dễ sai sót và khó căn chỉnh đồng loạt.

Phần mềm cho phép nạp danh sách một lần từ Excel, tự động dàn nhiều tem lên khổ A4 để tiết kiệm giấy, xem trước đúng tỷ lệ thật để kiểm tra/duyệt, tùy chỉnh nhanh bố cục và bấm in (hoặc lưu PDF) ngay.

### Mục tiêu (Goals)
- Nạp danh sách từ file Excel (`.xlsx`, `.xls`, `.csv`) hoặc dán trực tiếp từ Excel, kèm bảng xem/sửa nhanh từng dòng trước khi in.
- Tự động sinh tem theo 2 chế độ với bộ thông số riêng biệt:
  1. **Tem giường (mặc định):** 2 dòng — `HỌ TÊN IN HOA` + `Tiểu đội`, khung viền kép đen (ngoài dày, trong mảnh) giống mẫu đơn vị đang dùng, mặc định chia đều **3 cột × 5 hàng (15 tem/tờ A4 dọc)**.
  2. **Tem dán kệ giáp 595:** Chỉ in 1 dòng `HỌ TÊN IN HOA` với cùng kiểu khung viền kép đen, mặc định theo **kích thước vật lý cố định `5cm × 3cm` hoặc `6cm × 3cm`** (tự xếp tối đa số tem vừa tờ A4 để tiết kiệm giấy).
- Xem trước trực quan từng trang A4 đúng kích thước thật để rà soát, chọn lọc người cần in và tùy chỉnh thông số.
- In trực tiếp ra máy in hoặc lưu thành PDF chuẩn khổ A4, không bị xô lệch khung hay rớt trang giữa tem.

### Không làm (Non-Goals)
- Không xuất ngược ra file Word `.docx`.
- Không làm tem nhãn đồ dùng/vật tư cá nhân (ba lô, ca, bát...) — đã bỏ theo quyết định người dùng.
- Không xử lý tách riêng 2 cột `Họ` / `Tên` hay ô gộp (merge cell) phức tạp vì file Excel thực tế của đơn vị để chung 1 cột `Họ và tên` và ghi lặp lại `Đơn vị` / `Tiểu đội` theo từng người.
- Không cần máy chủ, đăng nhập, tài khoản hay lưu trữ đám mây; chạy hoàn toàn trên máy cá nhân không cần Internet.

### Điều cần tránh (Anti-Goals)
- Lỗi font tiếng Việt mất dấu hoặc ra ký tự lạ khi dùng bảng mã TCVN3 (`.VnHelvetInsH`) so với Unicode.
- Tên quá dài bị xuống 2 dòng hoặc tràn ra ngoài khung tem khi in.
- Bị cắt đôi một khung tem qua hai trang A4 khi in.

---

## 2. Các phương án đã cân nhắc (Approaches)

1. **Hướng 1 — Ứng dụng Web chạy trực tiếp trên trình duyệt máy tính (Đã chọn):**
   - Giao diện mở trên Chrome/Edge, chạy hoàn toàn phía client (offline), đọc Excel trực tiếp, xem trước khổ A4 và in/lưu PDF qua CSS `@page`.
   - *Đánh đổi:* Dàn trang A4 và đường viền chuẩn từng milimet, nhẹ, không cần Word; đổi lại file xuất ra để in là bản in/PDF chứ không tạo file `.docx`.
2. **Hướng 2 — Giống Hướng 1 + thêm nút xuất file Word (`.docx`):**
   - Tiện nếu cần mở Word sửa lại, nhưng tăng độ phức tạp sinh `.docx` và vẫn có rủi ro lệch dòng khi mở trên máy thiếu font.
3. **Hướng 3 — Phần mềm Desktop `.exe` (Electron/Native):**
   - Đóng gói nặng máy, chậm phát triển mà khả năng dựng trang in A4 không linh hoạt bằng trình duyệt.

**Lý do chọn Hướng 1:** Người dùng muốn thoát khỏi việc thao tác trên Word và cần bản in A4 chuẩn xác, gọn nhẹ, dễ tùy chỉnh và duyệt ngay trước khi in.

---

## 3. Quy cách mẫu tem tham chiếu (Từ ảnh mẫu đơn vị)

- **Khổ trang mẫu:** A4 dọc (`210mm × 297mm`), xếp **3 cột × 5 hàng = 15 tem/tờ** (có khoảng hở nhỏ giữa các tem để dễ cắt).
- **Khung viền:** Viền kép màu đen — nét ngoài dày, khoảng trắng mảnh ở giữa, nét trong mảnh (kiểu double border truyền thống trong Word).
- **Nội dung căn giữa ngang & dọc trong ô:**
  - **Dòng 1 (Tên):** Chữ IN HOA toàn bộ, font mẫu `.VnHelvetInsH` cỡ `18pt` (dáng chữ đậm, hẹp ngang để tên dài vẫn nằm 1 dòng).
  - **Dòng 2 (Tiểu đội):** Font `Calibri` cỡ `14pt`, chữ thường (ví dụ: `Tiểu đội 1`).
- **Tem kệ giáp 595:** Dùng cùng khung viền kép đen và căn giữa chỉ 1 dòng **Tên IN HOA**; kích thước mặc định `50mm × 30mm` (`5cm × 3cm`) hoặc chọn nhanh `60mm × 30mm` (`6cm × 3cm`).

---

## 4. Ràng buộc kỹ thuật (Constraints)

- **Chạy offline 100%:** Toàn bộ thư viện đọc Excel (như `xlsx`/SheetJS) và font chữ dự phòng phải được đóng gói cục bộ trong ứng dụng, không phụ thuộc CDN hay mạng Internet lúc sử dụng.
- **Chuẩn khổ giấy A4 vật lý:** Khổ trang in cố định theo hệ mét (`210mm × 297mm` dọc hoặc `297mm × 210mm` ngang) với `@media print` ẩn toàn bộ thanh điều khiển UI, chỉ in phần trang A4.
- **Xử lý song song font `.VnHelvetInsH` và Unicode:**
  - Vì `.VnHelvetInsH` là font bảng mã TCVN3 cũ (đưa chuỗi Unicode thẳng vào sẽ lỗi dấu, hoặc nếu máy không cài sẵn font sẽ mất dáng chữ), ứng dụng cần:
    - Mặc định dùng một **font Unicode nét dày hẹp tương đương** được đóng gói sẵn (ví dụ `Oswald` / `Roboto Condensed` Bold) để đảm bảo hiển thị & in tiếng Việt chuẩn trên mọi máy.
    - Có tùy chọn chuyển sang **`.VnHelvetInsH` (TCVN3)** cho máy có cài sẵn font này — khi bật tùy chọn này, phần mềm tự động chuyển đổi chuỗi Unicode sang mã TCVN3 trước khi hiển thị/in.

---

## 5. Thiết kế chi tiết các phần (What Was Decided)

### 5.1. Luồng sử dụng chính (3 bước trên 1 màn hình)
Giao diện chia 2 vùng rõ ràng:

- **Cột trái — Nhập liệu & Tùy chỉnh:**
  1. **Nạp danh sách Excel:**
     - Kéo thả / chọn file `.xlsx`, `.xls`, `.csv`, hoặc dán (paste) trực tiếp bảng copy từ Excel.
     - Hỗ trợ chọn **Sheet** (nếu file có nhiều sheet) và chọn **Dòng tiêu đề** (vì danh sách đơn vị thường có vài dòng tiêu đề chung phía trên bảng).
     - Ánh xạ cột phẳng (mỗi người 1 dòng): `Họ và tên` (1 cột gộp), `Tiểu đội`, `Đơn vị`, `Chức vụ` (tự nhận diện theo tên cột và cho chỉnh lại bằng dropdown nếu tên cột khác).
     - Bảng danh sách gọn: tích chọn/bỏ chọn người cần in, lọc nhanh theo `Tiểu đội`/`Đơn vị`, sửa chữ trực tiếp trong ô, thêm/xóa dòng nhanh.
  2. **Chế độ & Tùy chỉnh tem (mỗi chế độ lưu cấu hình riêng):**
     - **Loại tem:** `Tem giường (2 dòng)` | `Tem kệ giáp 595 (chỉ Tên)`.
     - **Cách chia kích thước trên tờ A4:** Hỗ trợ chuyển đổi giữa 2 kiểu (mặc định theo từng loại tem):
       - *Chia đều theo lưới (`Số cột × Số hàng`):* Mặc định cho `Tem giường` là `3 × 5` (15 tem/tờ A4 dọc). Kích thước ô tự tính theo vùng in A4 trừ lề & khoảng hở.
       - *Kích thước cố định (`Rộng × Cao` theo mm):* Mặc định cho `Tem kệ giáp 595`, có nút chọn nhanh **`5 × 3 cm`** (`50×30mm`) và **`6 × 3 cm`** (`60×30mm`) hoặc tự nhập mm; phần mềm tự tính số cột × số hàng tối đa vừa khít tờ A4 theo lề hiện tại.
     - **Thông tin hiển thị (`Tem giường`):** Mặc định bật `Họ tên` + `Tiểu đội`; có checkbox bật/tắt thêm `Chức vụ`, `Đơn vị`.
       - *[Quyết định đề xuất]* Khi bật thêm `Chức vụ` và/hoặc `Đơn vị`, vẫn giữ Dòng 1 là `HỌ TÊN` và Dòng 2 là `Tiểu đội`, các thông tin bật thêm gom gọn thành **Dòng 3 cỡ chữ nhỏ hơn** (ví dụ `11pt`, ghép bằng `•` hoặc `-`) kèm tự co dọc nhẹ để không bị tràn chiều cao khung `3 × 5`.
     - **Trang in, viền & ô trống dự phòng:**
       - Hướng giấy (`Dọc` mặc định / `Ngang`), lề trang (mm), khoảng cách giữa các tem (mm), độ dày viền kép hoặc đường cắt nét đứt mờ.
       - *[Quyết định đề xuất]* Mặc định chỉ in đúng số người đang chọn (`0` ô trống), kèm ô nhập **`Thêm ô trống dự phòng`** (nhập số lượng hoặc bấm nút nhanh `Bù đủ trang cuối`) để in thêm khung trắng có viền dự phòng giống trang cuối trong ảnh mẫu của đơn vị.
     - **Chữ & Tự co tên dài:**
       - Chọn font & cỡ chữ riêng cho Dòng Tên (mặc định `18pt` cho tem giường, *[Quyết định đề xuất]* `14pt` cho tem kệ 595 `5×3 cm`) và Dòng phụ (`Calibri`, `14pt`).
       - Tùy chọn **Tự thu nhỏ cỡ chữ khi tên dài** để giữ tên luôn nằm gọn trên 1 dòng trong khung.

- **Vùng phải — Xem trước & Duyệt bản in A4:**
  - Hiển thị từng trang A4 nối tiếp nhau đúng tỷ lệ thật (có thu phóng zoom, thanh tóm tắt nhanh: `Đang chọn 47 người • 3×5 tem/tờ → 4 tờ A4`).
  - Cho phép sửa nhanh trực tiếp hoặc thấy thay đổi tức thì khi đổi tùy chọn bên trái.
  - Nút **In / Lưu PDF** gọi hộp thoại in chuẩn của trình duyệt.

### 5.2. Lưu trữ cài đặt
- *[Quyết định đề xuất]* Tự động lưu cấu hình tùy chỉnh riêng cho từng chế độ (`Tem giường` và `Tem kệ giáp 595`) vào `localStorage` của trình duyệt, kèm nút "Khôi phục mặc định".

---

## 6. Phần để người xây dựng tự quyết định (Left to the Builder)

- Ngăn xếp công nghệ frontend cụ thể (ví dụ Vite + React hoặc Vanilla JS/TS) miễn là gọn nhẹ, chạy offline 100% trên Windows (kèm file `.bat` hoặc build tĩnh dễ mở bằng 1 click).
- Bảng ánh xạ chuyển đổi tiếng Việt `Unicode → TCVN3` phục vụ chế độ font `.VnHelvetInsH`.
- Thuật toán đo độ rộng chữ và tự giảm cỡ chữ theo bước để tên dài vừa khít 1 dòng trong kích thước ô hiện tại (cả ở kích thước lưới `3×5` lẫn `5×3 cm`).
- Chi tiết bố cục UI tiếng Việt trực quan, thao tác nạp Excel → duyệt → in nhanh gọn.
