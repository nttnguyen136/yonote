# Duyệt wireframe mobile cho ghi chú riêng tư · #13

**Phương án A · Chọn nơi lưu** được chủ sản phẩm duyệt ngày 2026-12-02. #3 dùng phương án A trong bản export v1. Tải tệp HTML và mở bằng trình duyệt để thử luồng bằng dữ liệu mẫu. [Mở wireframe A](13-private-notes-v1.html#A/unlock)

## Điểm xuất phát

Chủ sản phẩm xác nhận chưa có audit và wireframe trước đó. Bản v1 dựa trên việc đọc mã nguồn tại `5b048da`. Những điểm dưới đây là nhận xét từ giao diện và hành vi trong mã nguồn, chưa có kết quả thử với người dùng.

| Tình huống | Hành vi hiện tại | Đề xuất trong wireframe |
| --- | --- | --- |
| Chọn nơi lưu | Màn Unlock đặt trường access key và nút Cloud trước nút mở Private Offline Mode. | Ghi rõ nơi lưu trước CTA. “This browser” dùng được ngay trên thiết bị này. “Cloud workspace” dùng máy chủ và yêu cầu key. |
| Tạo và tìm lại | `New note` nằm trong danh sách. Khi vào lại Offline Mode, ứng dụng khôi phục ghi chú được chọn và chế độ đọc/sửa. | Thử hai cách quay lại. A nhận diện ghi chú qua tiêu đề và dòng đầu. B mở thẳng ghi chú gần nhất. Cả hai đều có đường về `Notes` để chọn ghi chú khác. |
| Biết đã lưu | Khi sửa, trạng thái `offline` hiển thị “Saved locally”. Việc ghi vào bộ nhớ trình duyệt diễn ra trong một effect riêng và có thể thất bại. | Hiện “Saved in this browser.” sau lần ghi thành công. Khi lỗi, giữ nguyên nội dung để thử lại hoặc xuất file. |
| Thoát | `Exit` đánh dấu workspace đã đóng rồi quay về Unlock. Người dùng có thể rời ngay cả khi lần ghi gần nhất thất bại. | Xác nhận dữ liệu còn trên thiết bị khi thoát bình thường. Với bản nháp lỗi, giữ màn hình hiện tại để người dùng xử lý trước khi thoát. |

Nguồn đối chiếu gồm màn Unlock, các tab mobile, thao tác mở/đóng workspace và cơ chế báo kết quả ghi. [App.tsx](../../src/App.tsx) · [offlineStorage.ts](../../src/lib/offlineStorage.ts) · [autoSave.ts](../../src/lib/autoSave.ts) · [GLOSSARY.md](../../GLOSSARY.md)

## So sánh hai phương án đã trình duyệt

| | A · Chọn nơi lưu | B · Viết ngay |
| --- | --- | --- |
| Tạo mới từ Unlock | This browser → **Open private notes** → Notes → **New note** → Edit | This browser → **New note** → Edit |
| Tìm lại sau Exit | **Open private notes** → chọn tiêu đề trong Notes → Preview | **Resume last note** → Preview. Nút xuất hiện khi đã có ghi chú. **Notes** mở danh sách đầy đủ. |
| Đánh đổi | Thêm một lần chạm để viết, nhưng thấy các ghi chú hiện có trước khi tạo. | Viết hoặc đọc lại sau một lần chạm. Người mới phải phân biệt thao tác tạo và mở lại ngay ở màn chọn nơi lưu. |

Codex đề xuất **A** vì mục tiêu của bước này là người dùng biết ghi chú nằm ở đâu và tìm lại được cả ghi chú cũ hơn. Có thể đánh giá lợi thế của B bằng cách thử tác vụ ghi nhanh khi quay lại. Ở cả hai phương án, Unlock chỉ hiển thị lựa chọn, tiêu đề và nội dung ghi chú xuất hiện sau khi vào workspace.

## Kịch bản nghiệm thu

Thử từng phương án trong cùng tệp và cùng trình duyệt. Kho mẫu của A và B tách riêng. Các nhãn thao tác giữ tiếng Anh như ứng dụng.

1. Từ Unlock, chọn **Open cloud notes** để xem yêu cầu access key, rồi **Back to storage choices**. Chọn mục **This browser** theo đường tạo mới trong bảng trên.
2. Trong **Edit**, đặt tiêu đề “Họp thứ Hai”, nhập `# Việc cần làm` và một dòng nội dung. Chờ “Saved in this browser.” rồi mở **Preview**. Đối chiếu tiêu đề, đề mục và dòng vừa nhập.
3. Tải lại ở Preview. Kiểm tra đúng ghi chú và chế độ đọc. Bấm **Exit**, đọc thông báo ghi chú đã lưu vẫn ở trình duyệt này, rồi tải lại để kiểm tra vẫn ở Unlock.
4. Dùng đường tìm lại của phương án đang thử. Tạo thêm ghi chú thứ hai rồi vào **Notes** và chọn “Họp thứ Hai” để thử tìm lại một ghi chú khác với ghi chú vừa tạo.
5. Trong **Edit**, bấm **Thử lỗi lưu**, thêm một dòng rồi bấm **Exit**. Bản nháp vẫn ở màn hình. Bấm **Export Markdown**, mở tệp `.md` và đối chiếu dòng vừa thêm. Bấm **Retry**, tải lại và kiểm tra dòng đó đã lưu. Với lỗi kéo dài, sau khi kiểm tra tệp tải xuống có thể chọn **Exit with previous saved version**. Khi vào lại, trình duyệt hiển thị lần lưu thành công gần nhất.

Wireframe mô phỏng riêng luồng ghi chú. Preview minh họa đoạn văn và đề mục Markdown. Các thao tác dùng khóa lưu trữ dành riêng cho bản export.

## Kết quả kiểm tra bản export

Ngày 2026-12-02, Chromium chạy bản HTML qua máy chủ tĩnh ở 320, 390, 768 và 1280 px, với giao diện sáng và tối. Cả A và B đi hết kịch bản tạo, sửa, Preview, tải lại, Exit và mở lại. Bài kiểm tra đối chiếu nội dung Markdown tải xuống với bản nháp, thử Retry khi bộ nhớ báo đầy và sau khi hết lỗi, và mở lại ghi chú cũ trong danh sách có hai ghi chú. Trình duyệt chỉ tải tài liệu HTML, không phát sinh yêu cầu API hay tải tài nguyên phụ. Chính sách Chromium của môi trường chặn mở trực tiếp đường dẫn `file://`, nên kiểm thử tương tác dùng bản xem trước HTTP của cùng tệp.

## Biên bản quyết định cho #3

| Trường | Giá trị |
| --- | --- |
| Trạng thái | Đã duyệt phương án A của bản v1 |
| Phương án đã chọn | A · Chọn nơi lưu |
| Thay đổi cần áp dụng ở #3 | Ở màn Unlock, ghi rõ nơi lưu. Trong mục **This browser**, nút **Open private notes** mở danh sách **Notes**. Tại đây, **New note** mở **Edit**, còn chọn tiêu đề ghi chú đã lưu mở **Preview**. Khi thoát rồi quay lại, người dùng cũng đi qua danh sách này. |
| Phản hồi về bản v1 | Chủ sản phẩm chọn A và không yêu cầu chỉnh sửa thêm. |
| Người duyệt / ngày duyệt | Chủ sản phẩm, qua phản hồi “Chọn A” ngày 2026-12-02 |
| Bản giao cho #3 | [Wireframe v1 · phương án A · màn Unlock](13-private-notes-v1.html#A/unlock) |
| SHA-256 của [HTML v1 lúc duyệt](https://github.com/nttnguyen136/yonote/blob/56c43abb45a453000fb793d882bbbe097bd899e7/docs/design/13-private-notes-v1.html) | `f1b3443087cd8a48989550bbd73198e502f3fcb51f33bb451e2fb24b5b6cdfc6` |

## Mở lại liên kết sau hiệu chỉnh

Từ Preview, mở liên kết `#A/unlock` ngay trong cùng tab để quay về màn chọn nơi lưu. Nếu ghi thất bại, wireframe giữ bản nháp trên màn cũ và đưa focus về Retry. SHA-256 của [HTML đang bàn giao](13-private-notes-v1.html#A/unlock) là `cd4185aedf37c77895a7400c299f5090399b14e16f5a2e5112961c74808130fd`.

| Mở lại Unlock sau khi đã lưu | Mở liên kết khi bản nháp đang lỗi |
| --- | --- |
| ![Màn Unlock chỉ hiện hai nơi lưu](review-images/13-unlock.png) | ![Màn Edit giữ nội dung và hiển thị Retry, Export Markdown](review-images/13-guard.png) |
