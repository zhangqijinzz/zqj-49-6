import * as React from 'react';
import {
  GitCompare,
  Calendar,
  ArrowDown,
  ArrowUp,
  Minus,
  ListOrdered,
  Star,
  Moon,
  Clock,
  Tag,
  BarChart3,
  Volume2,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  RefreshCw,
} from 'lucide-react';
import { format, parseISO, subDays, isWithinInterval } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  type TooltipProps,
} from 'recharts';
import { useRecordsStore } from '@/store/useRecordsStore';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { getImpactTagById } from '@/constants/impactTags';
import { isNightTime, getDurationText } from '@/utils/dateUtils';
import { cn } from '@/lib/utils';
import type { NoiseRecord, TagStats } from '@/types';

interface PeriodStats {
  totalCount: number;
  avgIntensity: number;
  nightCount: number;
  nightRatio: number;
  totalMinutes: number;
  tagStats: TagStats[];
  records: NoiseRecord[];
}

interface PeriodConfig {
  start: string;
  end: string;
  label: string;
}

const PRESET_PERIODS = [
  { key: 'last_7', label: '最近7天', days: 7 },
  { key: 'last_14', label: '最近14天', days: 14 },
  { key: 'last_30', label: '最近30天', days: 30 },
];

const colorClassToHex: Record<string, string> = {
  'bg-indigo-100': '#6366f1',
  'bg-blue-100': '#3b82f6',
  'bg-orange-100': '#f97316',
  'bg-red-100': '#ef4444',
  'bg-rose-100': '#f43f5e',
  'bg-purple-100': '#a855f7',
  'bg-pink-100': '#ec4899',
  'bg-cyan-100': '#06b6d4',
  'bg-amber-100': '#f59e0b',
  'bg-yellow-100': '#eab308',
  'bg-green-100': '#22c55e',
  'bg-gray-100': '#6b7280',
  'bg-emerald-100': '#10b981',
  'bg-teal-100': '#14b8a6',
  'bg-sky-100': '#0ea5e9',
  'bg-violet-100': '#8b5cf6',
  'bg-fuchsia-100': '#d946ef',
};

const getTagColorHex = (colorClass: string): string => {
  for (const key of Object.keys(colorClassToHex)) {
    if (colorClass.includes(key)) return colorClassToHex[key];
  }
  return '#64748b';
};

const calculatePeriodStats = (records: NoiseRecord[]): PeriodStats => {
  const totalCount = records.length;
  const totalMinutes = records.reduce((sum, r) => sum + r.durationMinutes, 0);
  const avgIntensity =
    totalCount > 0
      ? records.reduce((sum, r) => sum + r.intensity, 0) / totalCount
      : 0;
  const nightCount = records.filter((r) => isNightTime(r.startTime)).length;
  const nightRatio = totalCount > 0 ? (nightCount / totalCount) * 100 : 0;

  const tagMap = new Map<string, { count: number; color: string; name: string }>();
  records.forEach((r) => {
    r.impactTagIds.forEach((tid) => {
      const tag = getImpactTagById(tid);
      if (tag) {
        const existing = tagMap.get(tid);
        if (existing) {
          existing.count++;
        } else {
          tagMap.set(tid, { count: 1, color: tag.color, name: tag.name });
        }
      }
    });
  });

  const tagStats: TagStats[] = Array.from(tagMap.entries())
    .map(([tagId, data]) => ({
      tagId,
      tagName: data.name,
      count: data.count,
      color: data.color,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalCount,
    avgIntensity,
    nightCount,
    nightRatio,
    totalMinutes,
    tagStats,
    records,
  };
};

const filterRecordsByPeriod = (
  records: NoiseRecord[],
  start: string,
  end: string
): NoiseRecord[] => {
  const startDate = parseISO(start);
  const endDate = parseISO(end);
  return records.filter((r) => {
    const d = parseISO(r.date);
    return isWithinInterval(d, { start: startDate, end: endDate });
  });
};

interface TrendIndicatorProps {
  current: number;
  previous: number;
  format?: (v: number) => string;
  lowerIsBetter?: boolean;
}

const TrendIndicator: React.FC<TrendIndicatorProps> = ({
  current,
  previous,
  format = (v) => `${v}%`,
  lowerIsBetter = true,
}) => {
  if (previous === 0 && current === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-slate-400 text-xs font-medium">
        <Minus className="w-3 h-3" />
        无变化
      </span>
    );
  }

  if (previous === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-orange-600 text-xs font-medium">
        <AlertTriangle className="w-3 h-3" />
        新增
      </span>
    );
  }

  const change = ((current - previous) / previous) * 100;
  const isImproved = lowerIsBetter ? change < 0 : change > 0;
  const isSame = Math.abs(change) < 0.5;

  if (isSame) {
    return (
      <span className="inline-flex items-center gap-0.5 text-slate-500 text-xs font-medium">
        <Minus className="w-3 h-3" />
        基本持平
      </span>
    );
  }

  const Icon = change > 0 ? ArrowUp : ArrowDown;
  const colorClass = isImproved
    ? 'text-emerald-600 bg-emerald-50'
    : 'text-rose-600 bg-rose-50';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-xs font-semibold px-1.5 py-0.5 rounded',
        colorClass
      )}
    >
      <Icon className="w-3 h-3" />
      {format(Math.abs(change))}
      {isImproved ? ' 改善' : ' 加重'}
    </span>
  );
};

interface CompareStatCardProps {
  label: string;
  icon: React.ReactNode;
  periodA: number | string;
  periodB: number | string;
  periodANumeric?: number;
  periodBNumeric?: number;
  unit?: string;
  lowerIsBetter?: boolean;
  colorScheme?: 'primary' | 'accent' | 'warning' | 'success';
}

const CompareStatCard: React.FC<CompareStatCardProps> = ({
  label,
  icon,
  periodA,
  periodB,
  periodANumeric,
  periodBNumeric,
  unit,
  lowerIsBetter = true,
  colorScheme = 'primary',
}) => {
  const colorMap = {
    primary: 'from-primary-50 to-primary-100/50 text-primary border-primary-100',
    accent: 'from-accent-50 to-accent-100/50 text-accent border-accent-100',
    warning: 'from-orange-50 to-orange-100/50 text-orange-600 border-orange-100',
    success: 'from-emerald-50 to-emerald-100/50 text-emerald-600 border-emerald-100',
  };

  const iconBgMap = {
    primary: 'bg-primary/10 text-primary',
    accent: 'bg-accent/10 text-accent',
    warning: 'bg-orange-100 text-orange-600',
    success: 'bg-emerald-100 text-emerald-600',
  };

  const numA = periodANumeric ?? (typeof periodA === 'number' ? periodA : 0);
  const numB = periodBNumeric ?? (typeof periodB === 'number' ? periodB : 0);

  return (
    <Card className="overflow-hidden border border-slate-100">
      <CardContent className="p-0">
        <div
          className={cn(
            'bg-gradient-to-br p-4 border-b',
            colorMap[colorScheme]
          )}
        >
          <div className="flex items-center gap-2">
            <div
              className={cn(
                'w-8 h-8 rounded-lg flex items-center justify-center',
                iconBgMap[colorScheme]
              )}
            >
              {icon}
            </div>
            <span className="font-medium text-sm">{label}</span>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x divide-slate-100">
          <div className="p-4">
            <div className="text-[11px] text-slate-400 uppercase tracking-wide mb-1">
              对比时段 A
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold text-slate-900">{periodA}</span>
              {unit && (
                <span className="text-xs text-slate-500 font-medium">
                  {unit}
                </span>
              )}
            </div>
          </div>
          <div className="p-4">
            <div className="text-[11px] text-slate-400 uppercase tracking-wide mb-1">
              对比时段 B
            </div>
            <div className="flex items-baseline gap-1 mb-1.5">
              <span className="text-2xl font-bold text-slate-900">{periodB}</span>
              {unit && (
                <span className="text-xs text-slate-500 font-medium">
                  {unit}
                </span>
              )}
            </div>
            <TrendIndicator
              current={numB}
              previous={numA}
              lowerIsBetter={lowerIsBetter}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

const CustomBarTooltip: React.FC<
  TooltipProps<number, string>
> = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-xl p-3 shadow-lg bg-white border border-slate-100 min-w-[180px]">
      <p className="text-xs font-semibold text-slate-900 mb-2">{label}</p>
      <div className="space-y-1.5">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <div
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span className="text-xs text-slate-500">{entry.name}</span>
            </div>
            <span className="text-xs font-semibold text-slate-900">
              {entry.value} 次
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

interface PeriodSelectorProps {
  title: string;
  accent: 'A' | 'B';
  period: PeriodConfig;
  onChange: (period: PeriodConfig) => void;
}

const PeriodSelector: React.FC<PeriodSelectorProps> = ({
  title,
  accent,
  period,
  onChange,
}) => {
  const [showPresets, setShowPresets] = React.useState(false);
  const accentColors = {
    A: {
      badge: 'bg-sky-100 text-sky-700',
      ring: 'focus:ring-sky-300 focus:border-sky-400',
      presetActive: 'bg-sky-50 text-sky-700',
    },
    B: {
      badge: 'bg-violet-100 text-violet-700',
      ring: 'focus:ring-violet-300 focus:border-violet-400',
      presetActive: 'bg-violet-50 text-violet-700',
    },
  };
  const colors = accentColors[accent];

  const applyPreset = (days: number) => {
    const end = new Date();
    const start = subDays(end, days - 1);
    onChange({
      start: format(start, 'yyyy-MM-dd'),
      end: format(end, 'yyyy-MM-dd'),
      label: period.label,
    });
    setShowPresets(false);
  };

  const swapToPreviousWeek = () => {
    const currentStart = parseISO(period.start);
    const currentEnd = parseISO(period.end);
    const daysDiff = Math.ceil(
      (currentEnd.getTime() - currentStart.getTime()) / (1000 * 60 * 60 * 24)
    );
    const newEnd = subDays(currentStart, 1);
    const newStart = subDays(newEnd, daysDiff);
    onChange({
      start: format(newStart, 'yyyy-MM-dd'),
      end: format(newEnd, 'yyyy-MM-dd'),
      label: period.label,
    });
  };

  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2 mb-2">
        <span
          className={cn(
            'inline-flex items-center justify-center w-5 h-5 rounded text-[11px] font-bold',
            colors.badge
          )}
        >
          {accent}
        </span>
        <span className="text-sm font-medium text-slate-700">{title}</span>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <button
            onClick={() => setShowPresets(!showPresets)}
            className="w-full flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-lg hover:border-slate-300 hover:bg-slate-50 transition-colors bg-white text-left text-sm"
          >
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-slate-600 truncate">
              {period.start} ~ {period.end}
            </span>
            <ChevronDown
              className={cn(
                'w-4 h-4 text-slate-400 shrink-0 ml-auto transition-transform',
                showPresets && 'rotate-180'
              )}
            />
          </button>
          {showPresets && (
            <div className="absolute top-full left-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-20 w-full">
              {PRESET_PERIODS.map((p) => (
                <button
                  key={p.key}
                  onClick={() => applyPreset(p.days)}
                  className="w-full px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50 flex items-center justify-between"
                >
                  <span>{p.label}</span>
                </button>
              ))}
              <div className="border-t border-slate-100 my-1" />
              <button
                onClick={swapToPreviousWeek}
                className="w-full px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50 flex items-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                向前移动一周
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1">
            <input
              type="date"
              value={period.start}
              onChange={(e) =>
                onChange({ ...period, start: e.target.value })
              }
              className={cn(
                'px-2.5 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 w-full',
                colors.ring
              )}
            />
          </div>
          <span className="text-slate-400 text-sm">—</span>
          <div className="flex items-center gap-1">
            <input
              type="date"
              value={period.end}
              onChange={(e) =>
                onChange({ ...period, end: e.target.value })
              }
              className={cn(
                'px-2.5 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 w-full',
                colors.ring
              )}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

const CompareView: React.FC = () => {
  const { records } = useRecordsStore();

  const today = new Date();
  const lastWeekStart = subDays(today, 13);
  const lastWeekEnd = subDays(today, 7);
  const thisWeekStart = subDays(today, 6);

  const [periodA, setPeriodA] = React.useState<PeriodConfig>({
    start: format(lastWeekStart, 'yyyy-MM-dd'),
    end: format(lastWeekEnd, 'yyyy-MM-dd'),
    label: '投诉前（上周）',
  });

  const [periodB, setPeriodB] = React.useState<PeriodConfig>({
    start: format(thisWeekStart, 'yyyy-MM-dd'),
    end: format(today, 'yyyy-MM-dd'),
    label: '投诉后（本周）',
  });

  const [labelA, setLabelA] = React.useState('投诉前（上周）');
  const [labelB, setLabelB] = React.useState('投诉后（本周）');

  const statsA = React.useMemo(() => {
    const filtered = filterRecordsByPeriod(records, periodA.start, periodA.end);
    return calculatePeriodStats(filtered);
  }, [records, periodA.start, periodA.end]);

  const statsB = React.useMemo(() => {
    const filtered = filterRecordsByPeriod(records, periodB.start, periodB.end);
    return calculatePeriodStats(filtered);
  }, [records, periodB.start, periodB.end]);

  const tagCompareData = React.useMemo(() => {
    const allTagIds = new Set<string>();
    statsA.tagStats.forEach((t) => allTagIds.add(t.tagId));
    statsB.tagStats.forEach((t) => allTagIds.add(t.tagId));

    const result = Array.from(allTagIds)
      .map((tagId) => {
        const tagA = statsA.tagStats.find((t) => t.tagId === tagId);
        const tagB = statsB.tagStats.find((t) => t.tagId === tagId);
        const tagInfo = getImpactTagById(tagId);
        return {
          tagId,
          tagName: tagInfo?.name || tagId,
          color: tagInfo ? getTagColorHex(tagInfo.color) : '#64748b',
          periodA: tagA?.count || 0,
          periodB: tagB?.count || 0,
          total: (tagA?.count || 0) + (tagB?.count || 0),
        };
      })
      .sort((a, b) => b.total - a.total);

    return result;
  }, [statsA.tagStats, statsB.tagStats]);

  const formatPeriodRange = (start: string, end: string) => {
    const s = parseISO(start);
    const e = parseISO(end);
    if (start === end) {
      return format(s, 'yyyy年M月d日', { locale: zhCN });
    }
    return `${format(s, 'yyyy年M月d日', { locale: zhCN })} — ${format(e, 'M月d日', { locale: zhCN })}`;
  };

  const hasTagData = tagCompareData.some((d) => d.periodA > 0 || d.periodB > 0);

  return (
    <div className="space-y-6 animate-fade-in-up" style={{ opacity: 0, animationDelay: '50ms' }}>
      <section>
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-5">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <GitCompare className="w-7 h-7 text-primary" />
              时段对比分析
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              选择两个时间范围进行对比，直观展示投诉前后的噪音变化趋势
            </p>
          </div>
        </div>

        <Card className="bg-gradient-to-br from-slate-50 to-white">
          <CardContent className="p-5 space-y-5">
            <div className="flex flex-col lg:flex-row gap-6">
              <PeriodSelector
                title="对比时段 A"
                accent="A"
                period={{ ...periodA, label: labelA }}
                onChange={(p) => {
                  setPeriodA({ start: p.start, end: p.end, label: labelA });
                }}
              />
              <div className="hidden lg:flex items-center justify-center">
                <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
                  <GitCompare className="w-5 h-5 text-slate-400" />
                </div>
              </div>
              <PeriodSelector
                title="对比时段 B"
                accent="B"
                period={{ ...periodB, label: labelB }}
                onChange={(p) => {
                  setPeriodB({ start: p.start, end: p.end, label: labelB });
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="text-[11px] text-slate-400 uppercase tracking-wide block mb-1.5">
                  时段 A 名称
                </label>
                <input
                  type="text"
                  value={labelA}
                  onChange={(e) => setLabelA(e.target.value)}
                  placeholder="例如：投诉前一周"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-300 focus:border-sky-400"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 uppercase tracking-wide block mb-1.5">
                  时段 B 名称
                </label>
                <input
                  type="text"
                  value={labelB}
                  onChange={(e) => setLabelB(e.target.value)}
                  placeholder="例如：投诉后一周"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-300 focus:border-violet-400"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" />
            核心指标对比
          </h2>
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-sky-500" />
              <span className="text-slate-500">{labelA}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-violet-500" />
              <span className="text-slate-500">{labelB}</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <CompareStatCard
            label="事件次数"
            icon={<ListOrdered className="w-4 h-4" />}
            periodA={statsA.totalCount}
            periodB={statsB.totalCount}
            unit="次"
            colorScheme="primary"
            lowerIsBetter
          />
          <CompareStatCard
            label="平均强度"
            icon={<Star className="w-4 h-4" />}
            periodA={statsA.avgIntensity.toFixed(1)}
            periodB={statsB.avgIntensity.toFixed(1)}
            periodANumeric={statsA.avgIntensity}
            periodBNumeric={statsB.avgIntensity}
            unit="/ 5"
            colorScheme="accent"
            lowerIsBetter
          />
          <CompareStatCard
            label="夜间打扰占比"
            icon={<Moon className="w-4 h-4" />}
            periodA={`${statsA.nightRatio.toFixed(0)}`}
            periodB={`${statsB.nightRatio.toFixed(0)}`}
            periodANumeric={statsA.nightRatio}
            periodBNumeric={statsB.nightRatio}
            unit="%"
            colorScheme="warning"
            lowerIsBetter
          />
          <CompareStatCard
            label="累计受扰时长"
            icon={<Clock className="w-4 h-4" />}
            periodA={getDurationText(statsA.totalMinutes)}
            periodB={getDurationText(statsB.totalMinutes)}
            periodANumeric={statsA.totalMinutes}
            periodBNumeric={statsB.totalMinutes}
            colorScheme="success"
            lowerIsBetter
          />
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-4">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-sky-100 text-sky-700 text-[11px] font-bold">
                A
              </span>
              <h3 className="font-semibold text-slate-800">{labelA}</h3>
            </div>
            <p className="text-sm text-slate-500 mb-4">
              {formatPeriodRange(periodA.start, periodA.end)}
            </p>
            <div className="space-y-3">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-sm text-slate-500">记录数</span>
                <span className="text-sm font-semibold text-slate-900">
                  {statsA.totalCount} 条
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-sm text-slate-500">夜间事件</span>
                <span className="text-sm font-semibold text-orange-600">
                  {statsA.nightCount} 次
                  <span className="text-xs text-slate-400 font-normal ml-1">
                    ({statsA.nightRatio.toFixed(0)}%)
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-sm text-slate-500">平均强度</span>
                <span className="text-sm font-semibold text-amber-600">
                  {'★'.repeat(Math.round(statsA.avgIntensity))}
                  {'☆'.repeat(5 - Math.round(statsA.avgIntensity))}
                  <span className="ml-1 text-slate-700">
                    {statsA.avgIntensity.toFixed(1)}
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-sm text-slate-500">累计时长</span>
                <span className="text-sm font-semibold text-slate-900">
                  {getDurationText(statsA.totalMinutes)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-4">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-violet-100 text-violet-700 text-[11px] font-bold">
                B
              </span>
              <h3 className="font-semibold text-slate-800">{labelB}</h3>
            </div>
            <p className="text-sm text-slate-500 mb-4">
              {formatPeriodRange(periodB.start, periodB.end)}
            </p>
            <div className="space-y-3">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-sm text-slate-500">记录数</span>
                <span className="text-sm font-semibold text-slate-900">
                  {statsB.totalCount} 条
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-sm text-slate-500">夜间事件</span>
                <span className="text-sm font-semibold text-orange-600">
                  {statsB.nightCount} 次
                  <span className="text-xs text-slate-400 font-normal ml-1">
                    ({statsB.nightRatio.toFixed(0)}%)
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-sm text-slate-500">平均强度</span>
                <span className="text-sm font-semibold text-amber-600">
                  {'★'.repeat(Math.round(statsB.avgIntensity))}
                  {'☆'.repeat(5 - Math.round(statsB.avgIntensity))}
                  <span className="ml-1 text-slate-700">
                    {statsB.avgIntensity.toFixed(1)}
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-sm text-slate-500">累计时长</span>
                <span className="text-sm font-semibold text-slate-900">
                  {getDurationText(statsB.totalMinutes)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      <section>
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Tag className="w-4 h-4 text-primary" />
                </div>
                <CardTitle className="text-base">影响标签分布对比</CardTitle>
              </div>
              <span className="text-xs text-slate-400">
                共 {tagCompareData.length} 种影响类型
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <div style={{ width: '100%', height: Math.max(260, tagCompareData.length * 50 + 80) }}>
              {hasTagData ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={tagCompareData}
                    layout="vertical"
                    margin={{ top: 10, right: 30, left: 90, bottom: 10 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#f1f5f9"
                      horizontal={true}
                      vertical={false}
                    />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                    />
                    <YAxis
                      dataKey="tagName"
                      type="category"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      width={85}
                    />
                    <Tooltip
                      content={<CustomBarTooltip />}
                      cursor={{ fill: '#f8fafc' }}
                    />
                    <Legend
                      formatter={(value) => (
                        <span className="text-xs text-slate-600">{value}</span>
                      )}
                    />
                    <Bar
                      dataKey="periodA"
                      name={labelA}
                      fill="#0ea5e9"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={24}
                    />
                    <Bar
                      dataKey="periodB"
                      name={labelB}
                      fill="#8b5cf6"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={24}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-center">
                  <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-3">
                    <Volume2 className="w-5 h-5 text-slate-400" />
                  </div>
                  <p className="text-sm text-slate-500 font-medium">暂无对比数据</p>
                  <p className="text-xs text-slate-400 mt-1">
                    所选时段内暂无噪音记录
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </section>

      {hasTagData && (
        <section>
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4 text-accent" />
                </div>
                <CardTitle className="text-base">变化明细</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="text-left py-2.5 px-3 font-medium text-slate-600">
                        影响类型
                      </th>
                      <th className="text-center py-2.5 px-3 font-medium text-slate-600">
                        {labelA}
                      </th>
                      <th className="text-center py-2.5 px-3 font-medium text-slate-600">
                        {labelB}
                      </th>
                      <th className="text-center py-2.5 px-3 font-medium text-slate-600">
                        变化量
                      </th>
                      <th className="text-right py-2.5 px-3 font-medium text-slate-600">
                        变化趋势
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {tagCompareData.map((row) => {
                      const diff = row.periodB - row.periodA;
                      const isBetter = diff < 0;
                      const isSame = diff === 0;
                      return (
                        <tr
                          key={row.tagId}
                          className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors"
                        >
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <div
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: row.color }}
                              />
                              <span className="text-slate-800 font-medium">
                                {row.tagName}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-700 tabular-nums">
                            {row.periodA}
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-700 tabular-nums">
                            {row.periodB}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums">
                            <span
                              className={cn(
                                'font-semibold',
                                isBetter
                                  ? 'text-emerald-600'
                                  : isSame
                                    ? 'text-slate-400'
                                    : 'text-rose-600'
                              )}
                            >
                              {diff > 0 ? `+${diff}` : diff}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {row.periodA === 0 ? (
                              <span className="inline-flex items-center gap-0.5 text-xs font-medium text-orange-600">
                                <AlertTriangle className="w-3 h-3" />
                                新增
                              </span>
                            ) : isSame ? (
                              <span className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-400">
                                <Minus className="w-3 h-3" />
                                持平
                              </span>
                            ) : (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-0.5 text-xs font-semibold px-1.5 py-0.5 rounded',
                                  isBetter
                                    ? 'text-emerald-600 bg-emerald-50'
                                    : 'text-rose-600 bg-rose-50'
                                )}
                              >
                                {isBetter ? (
                                  <ArrowDown className="w-3 h-3" />
                                ) : (
                                  <ArrowUp className="w-3 h-3" />
                                )}
                                {Math.abs(
                                  ((row.periodB - row.periodA) / row.periodA) * 100
                                ).toFixed(0)}
                                %
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      <section className="text-center">
        <p className="text-xs text-slate-400">
          📌 对比数据可用于向物业、房东或相关部门展示投诉前后噪音环境的客观变化
        </p>
      </section>
    </div>
  );
};

CompareView.displayName = 'CompareView';

export default CompareView;
