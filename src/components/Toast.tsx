import { CheckCircle, Info } from 'lucide-react';
import type { ToastNotification } from '../types/qc';

interface ToastProps {
  notification: ToastNotification | null;
}

export function Toast({ notification }: ToastProps) {
  if (!notification) return null;

  const bgClass =
    notification.type === 'success'
      ? 'bg-emerald-600'
      : notification.type === 'error'
        ? 'bg-rose-600'
        : 'bg-slate-800';

  return (
    <div
      className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-xl text-xs font-semibold text-white flex items-center space-x-2 animate-fadeIn ${bgClass}`}
    >
      {notification.type === 'success' ? (
        <CheckCircle className="w-4 h-4" />
      ) : (
        <Info className="w-4 h-4" />
      )}
      <span>{notification.msg}</span>
    </div>
  );
}
