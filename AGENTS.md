# AGENTS.md — YONOTE

## Tổng quan dự án

YONOTE là ứng dụng ghi chú Markdown single-user, ưu tiên quyền riêng tư, triển khai trên Cloudflare Workers + React 19 SPA + Cloudflare D1.

Ứng dụng có hai workspace tách biệt hoàn toàn (xem định nghĩa thuật ngữ tại [`GLOSSARY.md`](GLOSSARY.md)):

1. **Cloud Mode (`online`)**: Mở bằng `ACCESS_KEY`, lưu trữ trên Cloudflare D1, hỗ trợ public read-only share. Session token chỉ nằm trong bộ nhớ trang (refresh phải nhập lại key).
2. **Private Offline Mode (`offline`)**: Không cần key, không gọi API/D1. Notes, trạng thái đọc (`isViewOnly`), và mã nguồn Live Diagram được lưu trong IndexedDB (`src/lib/offlineDatabase.ts`). Dữ liệu `localStorage` cũ được giữ lại để khôi phục. Nhấn F5 tự động mở lại Offline Mode; bấm `Exit` lưu dữ liệu trước khi quay về `UnlockScreen`.

## Bản đồ điều hướng (Navigation Pointers)

- **Từ điển thuật ngữ domain**: [`GLOSSARY.md`](GLOSSARY.md)
- **Quy chuẩn code, kiến trúc module, bảo mật & UI/UX**: [`CODING_STANDARDS.md`](CODING_STANDARDS.md) — đọc khi thiết kế, viết code hoặc chạy `/code-review`.
- **Tài liệu tính năng, cấu hình local & deploy**: [`README.md`](README.md) — cập nhật khi thay đổi tính năng hoặc cách vận hành.
- **Tài liệu External API v1**: [`docs/external-api.md`](docs/external-api.md) và [`openapi.yaml`](openapi.yaml) — đọc trước khi sửa `src/lib/api.ts` hoặc `worker/index.ts`.
- **Cấu trúc thư mục chính**:
  - `src/App.tsx`: Điều phối workspace và layout cấp cao.
  - `src/components/`: UI components (`LiveUmlWorkspace.tsx`, `DiagramViewport.tsx`, `MarkdownEditor/`, `MarkdownPreview.tsx`, `MermaidBlock.tsx`, `PlantUmlBlock.tsx`, `ShareButton.tsx`, `SharedNotePage.tsx`).
  - `src/lib/`: Domain logic (`api.ts`, `autoSave.ts`, `markdownImport.ts`, `offlineStorage.ts`, `diagramDefaults.ts`, `theme.ts`, `types.ts`). Unit test chỉ chạy trên Node (`node --test src/**/*.test.ts` — hiện có `autoSave.test.ts`, `markdownImport.test.ts`, `offlineStorage.test.ts`; không có test component `.tsx`).
  - `src/styles.css` & `src/resizable-layout.css`: Stylesheet chính (có mục lục dòng ở đầu `src/styles.css`) và desktop flex/resizer layout.
  - `worker/index.ts` & `migrations/`: Cloudflare Worker API handlers và D1 migrations.

## Quy trình làm việc theo Sprint

- **Xác nhận điểm xuất phát.** Kiểm tra remote, trạng thái checkout và SHA hiện tại của nhánh đích. Khi review, lấy SHA head trên GitHub và so diff với base của PR. Nếu lịch sử PR và nhánh hiện hành khác nhau, ghi rõ SHA dùng để làm việc. Dùng worktree riêng để bảo toàn thay đổi sẵn có.
- **Giữ một backlog.** Dùng [`docs/product/backlog.md`](docs/product/backlog.md) để theo dõi thứ tự, phạm vi và tiêu chí nghiệm thu. Tra cứu issue trước khi tạo, giữ mã hạng mục và liên kết issue với PR. Khi người dùng giới hạn ở một Sprint, dừng triển khai ở mốc đó và ghi rõ trạng thái phần thử nghiệm còn lại.
- **Điều phối phần việc song song.** Chốt người phụ trách file hoặc module, SHA nền và bàn giao giao diện trước khi sửa phần dùng chung. Dùng thư mục cài dependency và cổng preview riêng khi các worktree chạy đồng thời. Chạy lại kiểm tra trên nhánh tích hợp sau khi giải quyết xung đột.
- **Review theo hành vi.** Đối chiếu tiêu chí nghiệm thu với các luồng hiện có. Mỗi phát hiện cần mức độ, vị trí, tình huống, tác động và cách kiểm tra bản sửa. Ghi riêng lỗi đã tái hiện và rủi ro suy ra từ mã nguồn. Với lỗi hồi quy, thêm kiểm tra ở lớp có thể bắt lỗi bằng đầu vào đại diện.
- **Kiểm tra trước và sau merge.** Xác nhận base, head, CI và điều kiện bảo vệ nhánh trước khi merge. Với PR phụ thuộc nhau, merge từ PR nền lên, cập nhật base của PR kế tiếp rồi kiểm tra lại diff, khả năng merge và CI. Sau khi merge, xác nhận commit trên nhánh đích và trạng thái CI sau merge.
- **Bàn giao trạng thái đã xác minh.** Báo cáo riêng phần đã viết, đã kiểm tra, đang ở PR, đã merge và đã triển khai. Ghi rõ hạng mục chưa nghiệm thu, giới hạn theo từng workspace và quyết định ảnh hưởng đến thứ tự thực hiện.

Các quy tắc này được rút ra từ [retro toàn phiên Sprint 1–4](docs/agents/workflow-retro.md).

## Lệnh kiểm tra bắt buộc

Trước khi hoàn tất thay đổi code, luôn chạy:

```bash
npm run typecheck
npm test
npm run build
git diff --check
```

- Ghi rõ commit đã kiểm tra, kết quả thực tế và hạng mục còn thiếu. Chạy lại các kiểm tra bị ảnh hưởng sau lần sửa code cuối. CI xanh xác nhận các bước CI đã chạy, còn tiêu chí nghiệm thu trên trình duyệt cần bằng chứng riêng khi áp dụng.
- Khi kiểm tra production preview, xác nhận trang đang chạy đúng build trên đúng cổng. Ghi số bài kiểm thử riêng với số tệp test, và ghi rõ luồng nào dùng API giả lập.
- Khi sửa UI/interaction: kiểm tra desktop & mobile, Light & Dark theme, keyboard navigation, console errors, và cả PlantUML + Mermaid nếu đụng tới Live Diagram.
- Khi sửa Private Offline Mode: xác nhận không phát sinh request `/api/*`, vẫn render được diagram khi bật chế độ offline, và giữ nguyên dữ liệu sau khi F5 hoặc `Exit` rồi mở lại.

## Hoàn tất công việc

Khi báo cáo kết quả, nêu rõ:

- Những file đã thay đổi.
- Hành vi được thêm hoặc sửa.
- Các bước kiểm tra đã chạy và cảnh báo còn tồn tại (nếu có).
- Có thay đổi hành vi, dữ liệu, API hoặc migration hay không.

Không commit, push, tạo PR, merge hoặc deploy nếu người dùng chưa cấp quyền rõ ràng cho từng hành động tương ứng.

## Agent skills

- **Issue tracker**: GitHub Issues (`nttnguyen136/yonote`) qua `gh` CLI — xem [`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md).
- **Triage labels**: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix` — xem [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md).
- **Domain docs**: [`GLOSSARY.md`](GLOSSARY.md) ở thư mục gốc (và `docs/adr/` nếu tồn tại) — xem [`docs/agents/domain.md`](docs/agents/domain.md).
