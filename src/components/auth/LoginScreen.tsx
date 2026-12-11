import type React from 'react';
import { useState } from 'react';
import { Activity, AlertCircle, ClipboardCheck, Eye, Lock, ShieldCheck } from 'lucide-react';
import { isFirebaseConfigured } from '../../services/firebase';
import type { UserRole } from '../../types/qc';

interface LoginScreenProps {
  isSubmitting: boolean;
  error: string | null;
  onClearError: () => void;
  onLogin: (role: UserRole, password?: string) => Promise<boolean>;
}

const ROLE_OPTIONS: Array<{
  value: UserRole;
  label: string;
  sublabel: string;
  icon: typeof ShieldCheck;
}> = [
  { value: 'admin', label: '管理員', sublabel: '完整系統權限', icon: ShieldCheck },
  { value: 'qc', label: 'QC 檢驗員', sublabel: '更新進度與分析', icon: ClipboardCheck },
  { value: 'guest', label: '訪客', sublabel: '免密碼唯讀檢視', icon: Eye },
];

export function LoginScreen({ isSubmitting, error, onClearError, onLogin }: LoginScreenProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>('qc');
  const [password, setPassword] = useState('');

  const needsPassword = isFirebaseConfigured && selectedRole !== 'guest';

  const handleRoleChange = (role: UserRole) => {
    setSelectedRole(role);
    setPassword('');
    onClearError();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (needsPassword && !password) return;
    await onLogin(selectedRole, password);
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden animate-fadeIn">
        {/* Top Brand Header */}
        <div className="bg-slate-900 border-b border-slate-800 px-6 py-6 text-white text-center space-y-2">
          <div className="w-12 h-12 bg-gradient-to-tr from-sky-500 to-indigo-600 rounded-2xl flex items-center justify-center mx-auto shadow-lg">
            <Activity className="w-7 h-7" />
          </div>
          <h1 className="font-bold text-lg tracking-wide">MGPS 醫療氣體檢測系統</h1>
          {!isFirebaseConfigured && (
            <span className="inline-block bg-slate-800 text-slate-300 border border-slate-700 text-[10px] px-2.5 py-0.5 rounded-full">
              本機數據模式
            </span>
          )}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-5">
          {/* Role Selector */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-600 block">選擇登入身分</label>
            <div className="grid grid-cols-3 gap-2.5">
              {ROLE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = selectedRole === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleRoleChange(opt.value)}
                    className={`p-3 rounded-xl border text-center transition flex flex-col items-center space-y-1.5 ${
                      active
                        ? 'bg-sky-50 border-sky-500 text-sky-800 ring-2 ring-sky-500/20'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${active ? 'text-sky-600' : 'text-slate-400'}`} />
                    <span className="text-xs font-bold">{opt.label}</span>
                    <span className="text-[10px] text-slate-400 leading-tight">{opt.sublabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Password Field (Admin / QC in Firebase mode) */}
          {needsPassword && (
            <div className="space-y-1.5 animate-fadeIn">
              <label className="text-xs font-bold text-slate-600 block">
                {selectedRole === 'admin' ? '管理員密碼' : 'QC 共用密碼'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) onClearError();
                  }}
                  placeholder="請輸入密碼"
                  autoFocus
                  required
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
                />
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-3 text-xs flex items-center space-x-2 animate-fadeIn">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting || (needsPassword && !password)}
            className="w-full py-2.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm transition"
          >
            {isSubmitting
              ? '登入中...'
              : selectedRole === 'guest'
                ? '以訪客身分直接進入'
                : '登入系統'}
          </button>
        </form>
      </div>
    </div>
  );
}
