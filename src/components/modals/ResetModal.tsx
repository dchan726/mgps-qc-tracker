import { AlertTriangle } from 'lucide-react';

interface ResetModalProps {
  isOpen: boolean;
  itemCount: number;
  isCloudConnected: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ResetModal({
  isOpen,
  itemCount,
  isCloudConnected,
  onClose,
  onConfirm,
}: ResetModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-fadeIn">
        <div className="flex items-start space-x-3">
          <div className="w-10 h-10 bg-rose-100 text-rose-600 rounded-xl flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="font-bold text-slate-800 text-base">確認清空全部資料庫？</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              即將清除目前全部 <strong>{itemCount}</strong> 個測試點位
              {isCloudConnected ? '（包含 Firebase 雲端資料庫）' : ''}
              。系統會在清空前自動建立一筆本機備份快照，方便您隨時於「備份與還原」回復。
            </p>
          </div>
        </div>
        <div className="flex justify-end space-x-2 pt-2 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold shadow-xs"
          >
            確認清空全部資料
          </button>
        </div>
      </div>
    </div>
  );
}
