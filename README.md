# Diliveri

Game giao hàng 3D cách điệu. **Chơi tại: https://harieedawwn.github.io/diliveri/**

```bash
npm i && npm run dev      # http://localhost:3000  (thêm ?dev=1 để mở sẵn mọi bậc)
npm run lint && npm test && npm run build
```

## Hai việc chủ repo cần làm (một lần)
1. **Bật Pages**: GitHub → repo → *Settings → Pages → Build and deployment → Source: **GitHub Actions***. Sau đó vào tab *Actions → Deploy game → Run workflow* (hoặc push bất kỳ) để ra link game.
2. **Nhận patch từ Antigravity**: AI trả về 1 file `patches-out/xxx.zip`. Vào repo → mở thư mục `patches/` → *Add file → Upload files* → kéo file zip vào → *Commit changes*. Workflow *Apply patch* tự giải nén, xoá file cũ, chạy lint + test + build, commit và cập nhật link game (vài phút). Nếu thấy dấu ✗ đỏ ở tab *Actions*, chép lỗi gửi lại cho AI; file zip vẫn còn nguyên.
   Sau khi patch áp xong: tải lại zip của repo để làm việc tiếp (đã kèm `.patch-base.json` mới).

Tài liệu cho AI: [AGENTS.md](AGENTS.md) · kế hoạch: [docs/phases/](docs/phases/) · trạng thái: [docs/STATE.md](docs/STATE.md)
