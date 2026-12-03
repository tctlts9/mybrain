# Hướng Dẫn Lưu Trữ, Chuyển Sang Ubuntu, Triển Khai Nginx & GitHub

Tài liệu ghi chú quy trình thực tế từ lúc **Export mã nguồn từ Google AI Studio về Laptop** cho đến khi **chạy ổn định trên Ubuntu + Nginx** và **quản lý/deploy qua GitHub**.

---

## 1. Export Dự Án Từ Google AI Studio Về Laptop Lưu Trữ

1. Trên giao diện **Google AI Studio**, chọn chức năng **Download / Export project (`.zip`)** về máy tính cá nhân (Windows/macOS).
2. Tạo thư mục lưu trữ gọn gàng trên Laptop, **không dùng dấu tiếng Việt và không dùng khoảng trắng** trong đường dẫn (ví dụ: `D:\Projects\my-brain-academy` hoặc `~/Projects/my-brain-academy`).
3. Giải nén tệp `.zip` vào thư mục vừa tạo và kiểm tra xem đã có đủ các tệp gốc:
   - `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`
   - `src/`, `public/`, `.env.example`, `.gitignore`
4. Lưu một bản nén dự phòng (hoặc đẩy ngay lên GitHub repo private/public) để làm mốc sao lưu ban đầu.

---

## 2. Copy Thư Mục Dự Án Từ Laptop Vào Ubuntu

> **Lưu ý:** Không cần copy thư mục `node_modules/` hay `dist/` từ Laptop sang Ubuntu (chúng rất nặng và có thể khác kiến trúc hệ điều hành). Chỉ copy mã nguồn và cài lại `node_modules` trực tiếp trên Ubuntu.

### Cách A: Copy từ Laptop sang Ubuntu Server qua SSH (`scp` hoặc `rsync`)

Mở Terminal / PowerShell trên Laptop:

```bash
# Tạo thư mục chứa mã nguồn trên Ubuntu trước (nếu chưa có)
ssh <user>@<ip-ubuntu> "mkdir -p ~/projects/my-brain-academy"

# Cách 1: Dùng scp (chạy ở thư mục cha trên Laptop)
scp -r ./my-brain-academy/* <user>@<ip-ubuntu>:~/projects/my-brain-academy/

# Cách 2: Dùng rsync (khuyên dùng trên macOS/Linux/WSL vì loại trừ được thư mục rác)
rsync -avz --exclude 'node_modules' --exclude 'dist' --exclude '.git' \
  ./my-brain-academy/ <user>@<ip-ubuntu>:~/projects/my-brain-academy/
```

### Cách B: Dùng giao diện đồ họa (WinSCP / FileZilla trên Windows)

1. Kết nối tới Ubuntu qua giao thức **SFTP** (Port `22`).
2. Chọn thư mục đích trên Ubuntu: `/home/<user>/projects/my-brain-academy`.
3. Kéo thả toàn bộ file/folder trong dự án (trừ `node_modules/` và `dist/`).

### Cách C: Đưa lên GitHub từ Laptop rồi `git clone` trên Ubuntu (Khuyên dùng nhất)

```bash
# Trên Ubuntu
cd ~/projects
git clone https://github.com/<tai-khoan>/<ten-repo>.git my-brain-academy
cd my-brain-academy
```

---

## 3. Xử Lý Các File Sau Khi Copy Vào Ubuntu

Sau khi đưa mã nguồn vào Ubuntu (`cd ~/projects/my-brain-academy`), thực hiện lần lượt các bước dọn dẹp, bổ sung và cài đặt sau:

### 3.1. Các file/thư mục nên XÓA cho gọn nhẹ & bảo mật

```bash
# 1. Xóa toàn bộ ảnh chụp màn hình đính kèm khi chat với AI Studio (~34 MB, code không dùng tới)
rm -rf public/assets/aistudio

# 2. Xóa các thư mục tạm/build cũ nếu lỡ copy từ Windows/Mac sang
rm -rf node_modules dist .vite .aistudio

# 3. (Tùy chọn) Xóa lockfile/config không dùng nếu chỉ chạy npm + Ubuntu Nginx
rm -f bun.lock metadata.json vercel.json
```

> Kiểm tra lại `public/assets/` sau khi xóa `aistudio`: nếu thư mục `public/assets/images/` chỉ chứa file dự phòng không dùng đến (`Guide.pdf` đã được đóng gói từ `src/assets/images/guide.pdf`), có thể giữ hoặc xóa tùy nhu cầu.

### 3.2. Các file cần BỔ SUNG / CẬP NHẬT

1. **Kiểm tra cấu hình mặc định**:
   Toàn bộ cấu hình mặc định nằm tập trung trong `src/config/app-config.ts` và không cần khai báo biến `VITE_*` trong `.env.local` để chạy bản build chuẩn. Không lưu secret/private key vào mã nguồn client.

2. **Chuẩn hóa quyền & ký tự xuống dòng (nếu vừa copy từ Windows)**:
   ```bash
   # Cài dos2unix nếu chưa có và chuyển CRLF -> LF cho file cấu hình/mã nguồn
   sudo apt update && sudo apt install -y dos2unix
   find src public index.html package.json tsconfig.json vite.config.ts .env.example .gitignore \
     -type f \( -name "*.ts" -o -name "*.tsx" -o -name "*.css" -o -name "*.html" -o -name "*.json" -o -name "*.md" \) \
     -exec dos2unix {} +
   ```

### 3.3. Update hệ thống & Install thư viện trên Ubuntu

1. **Cập nhật Ubuntu và cài Node.js >= 20 LTS, Git, Nginx**:
   ```bash
   sudo apt update && sudo apt upgrade -y
   sudo apt install -y curl git nginx

   # Cài Node.js 20 LTS (hoặc 22 LTS) qua NodeSource nếu Ubuntu chưa có Node >= 20
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt install -y nodejs

   # Kiểm tra phiên bản (yêu cầu Node >= 20.0.0)
   node -v
   npm -v
   ```

2. **Cài đặt dependencies & build thử**:
   ```bash
   cd ~/projects/my-brain-academy

   # Cài gói phụ thuộc (ưu tiên npm ci nếu giữ package-lock.json đồng bộ, hoặc npm install)
   npm install

   # Kiểm tra lỗi TypeScript
   npm run lint

   # Đóng gói bản production ra thư mục dist/
   npm run build
   ```

---

## 4. Triển Khai Lên Nginx Trên Ubuntu

### Bước 1: Đưa bản build `dist/` vào thư mục web của Nginx

```bash
sudo mkdir -p /var/www/my-brain-academy
sudo rm -rf /var/www/my-brain-academy/*
sudo cp -r ~/projects/my-brain-academy/dist/* /var/www/my-brain-academy/
sudo chown -R www-data:www-data /var/www/my-brain-academy
sudo chmod -R 755 /var/www/my-brain-academy
```

### Bước 2: Tạo cấu hình Nginx cho SPA & PWA

```bash
sudo nano /etc/nginx/sites-available/my-brain-academy
```

Dán nội dung sau (thay `ten-mien-cua-ban.com` bằng domain hoặc `_` nếu chạy IP):

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name ten-mien-cua-ban.com;

    root /var/www/my-brain-academy;
    index index.html;

    # Hỗ trợ điều hướng SPA (React): tránh lỗi 404 khi F5 hoặc mở link trực tiếp
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Không cache Service Worker & Web App Manifest để PWA luôn nhận bản cập nhật mới
    location ~* ^/(sw\.js|registerSW\.js|manifest\.webmanifest)$ {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        expires 0;
    }

    # Cache dài hạn tài nguyên tĩnh đã hash tên file và audio/icon
    location ~* \.(?:js|css|png|jpg|jpeg|svg|ico|woff2|mp3|pdf)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    gzip on;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml;
}
```

### Bước 3: Kích hoạt site, kiểm tra cú pháp và khởi động lại Nginx

```bash
sudo ln -s /etc/nginx/sites-available/my-brain-academy /etc/nginx/sites-enabled/
# Xóa site mặc định nếu không dùng
sudo rm -f /etc/nginx/sites-enabled/default

# Kiểm tra cấu hình Nginx
sudo nginx -t

# Khởi động lại Nginx
sudo systemctl reload nginx
```

### Bước 4: Mở Firewall & Cài SSL HTTPS miễn phí (Bắt buộc cho PWA & Micro)

```bash
# Mở cổng HTTP/HTTPS trên Ubuntu Firewall
sudo ufw allow 'Nginx Full'

# Cài HTTPS với Let's Encrypt (khi đã trỏ tên miền về IP server)
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d ten-mien-cua-ban.com
```

---

## 5. Quản Lý Mã Nguồn & Triển Khai Với GitHub

### 5.1. Đưa dự án lên GitHub lần đầu

Kiểm tra `.gitignore` đã loại trừ `node_modules/`, `dist/`, `.env`, `.env.local`, `.DS_Store`:

```bash
cd ~/projects/my-brain-academy
git init
git status                  # Đảm bảo KHÔNG thấy node_modules/, dist/, .env.local
git add .
git commit -m "chore: setup production-ready React TypeScript Vite PWA"
git branch -M main
git remote add origin https://github.com/<tai-khoan>/<ten-repo>.git
git push -u origin main
```

### 5.2. Deploy tự động lên GitHub Pages

- Dự án đã có sẵn workflow `.github/workflows/deploy.yml`.
- Trên GitHub, vào **Settings -> Pages -> Build and deployment -> Source**, chọn **GitHub Actions**.
- Mỗi lần `git push origin main`, GitHub Actions sẽ chạy trên `ubuntu-latest` (`npm run build`) và xuất bản lên `https://<tai-khoan>.github.io/<ten-repo>/`.
- Vì `vite.config.ts` mặc định `base: './'` và mã nguồn dùng `import.meta.env.BASE_URL`, app chạy được ngay cả ở subpath `/<ten-repo>/`.

### 5.3. Quy trình cập nhật phiên bản mới trên Ubuntu Server sau này

```bash
cd ~/projects/my-brain-academy
git pull origin main
npm install
npm run lint && npm run build
sudo rm -rf /var/www/my-brain-academy/*
sudo cp -r dist/* /var/www/my-brain-academy/
sudo systemctl reload nginx
```

---

## 6. Những Ghi Chú Quan Trọng Khác

1. **Phân biệt chữ hoa/thường (Case-Sensitive) trên Linux:**
   - Ubuntu phân biệt hoàn toàn `Header.tsx` và `header.tsx`. Toàn bộ tệp/thư mục trong `src/` đã chuẩn hóa sang `kebab-case`, khi thêm file mới cần đặt tên `kebab-case` và kiểm tra khớp 100% trong câu lệnh `import`.
2. **Bảo mật & Git:**
   - Không bao giờ commit `.env`, `.env.local` hoặc API key bí mật lên GitHub. Các cấu hình công khai mặc định nằm tại `src/config/app-config.ts`.
3. **Tính năng đọc giọng nói (TTS) khi chạy Nginx tĩnh:**
   - Ở chế độ `npm run dev` / `npm run preview`, Vite có sẵn proxy `/api/tts`.
   - Khi chạy thuần file tĩnh trên Nginx, trình duyệt tự động fallback sang **audio MP3 đóng gói sẵn trong `public/audio/tts/`** và **Web Speech API (`speechSynthesis`)** mà không làm lỗi ứng dụng. Nếu muốn dùng TTS server riêng, có thể chỉnh `ttsApiUrl` trong `src/config/app-config.ts` hoặc tạo reverse proxy `/api/tts` trên Nginx.
4. **Tính năng PWA & Microphone:**
   - Trình duyệt chỉ cho phép cài đặt **PWA (Add to Home Screen)**, chạy **Service Worker offline** và cấp quyền **Microphone** khi truy cập qua `https://` (hoặc `http://localhost`). Trên server Ubuntu thực tế, luôn cấu hình **HTTPS (Certbot)**.
5. **Kiểm tra nhanh lỗi thường gặp:**
   - Màn hình trắng / lỗi cấu hình: ứng dụng đã bọc trong `ErrorBoundary` để hiển thị thông báo rõ ràng kèm nút tải lại.
   - Lỗi 404 khi F5 trên route/subpath: kiểm tra lại dòng `try_files $uri $uri/ /index.html;` trong cấu hình Nginx.
   - Không thấy thay đổi giao diện sau khi deploy lại: xóa cache Service Worker trong DevTools (`Application -> Service Workers -> Unregister`) hoặc hard reload (`Ctrl + Shift + R`).
