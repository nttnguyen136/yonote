# YONOTE · Nối prototype Penpot v1

Dùng mã màn và bảng bố cục trong [đặc tả](03-penpot-handoff-v1.md). Các nhãn ở cột sự kiện là hotspot Penpot. Dựng variant hoặc board đích cho mỗi hậu tố. Mô phỏng bước nhập, lưu, tải lại, tải file, trình duyệt và hết phiên qua các board có dữ liệu cố định. Bản HTML là bảng xem màn và biến thể. Luồng private tương tác dùng [wireframe A #13](13-private-notes-v1.html#A/unlock).

## Bộ dữ liệu

| Mã | Dữ liệu hiển thị |
| --- | --- |
| O-A | “Họp thứ Hai”, Markdown `# Việc cần làm\n\n- Chốt phạm vi sprint\n- Gửi bản xem trước`; ngày 02/12/2026, 09:10. Lần lỗi ghi thêm `- Kiểm tra bản tải xuống`. Tên file xuất `Họp thứ Hai.md`. |
| O-B | “Ý tưởng cuối tuần”, Markdown `# Phác thảo\n\nVẽ sơ đồ trước khi viết.`; ngày 01/12/2026, 17:30; đã pin. |
| C-A | “Sprint handoff”, Markdown `# Sprint handoff\n\nConfirm the review checklist.`; Cloud version 7. Bản sửa version 8 thêm `Share the draft after approval.`; dùng cùng nội dung ở pane đọc và public share. |
| C-B | “Diagram notes”, Markdown `# Diagrams\n\nUse the Mermaid flowchart.`; Cloud version 3. Kịch bản hết phiên có bản nháp trong cả C-A và C-B. |
| Import | `review.md` chứa `# Review\n\nCheck links and states.`; tập tin thử lỗi `review.png`. |
| Key/link | Key minh họa là `demo-key`, nhánh sai là `wrong-key`. Link hiển thị `https://yonote.example/share/AbCdEfGhIjKlMnOpQrStUvWxYz012345`. Dữ liệu dựng mẫu dùng miền dành cho ví dụ. |
| Diagram | Mermaid `flowchart LR\n  Draft --> Review\n  Review --> Done`; PlantUML `@startuml\nAlice -> Bob: Review\n@enduml`. Nhánh lỗi Mermaid dùng `flowchart LR\n  Draft --> [`, PlantUML bỏ `@enduml`. |

## Wireflow và tương tác

### Unlock và Offline Notes

Luồng chính: **U01 → O01.empty → O02.new → O02.saved → O03.ready → U01.exited → O01.list → O03.ready**. O-A được tạo trong luồng này. Bắt đầu với kho trống, sau đó dùng O-B để thử chọn ghi chú cũ.

| Màn / trạng thái | Sự kiện | Đích và phản hồi |
| --- | --- | --- |
| U01.ready/exited | Open private notes | O01.empty hoặc O01.list. Focus heading Notes. Unlock giấu mọi dữ liệu ghi chú. |
| U01.ready/exited | Open cloud notes | U02.ready, focus trường Access key. |
| O01.empty/list/search | New note | O02.new, Title có focus, Markdown trống, cấp note mới. Edit/Preview bị disable khi chưa chọn hoặc tạo. |
| O01.list/search | Tìm “họp”; tìm “không có”; Clear search | O01.list chỉ có O-A; O01.no-results; Clear search khôi phục danh sách và focus ô tìm. |
| O01.list | Chọn O-A | O03.ready, focus tiêu đề. Chọn O-B dùng nội dung của O-B. |
| O01/O02/O03 | Import Markdown hoặc Drop | File hợp lệ → O03 với nội dung import. File sai → giữ màn; báo “Choose a Markdown or text file.” và cho chọn lại. Xử lý lỗi ghi của note import như O04. |
| O02.new | Nhập bộ O-A → ghi | O02.saving → O02.saved. “Saved in this browser.” xuất hiện sau ghi thành công. Nếu có chỉnh sửa mới trong lúc ghi thì còn “Saving…” tới khi bản mới nhất được lưu. |
| O02.saved | Preview | O03.ready cùng note; Markdown được render. Ở 1280 pane preview đã hiện khi sửa; CTA Preview chuyển sang đọc toàn vùng. |
| O03.ready | Edit / Notes | O02.saved / O01.list. Chuyển tab giữ note hiện tại. Clip mẫu toolbar Heading/bold/code chèn Markdown tại caret; Preview phản ánh kết quả. |
| O02.saved | More → Pin/Unpin; Export Markdown; Delete | Pin đổi hàng và giữ màn; Export tải file và giữ màn; Delete mở xác nhận “Delete note?”. Cancel trả focus. Xóa thành công → O01 với danh sách còn lại hoặc empty. Nếu ghi xóa lỗi, giữ dữ liệu đã lưu có thể mở lại và hiển thị lỗi O04. |
| O03.ready | Reload; Exit | Reload khi đang active → O03 cùng nội dung. Exit thành công → U01.exited “Your saved notes are still in this browser.” Reload tại Unlock vẫn ở U01; Open private notes → O01.list. |
| O02.saved | Giả lập lỗi ghi và thêm dòng của O-A | O04.failed, giữ title/body và vị trí người dùng. Không hiện “Saved” khi bản mới nhất chưa lưu. |
| O04.failed | Exit; Retry còn lỗi; Export Markdown | Exit giữ nguyên bản nháp, focus cảnh báo. Retry → busy → lỗi, giữ bản nháp. Export bản nháp hiện tại → O04.exported; thông báo tải file, không đổi trạng thái lưu. |
| O04.failed/exported | Retry thành công; reload | Về đúng màn gốc với trạng thái Saved; reload khôi phục dữ liệu có dòng bổ sung. CTA Exit hoạt động nếu lưu cờ phiên thành công. |
| O04.exported | Exit with previous saved version → Confirm/Cancel | Confirm chỉ bỏ bản RAM sau khi ghi cờ phiên được. Nếu cờ vẫn không ghi được, giữ màn, hiển thị “Couldn’t exit safely. Retry or keep this tab open.” và cho Retry. Khi thoát thành công, Open private notes → O01.list → O03 với lần lưu thành công trước đó. Cancel giữ nháp, focus về CTA. |
| O01/O02/O03 | Live Diagram | D01 qua workspace switcher. Trở về bằng Offline Notes, giữ ghi chú và tab trước khi chuyển trong cùng phiên. |

### Cloud Notes và phiên

Luồng chính: **U01 → U02 → C01 → C02 → C03 → U01 qua Lock**. Token nằm trong RAM, thời hạn hiện hành 12 giờ theo Worker. Lock hoặc refresh kết thúc phiên phía trình duyệt. Hành vi giữ nháp bên dưới áp dụng khi người dùng đang ở phiên hiện tại; refresh xóa nội dung RAM.

| Màn / trạng thái | Sự kiện | Đích và phản hồi |
| --- | --- | --- |
| U02.ready | Show/Hide; Back to storage choices | Đổi che key và giữ focus; Back xóa key và về U01. Disable Submit khi trống. |
| U02.ready | Submit key đúng/sai hoặc mất mạng | U02.loading, rồi C01.loading khi xác thực được. Sai → U02.invalid, lỗi tại trường, cho nhập lại. Mất mạng → U02.network, giữ màn, Retry khi online. |
| C01.loading | Tải thành công hoặc lỗi | C01.list với C-A/C-B hoặc C01.empty. Lỗi mạng → C01.error với Retry; 401 → C04. Không hiển thị dữ liệu private trong bất kỳ biến thể nào. |
| C01.list/empty | Chọn C-A hoặc New note; Save/Auto-save | Chọn → C02.saved; New có busy, thành công → C02.new, lỗi → giữ C01 và báo lý do. Khi Auto-save Off, sau nhập → C02.unsaved; Save hoặc Ctrl/Cmd+S → C02.saving → C02.saved. Khi On, mô phỏng chuyển saving sau khoảng chờ 800 ms. |
| C02.unsaved | Preview hoặc Notes | C03 với bản xem trong RAM hoặc C01, giữ dấu “Unsaved changes”. Khi Auto-save On, xếp lưu bản mới nhất. Danh sách hỗ trợ tìm/pin như O01. |
| C02.saving | Lỗi mạng / xung đột version | C02.error hoặc C02.conflict. Retry lỗi mạng với bản sửa hiện tại. Xung đột → Export Markdown hoặc Reload cloud version có xác nhận bỏ bản sửa. Sau xác nhận tải version mới; lỗi khi tải giữ nháp và cho Retry. |
| C02 | More → Pin/Unpin, Export Markdown, Delete | Pin cập nhật trạng thái lưu; Export tải Markdown; Delete xác nhận rồi về C01, lỗi giữ C02. Xóa note đã share làm link hết hiệu lực. |
| C03 | Edit, Notes, Export Markdown, Share | C02, C01, tải file tại chỗ, S01. Preview cảnh báo khi bản RAM chưa lên Cloud. |
| C01/C02/C03/C05/S01 | Hết phiên (401) | C04.expired. Dừng thao tác Cloud; render cảnh báo, không còn token. Nếu có nháp, C04.drafts giữ bản RAM để xuất từng file, kể cả Local Preview. |
| C04 | Export Markdown; Enter access key again; Back | Export giữ màn và đánh dấu bản đã xuất. Enter key → U02; Back → U01. Còn bản chưa xuất → xác nhận bỏ hoặc hủy, giữ nháp nếu hủy. Xác thực lại chỉ tải bản Cloud đã lưu. |
| C01/C02/C03/C05 | Lock hoặc refresh | Lock khi sạch → U01. Lock khi còn nháp → Save and lock, Export Markdown, Discard changes hoặc Cancel. Save thành công mới Lock; lỗi giữ màn. Biến thể refresh Cloud minh họa U01 và phải xác thực lại. |
| C01/C02 | Import/Drop file hợp lệ | C05: nội dung đóng trong RAM. Import sai → lỗi tại nút và giữ màn. |
| C05 | Save as new note / Overwrite selected note / Close preview / Export Markdown | Hai nhánh lưu mô phỏng busy, xác nhận với Overwrite, thành công chọn note Cloud và đi C02/C03, lỗi giữ C05; 401 → C04.drafts. Close về nơi gọi; nếu chưa lưu thì hỏi trước khi bỏ. Export tải nội dung file tại chỗ. |

### Public Share

| Màn / trạng thái | Sự kiện | Đích và phản hồi |
| --- | --- | --- |
| C02/C03 → S01.loading | Share | Mở modal, focus heading. Nếu có bản chưa lưu thì flush phiên bản mới nhất trước khi cho tạo link. Nếu save lỗi/xung đột, hiện S01.error với “Back to note” để phục hồi. |
| S01.private | Create public link | S01.loading → S01.active. Lỗi giữ S01.private kèm Retry. |
| S01.active | Copy link | S01.copied báo “Link copied”. Nếu clipboard lỗi, chọn sẵn nội dung input, nhắc Ctrl/Cmd+C và giữ modal. |
| S01.active | Revoke link → Confirm hoặc Cancel | Confirm → busy → S01.private; lỗi giữ S01.active với Retry; Cancel giữ S01.active. Mở lại link cũ sau khi revoke → S02.unavailable. |
| S01 bất kỳ | Close / Escape | C02 hoặc C03 tương ứng, trả focus về Share. |
| S02.loading | Mở URL public trong tab mới | S02.ready hiển thị bản đã lưu mới nhất của C-A, không có Edit, Save, Share hay các ghi chú khác. Link sai/revoke → S02.unavailable cùng lời nhắn; mất mạng → S02.network và Retry cùng URL. |
| S02.ready/unavailable/network | Open YONOTE | U01 khi mở trong tab mới chưa có phiên. Theme đổi màu tại chỗ, Back theo lịch sử tab. |

### Live Diagram và PWA

| Màn / trạng thái | Sự kiện | Đích và phản hồi |
| --- | --- | --- |
| D01 | Chọn PlantUML hoặc Mermaid | D01 theo ngôn ngữ, giữ source của từng loại riêng. Chọn template → thay source sau khi xác nhận nếu bản hiện tại đã sửa. Render cục bộ. |
| D01 | More → Import file / Copy source / Download source / Reset source | File hợp lệ điền source và render, lỗi giữ source; chỉ báo copied khi thành công; Download xuất source đúng đuôi; Reset xác nhận, Cancel giữ nội dung. |
| D01 | Preview với source chuẩn, rỗng, lỗi | D02.loading → D02.ready, empty (“Add diagram source”) hoặc invalid. Trên desktop kết quả ở pane phải. Empty/invalid disable Export SVG, “Back to source” giữ source và focus editor. |
| D02.ready | Zoom in/out, Reset zoom, Pan, Copy SVG / Export SVG | Thao tác tại chỗ, zoom 25–400%, thêm pan bằng phím khi focus viewport; copy hoặc export thông báo kết quả. |
| D01/D02 | Lỗi ghi local / Exit | Dùng cảnh báo O04, xuất source hiện tại theo loại thay cho Markdown; nếu nhiều source thay đổi, cung cấp xuất từng source cần cứu. Giữ nguyên canvas/editor và áp dụng cùng quy tắc cờ phiên trước khi Exit. |
| W01.available/manual/installed | Install app; chấp nhận/hủy; mở bản cài | Mô phỏng prompt do trình duyệt quản lý, Cancel về màn gốc; cài xong → xác nhận và mở bản cài. Không có prompt thì nhánh hướng dẫn menu trình duyệt nếu hỗ trợ; dùng browser thông thường nếu không. |
| W02.cached | Mở/reload offline | Shell đã cache → U01 offline hoặc quay lại workspace đang active. Tạo/chỉnh Offline Note và thử cả hai diagram ngoại tuyến; Cloud/Public Share hiện yêu cầu kết nối. |
| W02.uncached | Reload khi chưa cache | Thông báo ngoại tuyến của trình duyệt. Kết nối lại rồi mở YONOTE lần đầu, đợi shell sẵn sàng, sau đó thử W02.cached. |

## Nghiệm thu #3

1. Mở export tại U01 và so với lựa chọn A đã duyệt. Dùng bộ O-A đi qua bản #13 để kiểm chứng luồng tương tác; đối chiếu các mã U01 → O01 → O02 → O03 → U01 → O01 → O03 trong export.
2. Từ O02 mở O04 trên export, xem failed/exported và đối chiếu các nhánh Retry, Export và Exit với bảng. Kiểm tra thứ tự hành động, việc giữ nháp và nội dung tải về trong #13.
3. Kiểm tra U02, C01–C05, S01–S02, D01–D02, W01–W02 theo bảng. Đối chiếu trạng thái có liên quan tại 390/768/1280, light/dark và focus. Đích Penpot sẽ được kiểm trên file của #12.
4. Ghi quyết định còn mở theo mã màn trong [biên bản duyệt](03-penpot-handoff-v1.md#biên-bản-duyệt), sau đó ghi người duyệt, ngày, phiên bản và export được duyệt. Chủ sản phẩm cần phê duyệt trước khi đóng #3 và chuyển #4.

## Kết quả kiểm tra của Codex · 2026-12-02

- Chromium đọc đúng nội dung của export qua URL thử nghiệm cục bộ, vì chính sách trình duyệt Cloud chặn `file://`. Export gồm một HTML tự chứa. Đã kiểm 17 mã, 66 trạng thái, tổng cộng 396 tổ hợp màn/trạng thái/khổ/theme. Các board render đúng chiều rộng và không tràn ngang bên trong board. Đã thử deep link, chọn biến thể bằng bàn phím, focus hiển thị, Share chỉ đọc, và in PDF khổ 1280. Không phát sinh tài nguyên phụ trong export.
- Kiểm tra tương phản các cặp chữ/màu nền chính đạt từ 5,05:1 và các cặp viền hoặc focus được lấy mẫu đạt từ 4,24:1.
- Chạy lại phương án A tại 390 px với bộ O-A. Đã kiểm tạo, sửa, Preview, reload, Exit và mở từ danh sách. Đã so nội dung tệp Markdown tải xuống với bản nháp, thử Retry khi storage còn lỗi rồi khi phục hồi, và kiểm nhánh mở lại bản đã lưu trước đó sau khi xuất nháp. Không phát sinh yêu cầu API.
- Các kết quả trên áp dụng cho export thiết kế và wireframe #13. Kết quả tương tác của Cloud, Public Share, Live Diagram và PWA sẽ được kiểm trên prototype Penpot ở #12/#14.

## Hình tham chiếu cho các trạng thái lưu

Ở C02.saving, nút Saving… bị khóa cho đến khi có kết quả. Với C05.saving, cả hai thao tác ghi vào Cloud đều bị khóa. Export Markdown vẫn dùng được để giữ một bản cục bộ.

| C02 · Lưu ghi chú | C05 · Lưu Markdown đã nhập |
| --- | --- |
| ![Nút Saving bị khóa trong Cloud Edit](review-images/03-saving-c02.png) | ![Save as new note và Overwrite selected note bị khóa](review-images/03-saving-c05.png) |
