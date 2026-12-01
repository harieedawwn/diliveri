# KINH THÁNH NGÔN NGỮ VÀ THIẾT KẾ: DILIVERI

## 0. Khung thế giới và cách kể chuyện
- Người chơi là shipper nhận đơn trên một ứng dụng giao hàng. Ban đầu khách chỉ đặt đồ ăn và đồ gia dụng.
- Càng lên hạng uy tín cao, ứng dụng càng mở khóa những đơn hàng trả tiền cao bất hợp lý, ghi chú kỳ quặc, địa chỉ không nằm trên bản đồ bình thường.
- Cốt truyện tối giản, kể gián tiếp qua đơn hàng và môi trường: nhãn dán trên thùng hàng, vài dòng tin nhắn ngắn của khách, và sự thay đổi dần dần của thành phố. Không hội thoại dài, không cắt cảnh nhiều chữ.
- Khoảng 3 đến 5 đơn hàng đặc biệt nằm ở các mốc chuyển giai đoạn.
- Bản đồ bán mở, mở rộng dần theo phương tiện: đi bộ có một khu phố nhỏ; xe đạp mở đường ra các quận lân cận; xe máy và ô tô mở đường đèo, khu công nghiệp, đường cao tốc; giày trọng lực và cánh mở thêm chiều dọc như đỉnh núi, công trình lơ lửng, các khu vực trên cao.
- Vòng lặp: Nhận đơn và xem thuộc tính hàng tại bảng đơn → Chọn bộ đồ nghề hoặc cách xếp hàng → Thực hiện chuyến giao hàng với các tình huống vật lý trên đường → Nhận thưởng để mở khóa khu vực và nâng cấp phương tiện hay cơ thể.
- Luôn có lựa chọn đánh đổi: tuyến đường dễ, rộng, tiền thưởng vừa phải; hoặc tuyến tắt nguy hiểm hơn, nhận gộp 2 đến 3 đơn một lúc để nhân tiền.

## 1. Bản sắc và Tông giọng (Voice & Tone)
- Tên game và tên hãng giao hàng một người: Diliveri.
- Đồ họa: 3D cách điệu (stylized 3D), bề mặt mịn, ít chi tiết vụn, tập trung vào ánh sáng mềm, sương mù, bầu trời rộng và độ tương phản màu sắc. Nhân vật dáng gần giống con người, mang một chiếc khăn choàng dài đóng vai trò hiển thị trạng thái trực tiếp (diegetic UI).
- Văn phong toàn bộ chữ trong game: Ngắn, khô, đời thường, bình thản. Ở đầu game mọi thứ hoàn toàn bình thường. Càng về sau đơn hàng và địa điểm càng quái dị, nhưng cách ứng dụng thông báo và cách khách nhắn tin vẫn thản nhiên như đang đặt một hộp cơm. Tuyệt đối tránh kiểu viết sến, dài dòng hay tỏ ra nguy hiểm.
- Danh sách từ cấm tuyệt đối (Anti-Slop): Hành trình huyền thoại, Bí ẩn kinh hoàng, Sức mạnh tối thượng, Chinh phục bầu trời, Thế giới kỳ diệu, Thử thách sinh tử, Khám phá vô tận.

## 2. Lộ trình tiến hóa phương tiện và cơ thể (đúng thứ tự)
Nguyên tắc: Cơ thể robot đến trước, cơ thể sinh học là đỉnh cao cuối cùng.
1. ID: tier_0_foot | Tên: Đi bộ | Mô tả ngắn: Giày vải mòn đế. Chậm nhưng lách được mọi con hẻm.
2. ID: tier_1_bike | Tên: Xe đạp khung thép | Mô tả ngắn: Sên hơi khô dầu. Đạp dốc mệt nhưng đổ dốc rất thoáng.
3. ID: tier_2_moto | Tên: Xe máy giao hàng | Mô tả ngắn: Máy nổ giòn, bốc nhanh. Vào cua gắt rất dễ văng thùng.
4. ID: tier_3_van | Tên: Xe tải thùng kín | Mô tả ngắn: Khoang sau có chốt sắt. Bắt đầu chở được hàng nặng và hàng hay cựa quậy.
5. ID: tier_4_gravboots | Tên: Giày trọng lực | Mô tả ngắn: Lướt sát mặt đường như trượt băng. Giữ đà càng lâu tốc độ càng tăng, nhưng khó dừng đột ngột.
6. ID: tier_5_mech | Tên: Khung cơ khí và cánh phản lực | Mô tả ngắn: Giáp khớp cứng và bộ đẩy nhiệt. Bốc tốc thẳng rất gắt, chịu tải nặng, nhưng đổi hướng bị trễ và nhanh nóng máy.
7. ID: tier_6_bio | Tên: Thể sinh học và cánh thật | Mô tả ngắn: Đôi cánh mọc liền từ vai, hòa vào tà khăn choàng. Phản xạ tức thì, nương theo gió để lượn êm hoặc khép cánh bổ nhào lấy tốc độ cực đại.

## 3. Cơ chế điều khiển cốt lõi (giữ gọn trong 3 nhóm thao tác)
1. Di chuyển và điều hướng (Joystick trái hoặc WASD).
2. Kiểm soát đà và trạng thái (Nút giữ để khép cánh bổ nhào, trượt giữ đà, hoặc phanh hãm).
3. Xử lý nhanh kiện hàng (Nút tương tác khi hàng giở chứng như xả áp, vỗ thùng, kích hoạt đồ nghề).
Thứ thay đổi qua từng giai đoạn là độ đã của vật lý và biên độ di chuyển, không phải bảng phím bấm.

Giao diện khăn choàng (Diegetic UI):
- Khăn dài và sáng khi lực đẩy hoặc sức bay đầy, ngắn dần và mờ khi sắp cạn.
- Khăn bay giật mạnh báo hướng gió tạt, chớp màu ấm báo thùng sau sắp mất ổn định.

## 4. Thuộc tính kiện hàng dị (Cargo Tags)
Mọi đơn hàng đều ghép từ tập thuộc tính gốc sau:
- ID: weight_shift | Nhãn: Lệch tâm | Ghi chú ngắn: Trọng lượng tự trượt bên trong. Giữ tay lái thẳng.
- ID: fragile | Nhãn: Dễ vỡ | Ghi chú ngắn: Không chịu va đập mạnh. Giảm tốc trước khi tiếp đất.
- ID: keep_moving | Nhãn: Cấm dừng | Ghi chú ngắn: Đứng yên quá 3 giây sẽ mất ổn định.
- ID: restless | Nhãn: Hay quậy | Ghi chú ngắn: Có thứ gì đó bên trong. Nghe tiếng cào thì xả áp hoặc gõ nắp ngay.
- ID: float_leak | Nhãn: Rò lực nổi | Ghi chú ngắn: Thùng tự kéo bổng lên cao. Cẩn thận bay lệch hướng.
- ID: temp_spike | Nhãn: Tỏa nhiệt | Ghi chú ngắn: Đừng xếp sát kiện sống hoặc hàng dễ nóng.

## 5. Đồ nghề ứng biến (Gear)
Người chơi chọn mang số lượng giới hạn trước mỗi chuyến (đánh đổi sức chứa hàng để lấy độ an toàn):
- ID: calming_spray | Tên: Bình xịt êm | Tác dụng: Giữ yên thứ bên trong thùng khoảng 10 giây.
- ID: anchor_strap | Tên: Dây níu nặng | Tác dụng: Chặn hàng rò lực nổi không kéo bổng nhân vật.
- ID: shock_foam | Tên: Đệm mút khí | Tác dụng: Hấp thụ một cú va chạm mạnh cho kiện dễ vỡ.
- ID: heat_sink | Tên: Tấm tản nhiệt | Tác dụng: Cách nhiệt giữa các kiện xếp cạnh nhau.

## 6. Bộ chữ giao diện chuẩn (UI Microcopy)
- Nút chính: Vào ca, Nhận đơn, Xếp lên khoang, Xuất phát, Xả áp, Vỗ thùng, Bàn giao, Nâng cấp, Nghỉ ca.
- Cảnh báo ngắn (chỉ hiện 1 dòng gọn khi thật sự cần): Thùng sau đang rung, Quá nhiệt bộ đẩy, Gió ngang mạnh, Mất độ bám, Kiện hàng nứt nhẹ, Hàng nguyên vẹn.
- Màn hình tổng kết đơn: Tiền công, Thưởng giữ nguyên, Thưởng ghép đơn, Độ nguyên vẹn, Nhận chuyến tiếp.

## 7. Mẫu ghi chú khách hàng (kể chuyện gián tiếp qua đơn hàng)
Giai đoạn bình thường:
- Hộp cơm trưa: Để trước cửa sắt màu xanh. Đừng bấm chuông, chó sủa.
- Thùng gốm trắng: Đi né mấy chỗ đường lồi lõm ở ngã tư giùm.
Giai đoạn bắt đầu kỳ lạ:
- Kiện gỗ mã 04: Nếu thấy thùng tự rung thì tấp lề, gõ hai cái lên nắp rồi đi tiếp. Đừng mở ra nhìn.
- Bình giữ lạnh công nghiệp: Tuyệt đối không dừng xe quá lâu. Tới chân đèo có người chờ sẵn.
Giai đoạn siêu thực nhưng bình thản:
- Khối kính không trọng lượng: Giao lên trạm gió ở đỉnh tháp cao. Bay sát sườn đá lấy đà, đừng để nó chạm đất.
- Kiện sống chưa phân loại: Nó thích tốc độ cao. Bay chậm quá là nó cắn đứt dây buộc.
