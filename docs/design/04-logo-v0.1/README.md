# YONOTE · Duyệt dấu v0.1

[Bảng thử header, tab và họ nttng](index.html) mở trực tiếp từ thư mục này. Giữ các thư mục ảnh bên cạnh HTML khi sao chép.

| Biên bản #4 | Ghi nhận |
| --- | --- |
| Ngày lập · người thiết kế | 02/12/2026 · Codex |
| Người duyệt | Chủ sản phẩm · 02/12/2026 |
| Quyết định | Chọn hình lõi **B · Ngòi bút**. [SVG đơn sắc của phương án B](pen/mark-mono.svg). Chủ sản phẩm đã duyệt tím #6940A3 trên nền sáng và #C4A4FF trên nền tối. |
| Nguồn khung và ba mẫu đối chứng | [nttng v0.3.0 tại 9c87af4](https://github.com/nttnguyen136/nttng/tree/9c87af4dcccb2f9a7da0c69ee958cd19e829a72c/brand) |
| Kiểm tra thiết kế đã hoàn tất | Khung và pixel trong ba SVG khớp mẫu nttng v0.3. Màu SVG logo và favicon khớp cặp màu đã duyệt. Kích thước và đối chứng đơn sắc được ghi trong bảng thử. |
| Quyền dùng khung nttng v0.3 | Ngày 02/12/2026, chủ sở hữu nttng xác nhận trong trao đổi bàn giao với Codex. Nguyên văn “Nttng là của tôi, bạn có thể dùng cho yonote”. Phạm vi xác nhận là sử dụng khung trong sản phẩm YONOTE. |
| Bàn giao cho #12 | Dùng [bộ logo B · Ngòi bút](pen/) theo hướng dẫn chọn biến thể bên dưới. [Quyết định duyệt hình và màu trên #4](https://github.com/nttnguyen136/yonote/issues/4#issuecomment-7339741918) |

**A · Dải đánh dấu** (`bookmark/`) có vết khuyết tam giác ở đáy, phân biệt với trang giấy có hai dòng của Notes. **B · Ngòi bút** (`pen/`) có trục chéo và đầu nhọn ở góc dưới trái. Ở 16 px, đầu bút chỉ còn một vài pixel nên dễ đọc thành một nét chéo. Cả hai dùng tím #6940A3 trên nền sáng và #C4A4FF trên nền tối.

## Chọn tài sản cho phương án B trong thư mục `pen/`

| Nơi dùng | Tệp và kích thước |
| --- | --- |
| Header | `mark-light.svg` trên nền sáng, `mark-dark.svg` trên nền tối, `mark-mono.svg` cho bản một màu trên nền sáng. Bảng thử đặt ở 24 và 32 CSS px. |
| Tab | `favicon-{light,dark,mono}-{16,32,48}.png` theo nền và kích thước. Bản 16 dùng nguồn quang học `favicon-{light,dark,mono}.svg` với viewBox 80 × 80 thay cho 108 × 108 để mở rộng lõi và khung đồng đều. Bản 32/48 dùng nguồn mark tương ứng. |
| Apple | `apple-touch-180.png`, nền kín, xuất từ `tile.svg`. |
| PWA | `pwa-192.png` và `pwa-512.png` cho purpose any. Với purpose maskable, dùng `pwa-maskable-192.png` và `pwa-maskable-512.png`, xuất từ `pwa-maskable.svg` có lề an toàn riêng. |

Ba hình trong `family/` là mẫu đơn sắc dùng để đối chiếu khi duyệt. Bộ logo B được liên kết trong [gói bàn giao Penpot v1 của #3](../03-penpot-handoff-v1.md).

[Ảnh bảng thử trên Chromium trước khi chọn B](comparison.png). Kiểm ngày 02/12/2026 ở viewport 390 và 1280 CSS px. Cả 44 vị trí ảnh tải được, đúng kích thước khai báo và bảng vừa chiều ngang ở cả hai viewport. Đã kiểm kích thước pixel của 28 bản PNG xuất cho hai phương án.

## Đối chiếu favicon bàn giao

Hàng 16 px trong bảng thử sử dụng PNG đã hiệu chỉnh của cả hai phương án. Hàng 32 px sử dụng nguồn mark. Notes, Photo và ShellPilot đứng cạnh hai mẫu YONOTE ở cùng kích thước CSS.

![So sánh hai favicon cuối với Notes, Photo và ShellPilot ở 16 và 32 px](../review-images/04-family.png)

<details>
<summary>Ảnh bảng thử trước khi duyệt phương án B</summary>

![Bảng thử ban đầu của hai phương án logo](comparison.png)

</details>
