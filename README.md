# Sâm Lốc Online 4 Người (GitHub Pages + WebSocket Backend)

Website chơi bài **Sâm Lốc (Sâm)** online thời gian thực dành cho tối đa **4 người chơi** trên 4 thiết bị khác nhau (PC & điện thoại). Toàn bộ bộ bài, lượt đánh, kiểm tra hợp lệ và tính điểm đều được xử lý an toàn ở **Backend WebSocket**.

---

## 1. Tính năng nổi bật

- **Luật Sâm Lốc chuẩn, không trộn Tiến Lên Miền Nam:**
  - Bộ bài Tây 52 lá, chia **10 lá/người**.
  - **Không phân biệt chất** (`♠ ♣ ♦ ♥`), chỉ so giá trị `3 < 4 < ... < A < 2` (2 lá cùng số không chặn được nhau).
  - Đánh **Bài lẻ, Đôi, Sám cô, Sảnh** (hỗ trợ sảnh `A-2-3` và `2-3-4`, cấm `K-A-2`), **Tứ quý**, và tùy chọn **3 đôi thông** chặt Heo.
  - **Báo Sâm** đầu ván: Thắng Sâm (+20 lá/nhà) hoặc Chặt Sâm (đền 60 lá).
  - **Ăn trắng** đầu ván (Tứ quý 2, Sảnh rồng 10 lá, Đồng hoa, 3 Sám cô, 5 Đôi).
  - **Báo 1 lá & Đền Báo**, **Cấm về 2 / Thối 2**, **Thối Tứ quý**, **Cóng**, **Chặt Heo / Chặt chồng**.
- **Phòng chơi 4 người thực tế:**
  - Tạo phòng sinh mã 6 ký tự + link mời trực tiếp (`?room=XXXXXX`).
  - Giới hạn tối đa 4 người, chủ phòng cấu hình luật và bấm bắt đầu.
  - Tự động lưu phiên chơi (`playerToken`) giúp kết nối lại đúng ghế khi rớt mạng hoặc F5.
- **Bảo mật & Đồng bộ:**
  - Backend quản lý bài, không bao giờ gửi bài đối thủ về trình duyệt của người khác trong lúc đang đánh.
  - Kiểm tra lượt đánh, thời gian đếm ngược, tự động bỏ lượt/đánh lá nhỏ nhất khi hết giờ.
- **Giao diện hiện đại & Responsive:**
  - Bàn nỉ xanh lá đậm, lá bài trắng sắc nét, âm thanh Web Audio bật/tắt, chế độ toàn màn hình, khung chat nhanh.

---

## 2. Cấu trúc dự án

```text
game_bài/
├── shared/                   # Kiểu dữ liệu & bộ luật Sâm Lốc dùng chung + Unit Tests
├── server/                   # Backend Node.js + Express + Socket.IO + PostgreSQL (tùy chọn)
├── client/                   # Frontend React + TypeScript + Tailwind CSS + Vite
├── render.yaml               # Cấu hình triển khai Backend trên Render
└── .github/workflows/
    └── deploy-pages.yml      # GitHub Actions tự build & deploy Frontend lên GitHub Pages
```

---

## 3. Cài đặt và chạy thử trên máy (Local)

### Yêu cầu
- Node.js >= 20 (khuyến nghị Node 22+)
- npm >= 10

### Bước 1: Cài thư viện
```bash
npm install
```

### Bước 2: Chạy kiểm thử tự động (Unit Tests)
```bash
npm run build --workspace=shared
npm test
```

### Bước 3: Chạy Backend & Frontend cùng lúc
```bash
npm run dev
```
- Backend chạy tại: `http://localhost:3001` (kiểm tra `http://localhost:3001/health`)
- Frontend chạy tại: `http://localhost:5173`

> **Mẹo test nhanh 4 người trên 1 máy:** Mở 4 tab trình duyệt vào `http://localhost:5173` (mỗi tab dùng `sessionStorage` riêng nên hoạt động như 4 thiết bị độc lập). Hoặc khi tạo phòng, có thể chọn mục *"Bắt đầu trận: Từ 2 người (Test)"* để kiểm thử nhanh trước khi đủ 4 thiết bị.

---

## 4. Triển khai Backend lên Render hoặc Railway

> **Lưu ý quan trọng:** GitHub Pages chỉ host website tĩnh (HTML/JS/CSS), không chạy được WebSocket Server. Vì vậy bạn cần deploy `server` lên Render hoặc Railway trước, lấy URL công khai (ví dụ `https://sam-loc-server.onrender.com`), rồi cấu hình vào Frontend.

### Cách A: Triển khai lên Render
1. Đưa mã nguồn lên một repository GitHub của bạn.
2. Vào [Render Dashboard](https://dashboard.render.com/) -> **New +** -> **Blueprint** (hoặc **Web Service**).
3. Nếu dùng **Blueprint**, Render tự đọc file `render.yaml` ở thư mục gốc.
4. Nếu tạo **Web Service** thủ công:
   - **Root Directory:** để trống (thư mục gốc repo)
   - **Build Command:** `npm install && npm run build:server`
   - **Start Command:** `npm run start:server`
   - **Environment Variables:**
     - `CORS_ORIGIN`: đặt thành `https://<ten-github-cua-ban>.github.io` (hoặc `*`)
     - `DATABASE_URL` *(tùy chọn)*: dán Connection String PostgreSQL từ Render Postgres / Neon / Supabase nếu muốn lưu lịch sử ván đấu. Nếu bỏ trống, server chạy hoàn toàn bằng RAM.
5. Sau khi deploy xong, truy cập `https://<your-render-app>.onrender.com/health` thấy `{"ok":true,...}` là thành công.

### Cách B: Triển khai lên Railway
1. Tạo project mới trên [Railway](https://railway.app/) -> **Deploy from GitHub repo**.
2. Cấu hình Build & Start Command giống Render:
   - **Build Command:** `npm install && npm run build:server`
   - **Start Command:** `npm run start:server`
3. Thêm biến môi trường `CORS_ORIGIN=*` (và tùy chọn `DATABASE_URL` nếu gắn PostgreSQL plugin của Railway).
4. Vào **Settings -> Networking -> Generate Domain** để lấy URL công khai HTTPS.

---

## 5. Triển khai Frontend lên GitHub Pages

1. Trên GitHub Repository của bạn, vào **Settings -> Pages**:
   - Mục **Source**, chọn **GitHub Actions**.
2. Vào **Settings -> Secrets and variables -> Actions -> Variables**:
   - Tạo biến mới tên **`VITE_SERVER_URL`** với giá trị là URL Backend công khai vừa deploy ở bước trên (ví dụ: `https://sam-loc-server.onrender.com`, không có dấu `/` ở cuối).
3. Push code lên nhánh `main` (hoặc vào tab **Actions -> Deploy Frontend to GitHub Pages -> Run workflow**).
4. Đợi workflow chạy xong, truy cập link GitHub Pages của bạn:
   `https://<ten-github-cua-ban>.github.io/<ten-repo>/`

> Ngoài ra, trên giao diện Lobby có nút bánh răng ở góc trên bên phải cho phép đổi trực tiếp URL Backend ngay trên trình duyệt nếu bạn muốn trỏ sang server khác mà không cần build lại.

---

## 6. Kiểm thử thực tế 4 người trên 4 thiết bị

1. Trên thiết bị 1 (PC hoặc điện thoại): mở link GitHub Pages -> nhập tên -> **Tạo phòng mới**.
2. Bấm **Sao chép link mời** và gửi cho 3 người bạn (hoặc mở trên 3 điện thoại khác qua 4G/Wi-Fi).
3. 3 người còn lại mở link -> nhập tên -> **Tham gia bàn chơi**.
4. Khi đủ 4 ghế, chủ phòng bấm **Bắt đầu ván đấu** -> mỗi người nhận đúng 10 lá, chọn Báo Sâm và đánh hết ván đến bảng tổng kết điểm.
