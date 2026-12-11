import { Check, LogOut, UserCheck, Users, X } from 'lucide-react';

interface InspectorPickerModalProps {
  isOpen: boolean;
  inspectors: string[];
  activeInspector: string;
  isSyncing: boolean;
  canCancel: boolean;
  onSelect: (name: string) => void;
  onCancel: () => void;
  onLogout: () => void;
}

export function InspectorPickerModal({
  isOpen,
  inspectors,
  activeInspector,
  isSyncing,
  canCancel,
  onSelect,
  onCancel,
  onLogout,
}: InspectorPickerModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-fadeIn">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-bold text-slate-800 text-base flex items-center space-x-2">
            <UserCheck className="w-5 h-5 text-sky-600" />
            <span>選擇檢驗人員</span>
          </h3>
          {canCancel && (
            <button onClick={onCancel} className="text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {isSyncing && inspectors.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">正在載入 QC 人員名單...</div>
        ) : inspectors.length === 0 ? (
          <div className="py-6 text-center space-y-3">
            <div className="w-11 h-11 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto">
              <Users className="w-5 h-5" />
            </div>
            <p className="text-xs text-slate-600 font-medium">
              尚未建立 QC 檢驗人員名單，請聯絡管理員於設定頁新增。
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 max-h-72 overflow-y-auto custom-scrollbar pr-1">
            {inspectors.map((name) => {
              const isCurrent = name === activeInspector;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => onSelect(name)}
                  className={`px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition ${
                    isCurrent
                      ? 'bg-sky-50 border-sky-400 text-sky-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-sky-300 hover:bg-sky-50/50'
                  }`}
                >
                  <span className="truncate">{name}</span>
                  {isCurrent && <Check className="w-4 h-4 text-sky-600 shrink-0 ml-1" />}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center space-x-1 text-slate-500 hover:text-rose-600 font-medium transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>登出</span>
          </button>

          {canCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-1.5 border border-slate-300 text-slate-600 rounded-lg hover:bg-slate-50 font-semibold"
            >
              取消
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
