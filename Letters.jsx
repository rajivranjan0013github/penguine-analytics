import { useCallback, useEffect, useState } from 'react';
import {
  Bird,
  Calendar,
  Clock,
  Feather,
  Heart,
  Loader2,
  Mail,
  MailOpen,
  MapPin,
  Navigation,
  RefreshCw,
  Repeat,
  Send,
  TrendingUp,
  Type,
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
import { fetchLetterAnalytics } from './api';

const SENT_COLOR = '#6366f1';
const OPENED_COLOR = '#f59e0b';
const BAR_COLOR = '#6366f1';
const MUTED_COLOR = '#cbd5e1';

const PAPER_SWATCHES = {
  cream: '#f5ecd7',
  blush: '#f6d5d8',
  parchment: '#e8d7b0',
  white: '#ffffff',
};

const LABELS = {
  unset: 'Not set',
  pigeon: 'Pigeon',
  penguin: 'Penguin',
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  cream: 'Cream',
  blush: 'Blush',
  parchment: 'Parchment',
  white: 'White',
};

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

const formatHours = (hours) => {
  if (hours == null) return '—';
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 48) return `${Math.round(hours * 10) / 10} h`;
  return `${Math.round((hours / 24) * 10) / 10} days`;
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

const Card = ({ children, className = '' }) => (
  <div className={`rounded-2xl border border-slate-100 bg-white shadow-sm ${className}`}>
    {children}
  </div>
);

const SectionTitle = ({ icon: Icon, title, subtitle, color = 'text-indigo-500' }) => (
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

const Empty = ({ label = 'No letters in this period' }) => (
  <div className="flex h-full items-center justify-center text-xs font-semibold text-slate-400 py-12">
    {label}
  </div>
);

// Horizontal share bars with the value printed beside each one.
const ShareList = ({ items, swatches }) => {
  const max = Math.max(...items.map((item) => item.count), 1);
  if (!items.length) return <Empty />;
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.name}>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="flex items-center gap-2 font-semibold text-slate-700">
              {swatches && (
                <span
                  className="w-3.5 h-3.5 rounded border border-slate-300 flex-shrink-0"
                  style={{ background: swatches[item.name] || '#f1f5f9' }}
                />
              )}
              {LABELS[item.name] || item.name}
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
    </div>
  );
};

const VerticalBars = ({ data, dataKey = 'count', xKey = 'label', name = 'Letters', height = 'h-56', tickFormatter }) => (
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
    <span className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-bold flex items-center justify-center flex-shrink-0">
      {(user?.name || '?').slice(0, 1).toUpperCase()}
    </span>
  )
);

function Letters({ navigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [timeRange, setTimeRange] = useState(28);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetchLetterAnalytics(timeRange));
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        setError('Letter analytics could not be loaded. Please refresh.');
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
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <p className="text-sm font-semibold text-slate-500">Loading letter analytics…</p>
      </div>
    );
  }

  const metrics = data?.metrics || {};
  const trend = data?.trend || [];
  const routes = data?.routes || { distances: [] };
  const hasLetters = metrics.totalLetters > 0;
  const launchDate = metrics.firstLetterAt
    ? new Date(metrics.firstLetterAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
    : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Letters</h2>
          <p className="text-slate-500 text-sm">
            Slow letters couples send each other by bird: how many are written, opened and answered
            {launchDate && <> · {formatNumber(metrics.allTimeLetters)} letters since {launchDate}</>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/letter-couples')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold shadow-sm hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            <Heart className="w-4 h-4" /> View couples
          </button>
          <div className="flex items-center bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm hover:border-indigo-500 transition-colors">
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
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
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
          title="Letters Sent"
          value={formatNumber(metrics.totalLetters)}
          trend={metrics.changePercent}
          subText={`vs ${formatNumber(metrics.previousPeriodLetters)} in the previous ${timeRange} days`}
          icon={Send}
          color="bg-indigo-600"
        />
        <StatsCard
          title="Couples Writing"
          value={formatNumber(metrics.uniqueCouples)}
          subText={`${metrics.coupleAdoption || 0}% of ${formatNumber(metrics.activeCouples)} active couples · ${formatNumber(metrics.uniqueSenders)} writers`}
          icon={Heart}
          color="bg-rose-500"
        />
        <StatsCard
          title="Open Rate"
          value={`${metrics.openRate || 0}%`}
          subText={`${formatNumber(metrics.unopened)} delivered letters not opened yet`}
          icon={MailOpen}
          color="bg-emerald-500"
        />
        <StatsCard
          title="Both Partners Write"
          value={`${metrics.twoWayRate || 0}%`}
          subText={`${formatNumber(metrics.twoWayCouples)} couples write back and forth`}
          icon={Repeat}
          color="bg-sky-500"
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <MiniStat label="Typical time to open" value={formatHours(metrics.medianHoursToOpen)} hint="after delivery (median)" />
        <MiniStat label="Typical flight time" value={formatHours(metrics.medianFlightHours)} hint="sent to delivered (median)" />
        <MiniStat label="In flight now" value={formatNumber(metrics.inFlight)} hint="sent, not yet delivered" />
        <MiniStat label="Letters per couple" value={metrics.lettersPerCouple || 0} hint="among couples writing" />
        <MiniStat label="Typical length" value={`${formatNumber(metrics.medianLength || 0)} chars`} hint={`${formatNumber(metrics.recalled)} recalled`} />
      </div>

      <Card className="p-6">
        <div className="mb-6">
          <SectionTitle
            icon={TrendingUp}
            title="Letters per day"
            subtitle={`Letters sent and letters opened each day, India time (${timeRange} days)`}
            color="text-indigo-600"
          />
        </div>
        <div className="h-64">
          {hasLetters ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="lettersSentFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={SENT_COLOR} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={SENT_COLOR} stopOpacity={0} />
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
                <Area type="monotone" dataKey="sent" name="Sent" stroke={SENT_COLOR} strokeWidth={2} fill="url(#lettersSentFill)" />
                <Area type="monotone" dataKey="opened" name="Opened" stroke={OPENED_COLOR} strokeWidth={2} fill="none" />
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
            icon={Clock}
            title="How fast letters are opened"
            subtitle="Time from delivery to opening, for delivered letters"
            color="text-emerald-500"
          />
          <div className="mt-4">
            {hasLetters ? <VerticalBars data={data.timeToOpen} /> : <Empty />}
          </div>
        </Card>

        <Card className="p-6">
          <SectionTitle
            icon={Feather}
            title="When letters are written"
            subtitle="Letters sent by hour of day, India time"
            color="text-purple-500"
          />
          <div className="mt-4">
            {hasLetters ? (
              <VerticalBars data={data.sendHours} xKey="hour" tickFormatter={formatHour} />
            ) : <Empty />}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="p-6">
          <SectionTitle icon={Bird} title="Bird" subtitle="Which bird carries the letter" color="text-sky-500" />
          <div className="mt-5">
            <ShareList items={data?.birds || []} />
            {(data?.birds || []).length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100 space-y-1">
                {data.birds.map((bird) => (
                  <p key={bird.name} className="flex justify-between text-xs text-slate-500">
                    <span>{LABELS[bird.name] || bird.name} flight time</span>
                    <span className="font-semibold text-slate-700">{formatHours(bird.medianFlightHours)}</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card className="p-6">
          <SectionTitle icon={Mail} title="Paper" subtitle="Stationery couples choose" color="text-rose-500" />
          <div className="mt-5">
            <ShareList items={data?.papers || []} swatches={PAPER_SWATCHES} />
          </div>
        </Card>

        <Card className="p-6">
          <SectionTitle icon={Type} title="Text size" subtitle="Writing size picked for the letter" color="text-amber-500" />
          <div className="mt-5">
            <ShareList items={data?.textSizes || []} />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-6">
          <SectionTitle
            icon={Navigation}
            title="Distance travelled"
            subtitle={`Letters with a real route between both partners' locations: ${routes.realShare || 0}%`}
            color="text-teal-500"
          />
          <div className="mt-4">
            {routes.real ? <VerticalBars data={routes.distances} height="h-48" /> : <Empty label="No real routes in this period" />}
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
            <p className="flex items-center gap-1.5 text-slate-500">
              <MapPin className="w-3.5 h-3.5" />
              Typical distance
              <span className="font-bold text-slate-800 ml-auto">{routes.medianDistanceKm ?? '—'} km</span>
            </p>
            <p className="text-slate-500 flex">
              Decorative route
              <span className="font-bold text-slate-800 ml-auto">{formatNumber(routes.decorative)}</span>
            </p>
          </div>
        </Card>

        <Card className="p-6">
          <SectionTitle
            icon={Users}
            title="Letters per couple"
            subtitle="How many letters each writing couple sent"
            color="text-indigo-500"
          />
          <div className="mt-4">
            {hasLetters ? <VerticalBars data={data.coupleDepth} xKey="label" name="Couples" height="h-48" /> : <Empty />}
          </div>
        </Card>

        <Card className="p-6">
          <SectionTitle
            icon={Feather}
            title="Letter length"
            subtitle="Characters per letter"
            color="text-purple-500"
          />
          <div className="mt-4">
            {hasLetters ? <VerticalBars data={data.lengths} height="h-48" /> : <Empty />}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <SectionTitle
            icon={Send}
            title="Top letter writers"
            subtitle="Users who sent the most letters in this period"
            color="text-indigo-600"
          />
          <div className="mt-4 space-y-2">
            {(data?.topSenders || []).map((sender, index) => (
              <div key={String(sender.id)} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <span className="w-5 text-center font-bold text-slate-400">{index + 1}</span>
                <Avatar user={sender} />
                <span className="font-semibold text-slate-800 truncate flex-1">{sender.name}</span>
                <span className="text-slate-500">{sender.openRate}% opened</span>
                <span className="font-bold text-slate-800 w-16 text-right">{formatNumber(sender.sent)} letters</span>
              </div>
            ))}
            {!(data?.topSenders || []).length && <Empty />}
          </div>
        </Card>

        <Card className="p-6">
          <SectionTitle
            icon={Clock}
            title="Latest letters"
            subtitle="Most recent letters sent (letter text is not shown)"
            color="text-slate-600"
          />
          <div className="mt-4 space-y-2">
            {(data?.recentLetters || []).map((letter) => {
              const state = letter.readAt
                ? { label: 'Opened', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                : letter.status === 'flying'
                  ? { label: 'In flight', className: 'bg-sky-50 text-sky-700 border-sky-200' }
                  : { label: 'Delivered', className: 'bg-slate-100 text-slate-600 border-slate-200' };
              return (
                <div key={String(letter.id)} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                  <span
                    className="w-3.5 h-5 rounded-sm border border-slate-300 flex-shrink-0"
                    style={{ background: PAPER_SWATCHES[letter.paper] || '#f1f5f9' }}
                    title={`${LABELS[letter.paper] || 'No'} paper`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-800 truncate">
                      {letter.sender.name} <span className="text-slate-400 font-normal">to</span> {letter.recipient.name}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {LABELS[letter.bird] || letter.bird} · {formatNumber(letter.length)} chars · {formatDateTime(letter.sentAt)}
                    </p>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold flex-shrink-0 ${state.className}`}>
                    {state.label}
                  </span>
                </div>
              );
            })}
            {!(data?.recentLetters || []).length && <Empty />}
          </div>
        </Card>
      </div>
    </div>
  );
}

export default Letters;
