import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  FULL_TEST_FILTER_KEYS,
  FULL_TEST_FILTER_MAP,
  GAS_KEYS,
  SCHEDULE_STATUS_KEYS,
  SCHEDULE_STATUS_MAP,
  STATUS_KEYS,
  getGasConfig,
  getStatusConfig,
} from '../config/constants';
import type { FullTestFilter, QcStatus, ScheduleStatus } from '../types/qc';
import { MultiSelectFilter } from './MultiSelectFilter';

export interface MultiFilterBarProps {
  filterGas: string[];
  onToggleGas: (v: string) => void;
  onClearGas: () => void;
  filterStatus: QcStatus[];
  onToggleStatus: (v: QcStatus) => void;
  onClearStatus: () => void;
  filterSchedule: ScheduleStatus[];
  onToggleSchedule: (v: ScheduleStatus) => void;
  onClearSchedule: () => void;
  filterFullTest: FullTestFilter[];
  onToggleFullTest: (v: FullTestFilter) => void;
  onClearFullTest: () => void;
  filterSupply: string[];
  onToggleSupply: (v: string) => void;
  onClearSupply: () => void;
  filterTower: string[];
  onToggleTower: (v: string) => void;
  onClearTower: () => void;
  filterFloor: string[];
  onToggleFloor: (v: string) => void;
  onClearFloor: () => void;
  onResetAllFilters: () => void;
  hasExtraActiveFilter?: boolean;
  uniqueSupplies: string[];
  uniqueTowers: string[];
  uniqueFloors: string[];
  uniqueGases?: string[];
  rightActions?: React.ReactNode;
}

type FilterMenuKey =
  | 'gas'
  | 'status'
  | 'schedule'
  | 'fullTest'
  | 'supply'
  | 'tower'
  | 'floor'
  | null;

export function MultiFilterBar({
  filterGas,
  onToggleGas,
  onClearGas,
  filterStatus,
  onToggleStatus,
  onClearStatus,
  filterSchedule,
  onToggleSchedule,
  onClearSchedule,
  filterFullTest,
  onToggleFullTest,
  onClearFullTest,
  filterSupply,
  onToggleSupply,
  onClearSupply,
  filterTower,
  onToggleTower,
  onClearTower,
  filterFloor,
  onToggleFloor,
  onClearFloor,
  onResetAllFilters,
  hasExtraActiveFilter = false,
  uniqueSupplies,
  uniqueTowers,
  uniqueFloors,
  uniqueGases,
  rightActions,
}: MultiFilterBarProps) {
  const [openFilterMenu, setOpenFilterMenu] = useState<FilterMenuKey>(null);
  const filterBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        openFilterMenu &&
        filterBarRef.current &&
        !filterBarRef.current.contains(event.target as Node)
      ) {
        setOpenFilterMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [openFilterMenu]);

  const hasActiveFilters =
    hasExtraActiveFilter ||
    filterGas.length > 0 ||
    filterStatus.length > 0 ||
    filterSchedule.length > 0 ||
    filterFullTest.length > 0 ||
    filterSupply.length > 0 ||
    filterTower.length > 0 ||
    filterFloor.length > 0;

  const gasOptions = uniqueGases ?? GAS_KEYS;

  return (
    <div
      ref={filterBarRef}
      className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs"
    >
      <span className="text-slate-500 font-semibold text-[11px]">多重篩選:</span>

      <MultiSelectFilter
        label="QC 狀態"
        options={STATUS_KEYS.map((sKey) => ({
          value: sKey,
          label: getStatusConfig(sKey).label,
          className: getStatusConfig(sKey).text,
        }))}
        selected={filterStatus}
        onToggle={(v) => onToggleStatus(v as QcStatus)}
        onClear={onClearStatus}
        isOpen={openFilterMenu === 'status'}
        onToggleOpen={() => setOpenFilterMenu(openFilterMenu === 'status' ? null : 'status')}
      />

      <MultiSelectFilter
        label="完成時效"
        options={SCHEDULE_STATUS_KEYS.map((k) => ({
          value: k,
          label: SCHEDULE_STATUS_MAP[k].label,
          className: SCHEDULE_STATUS_MAP[k].text,
        }))}
        selected={filterSchedule}
        onToggle={(v) => onToggleSchedule(v as ScheduleStatus)}
        onClear={onClearSchedule}
        isOpen={openFilterMenu === 'schedule'}
        onToggleOpen={() => setOpenFilterMenu(openFilterMenu === 'schedule' ? null : 'schedule')}
      />

      <MultiSelectFilter
        label="測試類型"
        options={FULL_TEST_FILTER_KEYS.map((k) => ({
          value: k,
          label: FULL_TEST_FILTER_MAP[k].label,
          className: FULL_TEST_FILTER_MAP[k].text,
        }))}
        selected={filterFullTest}
        onToggle={(v) => onToggleFullTest(v as FullTestFilter)}
        onClear={onClearFullTest}
        isOpen={openFilterMenu === 'fullTest'}
        onToggleOpen={() => setOpenFilterMenu(openFilterMenu === 'fullTest' ? null : 'fullTest')}
      />

      <div className="flex flex-wrap items-center gap-1.5">
        <MultiSelectFilter
          label="大樓/座"
          widthClass="w-52"
          options={uniqueTowers.map((tw) => ({ value: tw, label: tw }))}
          selected={filterTower}
          onToggle={onToggleTower}
          onClear={onClearTower}
          isOpen={openFilterMenu === 'tower'}
          onToggleOpen={() => setOpenFilterMenu(openFilterMenu === 'tower' ? null : 'tower')}
          emptyText="暫無大樓資料"
        />

        <span className="text-slate-300 select-none font-semibold" aria-hidden="true">
          ›
        </span>

        <MultiSelectFilter
          label="樓層"
          options={uniqueFloors.map((fl) => ({ value: fl, label: fl }))}
          selected={filterFloor}
          onToggle={onToggleFloor}
          onClear={onClearFloor}
          isOpen={openFilterMenu === 'floor'}
          onToggleOpen={() => setOpenFilterMenu(openFilterMenu === 'floor' ? null : 'floor')}
          emptyText="暫無樓層資料"
        />

        <span className="text-slate-300 select-none font-semibold" aria-hidden="true">
          ›
        </span>

        <MultiSelectFilter
          label="AVSU"
          widthClass="w-60"
          options={uniqueSupplies.map((sup) => ({ value: sup, label: sup }))}
          selected={filterSupply}
          onToggle={onToggleSupply}
          onClear={onClearSupply}
          isOpen={openFilterMenu === 'supply'}
          onToggleOpen={() => setOpenFilterMenu(openFilterMenu === 'supply' ? null : 'supply')}
          emptyText="暫無 AVSU 資料"
        />

        <span className="text-slate-300 select-none font-semibold" aria-hidden="true">
          ›
        </span>

        <MultiSelectFilter
          label="氣體種類"
          options={gasOptions.map((gKey) => ({
            value: gKey,
            label: getGasConfig(gKey).name,
            className: getGasConfig(gKey).text,
          }))}
          selected={filterGas}
          onToggle={onToggleGas}
          onClear={onClearGas}
          isOpen={openFilterMenu === 'gas'}
          onToggleOpen={() => setOpenFilterMenu(openFilterMenu === 'gas' ? null : 'gas')}
          emptyText="暫無氣體資料"
        />
      </div>

      <div className="ml-auto flex items-center gap-2">
        {rightActions}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetAllFilters}
            className="text-rose-600 hover:underline text-[11px] font-medium"
          >
            重設所有篩選條件
          </button>
        )}
      </div>
    </div>
  );
}
