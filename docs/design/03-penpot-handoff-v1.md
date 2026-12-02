# YONOTE · Bàn giao thiết kế Penpot v1

**Bản đã duyệt · v1 · 2026-12-02 · Issue #3.**

| Thành phần | Tài liệu |
| --- | --- |
| Đầu vào đã duyệt | [Biên bản #13](13-private-notes-v1.md) · [Wireframe A v1 lúc duyệt](https://github.com/nttnguyen136/yonote/blob/56c43abb45a453000fb793d882bbbe097bd899e7/docs/design/13-private-notes-v1.html), SHA-256 `f1b3443087cd8a48989550bbd73198e502f3fcb51f33bb451e2fb24b5b6cdfc6`. [Bản chạy sau hiệu chỉnh](13-private-notes-v1.html#A/unlock) |
| Danh mục và đặc tả UI | [Tài liệu này](03-penpot-handoff-v1.md) |
| Dây nối và dữ liệu mẫu | [Kịch bản prototype](03-prototype-v1.md) |
| Bản export mở độc lập | [Mockup private và wireframe các luồng còn lại](03-boards-v1.html#U01/light/390). Tải HTML, mở trong trình duyệt, chọn mã màn, theme và khổ. URL hash xác định đúng board. Có thể in board đang chọn hoặc lưu PDF từ trình duyệt. |
| Nguồn brand | [nttng v0.3.0 · brand/spec.json](https://github.com/nttnguyen136/nttng/blob/9c87af4dcccb2f9a7da0c69ee958cd19e829a72c/brand/spec.json) · [README v0.3](https://github.com/nttnguyen136/nttng/blob/9c87af4dcccb2f9a7da0c69ee958cd19e829a72c/README.md) |
| Nguồn đối chiếu hành vi | YONOTE `389a5482de3af3e7a049f96bf2de315263a24a2f` · [App](../../src/App.tsx) · [Worker](../../worker/index.ts) · [đăng ký PWA](../../src/main.tsx) |
| Logo và file Penpot | Logo B · Ngòi bút đã duyệt ngày 02/12/2026. Chủ sở hữu nttng đã cho phép dùng khung v0.3 trong YONOTE. [Hướng dẫn chọn biến thể](04-logo-v0.1/README.md) và [bộ SVG, favicon, Apple, PWA](04-logo-v0.1/pen/). #12 dựng board, nối prototype và ghi URL board vào bảng đối chiếu. |

## Danh mục màn hình và thứ tự nội dung

Mã giữ ổn định trong tên board Penpot. Dùng tên dạng `O02 · Offline Edit · 390 · Light`. Thêm tên trạng thái sau theme nếu là biến thể. Các link trong bảng trỏ vào export v1.

| Mã | Tác vụ và thứ tự hiển thị | Điểm vào | Quay lại hoặc đi tiếp |
| --- | --- | --- | --- |
| [U01](03-boards-v1.html#U01) Unlock | YONOTE, Theme/Install; “Choose where to save”; hai thẻ “This browser” rồi “Cloud workspace”; CTA tương ứng “Open private notes”, “Open cloud notes”. Thông báo Exit nằm dưới tiêu đề. | Mở app, Exit, Lock, refresh Cloud, Open YONOTE | Private → O01; Cloud → U02; Install → W01 |
| [U02](03-boards-v1.html#U02) Cloud access | “Back to storage choices”; “Cloud workspace”; trường “Access key”, Show/Hide, lỗi tại trường hoặc lỗi kết nối, “Open cloud notes”. | U01 hoặc C04 | Back → U01; hợp lệ và tải xong → C01 |
| [O01](03-boards-v1.html#O01) Offline Notes | Thanh workspace, nơi lưu, Notes/Edit/Preview; “Notes”, “New note”, “Import Markdown”, tìm theo tiêu đề/nội dung, danh sách có tiêu đề và dòng đầu. Pin hoặc thời gian đứng sau nội dung. | U01 qua lựa chọn A, tab Notes, quay lại từ Diagram | New → O02; chọn ghi chú hoặc import thành công → O03; Exit → U01; Live Diagram → D01 |
| [O02](03-boards-v1.html#O02) Offline Edit | Thanh workspace và trạng thái lưu; “Edit”, Title và Markdown; công cụ Markdown; Preview, Pin/Unpin, Export Markdown, Delete. Nhóm thao tác phụ vào More trên mobile. | New từ O01, Edit từ O01/O03 khi có ghi chú | Preview → O03; Notes → O01; lỗi ghi → O04 giữ nguyên màn dưới |
| [O03](03-boards-v1.html#O03) Offline Preview | Thanh workspace, trạng thái lưu; tiêu đề tài liệu, thời gian nếu có, nội dung Markdown; Edit và Export Markdown. | O01 chọn/import, O02 Preview, refresh khi đang đọc | Edit → O02; Notes → O01; Exit → U01 hoặc O04 |
| [O04](03-boards-v1.html#O04) Offline write recovery | Cảnh báo sát trạng thái lưu; “Couldn’t save in this browser.”; “Retry”, “Export Markdown”; sau khi xuất mới có “Exit with previous saved version”. Dùng cùng vùng cảnh báo trên Diagram. | Ghi hoặc lưu trạng thái Exit thất bại | Retry thành công → màn gốc; nếu đang yêu cầu Exit thì bấm Exit lại. Export giữ bản nháp trên màn; Exit được xác nhận → U01 |
| [C01](03-boards-v1.html#C01) Cloud Notes | “Cloud notes”; phiên và trạng thái tải; Notes, New note, Import Markdown, tìm kiếm và danh sách. Cùng hàng danh sách như O01. | U02, quay lại từ C02/C03/C05 | Chọn hoặc tạo → C02; Import → C05; Lock → U01; 401 → C04 |
| [C02](03-boards-v1.html#C02) Cloud Edit | Title/Markdown và nhóm Save, Auto-save, trạng thái; Preview, Pin, Export Markdown, Delete, Share. Lỗi lưu nằm cạnh Save. | C01 chọn/tạo, C03 Edit, C05 lưu/ghi đè | Notes → C01; Preview → C03; Share → S01; Lock → U01; 401 → C04 |
| [C03](03-boards-v1.html#C03) Cloud Preview | Tiêu đề, thời gian, Markdown, “View only”, Edit, Export Markdown, Share. Dùng cùng kiểu bài đọc với O03. | C02 Preview | Edit → C02; Notes → C01; Share → S01; Lock → U01; 401 → C04 |
| [C04](03-boards-v1.html#C04) Cloud session ended | “Session expired”; nếu có bản nháp, hiển thị số bản cần cứu và Export Markdown theo từng bản; “Enter access key again”; “Back to storage choices”. | 401 khi tải/lưu/thao tác share | Export giữ cảnh báo; tiếp tục → U02 hoặc U01, có xác nhận nếu còn nháp chưa xuất |
| [C05](03-boards-v1.html#C05) Local Markdown Preview | “Local Markdown preview”; “Not saved to cloud”; tiêu đề/tài liệu đọc; “Save as new note”, “Overwrite selected note” nếu có đích, Export Markdown, Close preview. | Import/drag-drop trong Cloud | New/Overwrite → C02/C03 theo chế độ xem; Close → màn trước; lỗi → giữ C05 |
| [S01](03-boards-v1.html#S01) Quản lý share | Dialog “Share [title]”; giải thích ai có link đều đọc bản đã lưu mới nhất; riêng tư → Create public link; đã bật → Public link/Copy link/Revoke link. | Share từ C02 hoặc C03 | Close/Escape → nút Share gốc; Revoke xác nhận rồi trở lại riêng tư; mở link ở tab riêng → S02 |
| [S02](03-boards-v1.html#S02) Public Share | “Read-only shared note”; tiêu đề, thời gian cập nhật và bài đọc; Theme, “Open YONOTE”. Khung lỗi chung cho link sai/đã thu hồi, nhánh Retry cho mạng. | `/share/:shareId` ở tab khác hoặc URL trực tiếp | Open YONOTE → U01 ở phiên mới; Back của trình duyệt dùng lịch sử tab |
| [D01](03-boards-v1.html#D01) Diagram Source | Workspace switcher; PlantUML/Mermaid; tên file, template, Source; More (Import file, Copy source, Download source, Reset source); Preview. | O01/O02/O03 chọn Live Diagram | Preview → D02; Offline Notes → màn ghi chú trước đó hoặc O01; Exit → U01/O04 |
| [D02](03-boards-v1.html#D02) Diagram Preview | Tên ngôn ngữ và trạng thái render, viewport, Zoom out/in, Reset zoom, Copy SVG nếu hỗ trợ, Export SVG. Khi sai cú pháp, “Back to source” đứng cùng thông báo. | D01 chọn Preview, hoặc pane phải desktop | Source → D01; Offline Notes → màn trước hoặc O01; Exit → U01/O04 |
| [W01](03-boards-v1.html#W01) PWA Install | Install app trong vùng tiện ích; prompt tùy trình duyệt. Hiện hướng dẫn menu trình duyệt khi cần, hoặc “App installed” sau khi có tín hiệu cài đặt. | Install từ Unlock hoặc workspace có hỗ trợ | Install/Cancel → màn gọi; Open app → W02 sau khi mở bản cài |
| [W02](03-boards-v1.html#W02) PWA Offline Launch | Shell được mở ngoại tuyến; “Offline”, Open private notes, thông báo Cloud cần mạng. Khi shell chưa có, mô phỏng thông báo kết nối lại của trình duyệt. | Launch/reload bản cài khi mất mạng | Private → O01, hoặc khôi phục màn offline đang hoạt động; kết nối lại → U01/U02 |

**Đối chiếu #13 A.** `A/unlock` → U01; chọn Cloud → U02; `A/notes` → O01; `A/edit` → O02; `A/preview` → O03; vùng `failure` → O04; Exit → U01 có thông báo. Mở mới sau Exit đi qua danh sách. Refresh khi workspace còn hoạt động khôi phục note và chế độ đọc/sửa. [Bản v1 đã duyệt](13-private-notes-v1.html#A/unlock)

## Style Penpot

| Token | Light | Dark | Dùng cho |
| --- | --- | --- | --- |
| Canvas | `#EFF1F5` | `#0E1016` | Nền app, từ palette v0.3 |
| Surface | `#FFFFFF` | `#191E29` | Panel, thẻ, dialog; bổ sung cho YONOTE |
| Ink | `#0E1016` | `#E6EAF2` | Nội dung, từ palette v0.3 |
| Muted | `#596478` | `#ABB6C9` | Mô tả, metadata |
| Control border | `#596478` | `#748198` | Viền ô nhập, nút phụ, đường phân cách tương tác |
| Divider | `#D8DEE7` | `#333D50` | Phân cách trang trí |
| Action / on action | `#087369` / `#FFFFFF` | `#2DD4BF` / `#0E1016` | CTA và focus; teal studio v0.3 dùng cho UI v1 |
| Selected | `#D9F1ED` | `#173A39` | Tab và hàng đang chọn, kèm chữ/dấu hiệu |
| Success | `#146345` | `#8DE7B7` | Ghi thành công |
| Warning | `#805000` | `#F7CB7E` | Mất mạng, phiên kết thúc, xung đột |
| Error | `#A22343` | `#FF9BB2` | Ghi lỗi, lỗi form, Delete/Revoke |

- **Chữ.** Inter cho UI và nội dung đọc. Heading chính 28/34 px ở 390 và 32/40 px ở 768+, heading khu vực 20/28, thân bài 16/24, label 14/20 weight 600, metadata 12/18. JetBrains Mono 14/22 cho Markdown source, code và tên ngôn ngữ; dùng fallback hệ thống khi máy mở export thiếu font. Wordmark chữ “YONOTE” Inter 16/24 weight 700 là chỗ đặt tài sản #4. Chưa dùng icon concept Notes của brand.
- **Khoảng cách.** Thang 4, 8, 12, 16, 24, 32, 48 px. Thẻ và panel bo 12 px, control bo 8 px; viền 1 px. Vùng nhấn tối thiểu 44 × 44 px. Bài đọc giới hạn 72 ký tự mỗi dòng, code/table dài cuộn trong vùng nội dung. Phủ dialog bằng scrim `#0E1016` ở 60%, giữ footer thao tác trong dialog khi nội dung cuộn.
- **Nút và điều hướng.** Primary cho hành động tiếp theo trong panel; secondary có viền; ghost ưu tiên Back, Close, Theme; destructive đỏ đi cùng nhãn và xác nhận. Biến thể default, hover, pressed, focus, disabled, busy. Busy đổi nhãn sang động từ đang diễn ra và chặn bấm lặp. Workspace switcher thể hiện Offline Notes/Live Diagram; nav cấp hai là Notes/Edit/Preview hoặc Source/Preview. Tab hiện tại dùng chữ đậm, nền selected và chỉ dấu. Control chỉ có icon cần nhãn truy cập và tooltip. Dùng nhãn tiếng Anh trong board theo ứng dụng.
- **Form và danh sách.** Label tồn tại khi đã nhập. Lỗi dưới trường, gắn với input; giữ dữ liệu khi retry. Hàng note có title, snippet, pin và thời gian (nếu có); hàng được chọn có chỉ dấu ngoài màu. “No notes yet” → New note/Import Markdown; “No matching notes” → Clear search. Đánh dấu pin bằng chữ hoặc tooltip. Menu More chứa thao tác phụ, Esc đóng và trả focus.
- **Trạng thái.** Status thông báo qua vùng live polite, lỗi qua alert; lỗi có lý do và hành động ngay cạnh ngữ cảnh. Loading giữ chỗ đúng kích thước và đặt `aria-busy` trên vùng đang tải. Phục hồi giữ source/draft trên màn, hạn chế tự chuyển tab. Cảnh báo phá hủy hoặc bỏ nháp dùng xác nhận, mặc định focus vào Cancel. Có thể chuyển qua mọi thao tác bằng bàn phím. Focus ring 2 px, offset 2 px; kiểm tương phản chữ thường ≥ 4.5:1 và biên control/focus ≥ 3:1. Dialog giữ focus bên trong rồi trả về điểm mở. Bỏ chuyển động không cần thiết khi reduced motion.

## Responsive

| Khổ | Thiết kế |
| --- | --- |
| **390** (dưới 600 px) | Lề 16 px, gap 12 px. Unlock xếp thẻ; thanh ứng dụng có 2 hàng khi cần, tab nằm ngay dưới tên mode/nơi lưu. Notes, Edit và Preview chiếm một pane; thao tác phụ trong More. Diagram chuyển Source/Preview. Dialog/sheet rời mép 16 px, thao tác có thể xuống dòng. PWA mô phỏng prompt dưới màn hoặc phủ theo trình duyệt. |
| **768** (600–1023 px) | Lề 24 px, gap 16 px. Unlock hai thẻ; Notes rail 240 px cạnh một pane active. Ở 600–719 px hoặc khi phóng lớn khiến pane quá hẹp, ưu tiên một pane. Diagram giữ Source/Preview để bảo toàn không gian canvas. Dialog rộng tối đa 520 px. |
| **1280** (từ 1024 px) | Lề 32 px, gap 24 px; Notes rail khoảng 264 px, editor/preview chia khoảng 52/48 với resize khi cả hai pane đủ rộng; nếu thiếu chỗ dùng một pane chính. Preview đọc chiếm toàn bộ vùng bên cạnh rail. Diagram chia source/canvas khoảng 45/55. Unlock dùng bề rộng nội dung tối đa 960 px; public share giới hạn độ dài dòng. |

## Quyết định trong v1

| Quyết định | Nội dung đã duyệt |
| --- | --- |
| Màu UI | Dùng teal studio cho CTA/focus trong hai theme; cặp màu và hình logo thuộc #4. |
| Cloud khi hết phiên | Ưu tiên bảo toàn các bản nháp trong RAM để xuất trước khi nhập key lại. Refresh xóa RAM. Quy tắc áp dụng cho tất cả ghi chú Cloud đang bẩn và Local Preview có nội dung. |
| Lưu xung đột | Giữ bản sửa tại chỗ để xuất; “Reload cloud version” đòi xác nhận trước khi lấy bản máy chủ. |
| PWA | Hiển thị hướng dẫn cài thủ công, trạng thái chưa cache và nhãn mất mạng theo trình duyệt. |
| Thoát khi lưu lỗi | Sau khi xuất bản nháp, chỉ thoát khi ghi được cờ phiên. Nếu ghi vẫn lỗi, giữ màn để thử lại. Kiểm chứng nhánh này trên prototype ở #12/#14. |

## Biên bản duyệt

| Biên bản | Giá trị |
| --- | --- |
| Người duyệt / ngày / phản hồi | Chủ sản phẩm · 2026-12-02 · “Duyệt” |
| Phiên bản được duyệt | Đặc tả, kịch bản và mockup tham chiếu Penpot v1 trong bảng thành phần ở đầu tài liệu |
| SHA-256 · [03-boards-v1.html lúc duyệt](https://github.com/nttnguyen136/yonote/blob/56c43abb45a453000fb793d882bbbe097bd899e7/docs/design/03-boards-v1.html) | `ca591c9498becfd214bee7277ddd5796d737accf76c93c7c873ba0b47d678d0e` |
| SHA-256 · [03-prototype-v1.md lúc duyệt](https://github.com/nttnguyen136/yonote/blob/56c43abb45a453000fb793d882bbbe097bd899e7/docs/design/03-prototype-v1.md) | `5d7e5b575ef8173b826c4a6aae71f49bd7c7159b2160fe0f3dc98992390959c8` |
| Xác minh | Xem phần kiểm chứng trong [kịch bản prototype](03-prototype-v1.md). |

## Bản bàn giao sau rà soát

Danh sách, editor và Live preview ở O02.new và C02.new cùng hiển thị một ghi chú trống. Ở O01.list và C01.list, chọn một ghi chú hoặc tạo mới trước khi dùng Edit/Preview. [Kết quả kiểm tra và ảnh đối chiếu](review-13-03-04.md)

![O02.new desktop với ghi chú mới được chọn, Title trống và Preview trống](review-images/03-new-o02.png)

| Tệp hiện tại | SHA-256 |
| --- | --- |
| [13-private-notes-v1.html](13-private-notes-v1.html) | `cd4185aedf37c77895a7400c299f5090399b14e16f5a2e5112961c74808130fd` |
| [03-boards-v1.html](03-boards-v1.html) | `b3ab45d75b635e3724d830c995bfc1a4fb236d81600624e885086f01a808bcba` |
| [03-prototype-v1.md](03-prototype-v1.md) | `9d98ef02c602f8d79d50bcbb6c6aa4562e39c18166955cec96c62833199e66fa` |
