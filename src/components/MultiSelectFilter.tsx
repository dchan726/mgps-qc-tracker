import { ChevronDown } from 'lucide-react';

export interface MultiSelectOption {
  value: string;
  label: string;
  className?: string;
}

interface MultiSelectFilterProps {
  label: string;
  options: MultiSelectOption[];
  selected: string[];
  onToggle: (value: string) => void;
  onClear: () => void;
  isOpen: boolean;
  onToggleOpen: () => void;
  widthClass?: string;
  emptyText?: string;
}

export function MultiSelectFilter({
  label,
  options,
  selected,
  onToggle,
  onClear,
  isOpen,
  onToggleOpen,
  widthClass = 'w-48',
  emptyText = '暫無選項',
}: MultiSelectFilterProps) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggleOpen}
        className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg border text-xs font-medium transition ${
          selected.length > 0
            ? 'bg-sky-50 border-sky-300 text-sky-700'
            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
        }`}
      >
        <span>
          {label} {selected.length > 0 && `(${selected.length})`}
        </span>
        <ChevronDown className="w-3.5 h-3.5" />
      </button>

      {isOpen && (
        <div
          className={`absolute left-0 mt-1 ${widthClass} bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-40 space-y-1 max-h-60 overflow-y-auto custom-scrollbar animate-fadeIn`}
        >
          <div className="flex justify-between items-center px-2 py-1 border-b border-slate-100 text-[11px]">
            <span className="font-bold text-slate-600">{label}</span>
            <button type="button" onClick={onClear} className="text-sky-600 hover:underline">
              清除
            </button>
          </div>
          {options.length === 0 ? (
            <div className="px-2 py-1.5 text-[11px] text-slate-400">{emptyText}</div>
          ) : (
            options.map((opt) => (
              <label
                key={opt.value}
                className="flex items-center space-x-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer text-xs truncate"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(opt.value)}
                  onChange={() => onToggle(opt.value)}
                  className="rounded text-sky-600 focus:ring-sky-500 shrink-0"
                />
                <span className={`truncate ${opt.className || ''}`}>{opt.label}</span>
              </label>
            ))
          )}
        </div>
      )}
    </div>
  );
}
