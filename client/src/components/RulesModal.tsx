import React from 'react';
import { BookOpen, X } from 'lucide-react';
import { RoomRules } from '@sam-loc/shared';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
  rules?: RoomRules;
}

export const RulesModal: React.FC<RulesModalProps> = ({ open, onClose, rules }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[85vh] bg-slate-900 border border-emerald-500/30 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-emerald-950/70">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-amber-400" />
            <h2 className="font-bold text-base sm:text-lg text-white">
              Luật Chơi Sâm Lốc Chuẩn (4 Người)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-white/70 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto custom-scrollbar space-y-4 text-sm text-slate-200 leading-relaxed">
          <section>
            <h3 className="font-bold text-amber-300 mb-1">1. Chia bài & Thứ tự lá bài</h3>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>Dùng bộ bài Tây 52 lá, chia cho mỗi người chơi <strong>10 lá</strong>.</li>
              <li>
                Thứ tự giá trị tăng dần: <strong>3 &lt; 4 &lt; 5 &lt; 6 &lt; 7 &lt; 8 &lt; 9 &lt; 10 &lt; J &lt; Q &lt; K &lt; A &lt; 2</strong>.
              </li>
              <li>
                <strong>Không phân biệt chất (♠ ♣ ♦ ♥):</strong> Hai lá cùng số không chặn được nhau (ví dụ 2♥ không chặn được 2♠). Chỉ cần giá trị lớn hơn là chặn được.
              </li>
              <li>Ván đầu tiên: Người giữ lá nhỏ nhất đánh trước. Từ ván sau: Người thắng ván trước đánh trước.</li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-amber-300 mb-1">2. Các tổ hợp bài hợp lệ</h3>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li><strong>Bài lẻ (Rác):</strong> 1 lá bất kỳ.</li>
              <li><strong>Đôi:</strong> 2 lá cùng giá trị.</li>
              <li><strong>Sám cô:</strong> 3 lá cùng giá trị.</li>
              <li>
                <strong>Sảnh:</strong> Từ 3 lá liên tiếp trở lên.
                {rules?.allowLowAceTwoStraight !== false
                  ? ' Hỗ trợ sảnh A-2-3 và 2-3-4 (sảnh K-A-2 không hợp lệ).'
                  : ' Sảnh tính từ 3 đến A (không dùng lá 2 trong sảnh).'}
                {' '}Chặn sảnh bằng sảnh cùng độ dài có giá trị cao hơn.
              </li>
              <li><strong>Tứ quý:</strong> 4 lá cùng giá trị. Dùng để <strong>chặt 1 lá 2</strong> hoặc chặt Tứ quý nhỏ hơn.</li>
              {rules?.allowThreeConsecutivePairs && (
                <li>
                  <strong>3 đôi thông (đang bật):</strong> 3 đôi liên tiếp (ví dụ 33-44-55), dùng để chặt 1 lá 2 hoặc 3 đôi thông nhỏ hơn.
                </li>
              )}
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-amber-300 mb-1">3. Báo Sâm & Luật đặc biệt</h3>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>
                <strong>Báo Sâm:</strong> Đầu ván sau khi xem bài, người chơi có thể bấm <strong>Báo Sâm</strong> để giành quyền đánh trước và cam kết về nhất không bị ai chặn. Thắng Sâm ăn mỗi nhà <strong>20 lá</strong>; nếu bị ai chặn giữa chừng sẽ bị <strong>Chặt Sâm (đền 60 lá)</strong>.
              </li>
              <li>
                <strong>Báo 1 lá & Đền Báo:</strong> Khi còn 1 lá bài, hệ thống tự động hô <strong>Báo!</strong> Người đánh vòng mới ngay trước người Báo phải đánh lá lớn nhất nếu đánh bài lẻ, nếu không sẽ bị Đền Báo nếu người đó về nhất.
              </li>
              <li>
                <strong>Thối 2 / Cấm về bằng 2:</strong> Không được đánh lá 2 làm nước đi cuối cùng để về nhất. Khi kết thúc ván, mỗi lá 2 còn trên tay bị phạt <strong>5 lá</strong>, mỗi Tứ quý còn trên tay phạt <strong>10 lá</strong>.
              </li>
              <li>
                <strong>Cóng:</strong> Chưa đánh được lá nào khi ván kết thúc bị phạt <strong>15 lá</strong> (cộng thêm Thối 2/Tứ quý nếu có).
              </li>
              <li>
                <strong>Ăn trắng:</strong> Tứ quý 2, Sảnh rồng 10 lá, Đồng hoa 10 lá cùng màu, 3 Sám cô hoặc 5 Đôi thắng ngay khi chia bài (20 lá/người).
              </li>
            </ul>
          </section>
        </div>

        <div className="px-5 py-3 border-t border-white/10 bg-black/30 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
};
