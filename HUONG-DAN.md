# Yumi Buzzer

- Máy cô (máy chiếu): https://yumienglish.github.io/buzzer/#host
- Học sinh: quét QR trên màn hình, hoặc vào https://yumienglish.github.io/buzzer/ và gõ mã 4 số + tên.
- Space = câu mới (mở chuông cho cả lớp). X = em bấm đầu trả lời sai → các em còn lại bấm tiếp.
- Bấm đầu tiên → các máy khác khóa "Too late". Chỉ máy cô kêu; điện thoại rung.
- Mã phòng giữ nguyên khi tải lại trang (cùng máy, cùng trình duyệt). "New room" = mã mới.
- Rê chuột lên tên em → × để xóa em khỏi phòng.
- Thử trên 1 máy: mở nhiều tab với `?test` (mỗi tab = 1 học sinh).
- Dữ liệu: Firebase pet-unit8 (chung với class-game), nhánh games/bz<mã>.
- Tiếng riêng (22/12): trước khi Join mỗi em chọn 1 trong 21 tiếng (chạm = nghe thử trên điện thoại), không trùng nhau
  (Firebase giữ ở players/_snd/<tiếng>). Em bấm đầu → máy cô phát tiếng của em đó. Bấm emoji cạnh tên ở danh sách = nghe thử.
  Đổi / thêm tiếng: file snd/<id>.mp3 (CC0, xem snd/CREDITS.txt) + 1 dòng trong SND ở app.js.
