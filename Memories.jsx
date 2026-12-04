import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CalendarHeart,
  Camera,
  Clock,
  Heart,
  History,
  Image as ImageIcon,
  Images,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Repeat,
  Sparkles,
  Tag,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchMemoryAnalytics } from './api';
import { ICON_EMOJI } from './memoryIcons.js';

const MOMENT_COLOR = '#8b5cf6';
const SPECIAL_DATE_COLOR = '#f43f5e';
const BAR_COLOR = '#8b5cf6';
const MUTED_COLOR = '#cbd5e1';

const LABELS = {
  unset: 'Not set',
  special_date: 'Special date',
  memory: 'Memory',
  manual: 'Picked by user',
  exif: 'From photo (EXIF)',
  upload_time: 'Upload time',
};

const labelFor = (name) => LABELS[name]
  || name.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');

const tooltipStyle = {
  borderRadius: '12px',
  border: 'none',
  boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
  fontSize: '12px',
};

const formatNumber = (value = 0) => new Intl.NumberFormat('en-IN', {
  notation: value > 9999 ? 'compact' : 'standard',
  maximumFractionDigits: 1,
}).format(value || 0);

const formatDaysBack = (days) => {
  if (days == null) return '—';
  if (Math.abs(days) < 1) return 'same day';
  if (Math.abs(days) < 60) return `${Math.round(days)} days`;
  if (Math.abs(days) < 730) return `${Math.round(days / 30.4)} months`;
  return `${Math.round((days / 365) * 10) / 10} years`;
};

const formatHour = (hour) => {
  const suffix = hour < 12 ? 'am' : 'pm';
  return `${hour % 12 || 12}${suffix}`;
};

const formatDateTime = (value) => new Date(value).toLocaleString([], {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const formatDate = (value) => (value
  ? new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  : '—');

const Card = ({ children, className = '' }) => (
  <div className={`rounded-2xl border border-slate-100 bg-white shadow-sm ${className}`}>
    {children}
  </div>
);

const SectionTitle = ({ icon: Icon, title, subtitle, color = 'text-violet-500' }) => (
  <div className="flex items-center gap-2">
    <Icon className={`w-5 h-5 ${color}`} />
    <div>
      <h3 className="font-bold text-slate-800 text-sm">{title}</h3>
      {subtitle && <p className="text-xs text-slate-400 font-normal">{subtitle}</p>}
    </div>
  </div>
);

const StatsCard = ({ title, value, icon: Icon, color, subText, trend }) => (
  <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex items-start justify-between gap-3 hover:shadow-md transition-shadow">
    <div className="min-w-0 flex-1">
      <p className="text-slate-500 text-sm font-medium mb-1 truncate">{title}</p>
      <div className="flex items-baseline gap-2">
        <h3 className="text-2xl font-bold text-slate-800">{value}</h3>
        {trend != null && (
          <span className={`text-xs font-bold px-2 py-0.5 rounded-md border ${
            trend >= 0
              ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
              : 'bg-rose-50 text-rose-600 border-rose-200'
          }`}>
            {trend >= 0 ? '+' : ''}{trend}%
          </span>
        )}
      </div>
      {subText && <p className="text-xs mt-1 text-slate-400 font-normal">{subText}</p>}
    </div>
    <div className={`p-3 rounded-xl ${color} flex-shrink-0`}>
      <Icon className="w-5 h-5 text-white" />
    </div>
  </div>
);

const MiniStat = ({ label, value, hint }) => (
  <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-3">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
    <p className="text-lg font-bold text-slate-800 mt-0.5">{value}</p>
    {hint && <p className="text-[11px] text-slate-400">{hint}</p>}
  </div>
);

const Empty = ({ label = 'No memories in this period' }) => (
  <div className="flex h-full items-center justify-center text-xs font-semibold text-slate-400 py-12">
    {label}
  </div>
);

const ShareList = ({ items, withEmoji = false, limit }) => {
  const shown = limit ? items.slice(0, limit) : items;
  const max = Math.max(...shown.map((item) => item.count), 1);
  if (!shown.length) return <Empty />;
  return (
    <div className="space-y-3">
      {shown.map((item) => (
        <div key={item.name}>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="flex items-center gap-2 font-semibold text-slate-700">
              {withEmoji && <span className="w-4 text-center">{ICON_EMOJI[item.name] || '•'}</span>}
              {labelFor(item.name)}
            </span>
            <span className="font-bold text-slate-800">
              {formatNumber(item.count)}
              <span className="font-normal text-slate-400 ml-1">({item.share}%)</span>
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full"
              style={{ width: `${Math.max((item.count / max) * 100, item.count ? 3 : 0)}%`, background: BAR_COLOR }}
            />
          </div>
        </div>
      ))}
      {limit && items.length > limit && (
        <p className="text-[11px] text-slate-400 pt-1">+ {items.length - limit} more icons</p>
      )}
    </div>
  );
};

const VerticalBars = ({ data, dataKey = 'count', xKey = 'label', name = 'Entries', height = 'h-56', tickFormatter }) => (
  <div className={height}>
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 16, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#f1f5f9" strokeDasharray="3 3" />
        <XAxis
          dataKey={xKey}
          stroke="#94a3b8"
          fontSize={10}
          tickLine={false}
          axisLine={false}
          tickFormatter={tickFormatter}
          interval="preserveStartEnd"
        />
        <YAxis width={40} stroke="#94a3b8" fontSize={10} allowDecimals={false} axisLine={false} tickLine={false} />
        <Tooltip
          contentStyle={tooltipStyle}
          cursor={{ fill: '#f8fafc' }}
          labelFormatter={tickFormatter}
          formatter={(value) => [formatNumber(value), name]}
        />
        <Bar
          dataKey={dataKey}
          name={name}
          radius={[4, 4, 0, 0]}
          maxBarSize={36}
          label={data.length <= 8 ? { position: 'top', fontSize: 10, fill: '#475569' } : false}
        >
          {data.map((entry) => (
            <Cell key={entry[xKey]} fill={entry.muted ? MUTED_COLOR : BAR_COLOR} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>
);

const Avatar = ({ user }) => (
  user?.avatar ? (
    <img src={user.avatar} alt="" className="w-7 h-7 rounded-full object-cover flex-shrink-0 bg-slate-100" />
  ) : (
    <span className="w-7 h-7 rounded-full bg-violet-100 text-violet-700 text-[11px] font-bold flex items-center justify-center flex-shrink-0">
      {(user?.name || '?').slice(0, 1).toUpperCase()}
    </span>
  )
);

function Memories({ navigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [timeRange, setTimeRange] = useState(28);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetchMemoryAnalytics(timeRange));
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        setError('Memory analytics could not be loaded. Please refresh.');
      }
    } finally {
      setLoading(false);
    }
  }, [timeRange]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
        <p className="text-sm font-semibold text-slate-500">Loading memory analytics…</p>
      </div>
    );
  }

  const metrics = data?.metrics || {};
  const trend = data?.trend || [];
  const hasMemories = metrics.totalMemories > 0;
  const launchDate = metrics.firstMemoryAt ? formatDate(metrics.firstMemoryAt) : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Memories</h2>
          <p className="text-slate-500 text-sm">
            Moments and special dates couples save to their shared timeline
            {launchDate && <> · {formatNumber(metrics.allTimeMemories)} entries since {launchDate}</>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/memory-couples')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-600 text-white text-sm font-bold shadow-sm hover:bg-violet-700 transition-colors cursor-pointer"
          >
            <Heart className="w-4 h-4" /> View couples
          </button>
          <div className="flex items-center bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm hover:border-violet-500 transition-colors">
            <Calendar className="w-4 h-4 text-slate-400 mr-2" />
            <select
              aria-label="Time period"
              value={timeRange}
              onChange={(e) => setTimeRange(Number(e.target.value))}
              className="appearance-none bg-transparent pr-8 text-sm font-bold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value={7}>Last 7 Days</option>
              <option value={28}>Last 28 Days</option>
              <option value={90}>Last 90 Days</option>
              <option value={365}>Last 365 Days</option>
            </select>
          </div>
          <button
            type="button"
            onClick={load}
            aria-label="Refresh analytics"
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-violet-600' : ''}`} />
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="Entries Added"
          value={formatNumber(metrics.totalMemories)}
          trend={metrics.changePercent}
          subText={`vs ${formatNumber(metrics.previousPeriodMemories)} in the previous ${timeRange} days`}
          icon={Images}
          color="bg-violet-600"
        />
        <StatsCard
          title="Couples Saving"
          value={formatNumber(metrics.uniqueCouples)}
          subText={`${metrics.coupleAdoption || 0}% of ${formatNumber(metrics.activeCouples)} active couples · ${formatNumber(metrics.uniqueCreators)} contributors`}
          icon={Heart}
          color="bg-rose-500"
        />
        <StatsCard
          title="With a Photo"
          value={`${metrics.photoRate || 0}%`}
          subText={`${formatNumber(metrics.photos)} entries have a photo attached`}
          icon={Camera}
          color="bg-emerald-500"
        />
        <StatsCard
          title="Both Partners Add"
          value={`${metrics.twoWayRate || 0}%`}
          subText={`${formatNumber(metrics.twoWayCouples)} couples where both contribute`}
          icon={Repeat}
          color="bg-sky-500"
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <MiniStat label="Special dates" value={formatNumber(metrics.specialDates)} hint={`${formatNumber(metrics.moments)} memories`} />
        <MiniStat label="With caption" value={`${metrics.captionRate || 0}%`} hint={`${formatNumber(metrics.captioned)} entries`} />
        <MiniStat label="Entries per couple" value={metrics.memoriesPerCouple || 0} hint="among couples saving" />
        <MiniStat label="Typical look-back" value={formatDaysBack(metrics.medianDaysBack)} hint="moment date to added (median)" />
        <MiniStat label="Deleted" value={formatNumber(metrics.deletedInPeriod)} hint="entries removed in this period" />
      </div>

      <Card className="p-6">
        <div className="mb-6">
          <SectionTitle
            icon={TrendingUp}
            title="Entries per day"
            subtitle={`Memories and special dates added each day, India time (${timeRange} days)`}
            color="text-violet-600"
          />
        </div>
        <div className="h-64">
          {hasMemories ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="memoriesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={MOMENT_COLOR} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={MOMENT_COLOR} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#f1f5f9" strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  stroke="#94a3b8"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => val?.split('-')?.slice(1)?.reverse()?.join('/') || val}
                  minTickGap={timeRange > 30 ? 40 : 20}
                />
                <YAxis width={35} stroke="#94a3b8" fontSize={10} allowDecimals={false} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} labelClassName="font-bold text-slate-800 text-xs" />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Area type="monotone" dataKey="memories" name="Memories" stroke={MOMENT_COLOR} strokeWidth={2} fill="url(#memoriesFill)" />
                <Area type="monotone" dataKey="specialDates" name="Special dates" stroke={SPECIAL_DATE_COLOR} strokeWidth={2} fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <Empty />
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <SectionTitle
            icon={History}
            title="How far back"
            subtitle="Time between the moment's date and when it was added"
            color="text-emerald-500"
          />
          <div className="mt-4">
            {hasMemories ? <VerticalBars data={data.daysBack} /> : <Empty />}
          </div>
        </Card>

        <Card className="p-6">
          <SectionTitle
            icon={Clock}
            title="When memories are added"
            subtitle="Entries added by hour of day, India time"
            color="text-purple-500"
          />
          <div className="mt-4">
            {hasMemories ? (
              <VerticalBars data={data.addHours} xKey="hour" tickFormatter={formatHour} />
            ) : <Empty />}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="p-6">
          <SectionTitle icon={Sparkles} title="Icon" subtitle="Icon chosen for each entry" color="text-amber-500" />
          <div className="mt-5">
            <ShareList items={data?.icons || []} withEmoji limit={10} />
          </div>
        </Card>

        <Card className="p-6">
          <SectionTitle icon={Tag} title="Entry type" subtitle="Special date or memory" color="text-rose-500" />
          <div className="mt-5">
            <ShareList items={data?.entryTypes || []} />
          </div>
          <div className="mt-6 pt-4 border-t border-slate-100">
            <SectionTitle icon={CalendarHeart} title="Date source" subtitle="Where the moment's date came from" color="text-sky-500" />
            <div className="mt-4">
              <ShareList items={data?.dateSources || []} />
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <SectionTitle
            icon={Users}
            title="Entries per couple"
            subtitle="How many entries each saving couple added"
            color="text-violet-500"
          />
          <div className="mt-4">
            {hasMemories ? <VerticalBars data={data.coupleDepth} name="Couples" height="h-48" /> : <Empty />}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <SectionTitle
            icon={Images}
            title="Top contributors"
            subtitle="Users who added the most entries in this period"
            color="text-violet-600"
          />
          <div className="mt-4 space-y-2">
            {(data?.topCreators || []).map((creator, index) => (
              <div key={String(creator.id)} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <span className="w-5 text-center font-bold text-slate-400">{index + 1}</span>
                <Avatar user={creator} />
                <span className="font-semibold text-slate-800 truncate flex-1">{creator.name}</span>
                <span className="text-slate-500">{creator.photoRate}% with photo</span>
                <span className="font-bold text-slate-800 w-16 text-right">{formatNumber(creator.added)} added</span>
              </div>
            ))}
            {!(data?.topCreators || []).length && <Empty />}
          </div>
        </Card>

        <Card className="p-6">
          <SectionTitle
            icon={Clock}
            title="Latest entries"
            subtitle="Most recent entries added (titles, captions and photos are not shown)"
            color="text-slate-600"
          />
          <div className="mt-4 space-y-2">
            {(data?.recentMemories || []).map((memory) => (
              <div key={String(memory.id)} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center flex-shrink-0 text-sm">
                  {ICON_EMOJI[memory.iconKey] || '•'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-800 truncate">
                    {memory.creator.name}
                    <span className="text-slate-400 font-normal"> added a </span>
                    {memory.entryType === 'special_date' ? 'special date' : 'memory'}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Moment {formatDate(memory.capturedAt)} · added {formatDateTime(memory.createdAt)}
                  </p>
                </div>
                <span className="flex items-center gap-1 flex-shrink-0 text-slate-400">
                  {memory.hasPhoto && <ImageIcon className="w-3.5 h-3.5" aria-label="Has photo" />}
                  {memory.hasCaption && <MessageSquareText className="w-3.5 h-3.5" aria-label="Has caption" />}
                </span>
              </div>
            ))}
            {!(data?.recentMemories || []).length && <Empty />}
          </div>
        </Card>
      </div>
    </div>
  );
}

export default Memories;
