import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Heart,
  Loader2,
  Mail,
  MailOpen,
  Repeat,
  Search,
  Send,
  X,
} from 'lucide-react';
import { fetchLetterCouples } from './api';

const PAGE_SIZE = 20;

const formatDate = (value) => (value
  ? new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  : '—');

const timeAgo = (value) => {
  if (!value) return '';
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 60) return `${Math.max(minutes, 1)} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
};

export const PartnerAvatar = ({ partner, size = 'w-9 h-9' }) => (
  partner?.avatar ? (
    <img src={partner.avatar} alt="" className={`${size} rounded-full object-cover bg-slate-100 ring-2 ring-white flex-shrink-0`} />
  ) : (
    <span className={`${size} rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center ring-2 ring-white flex-shrink-0`}>
      {(partner?.name || '?').slice(0, 1).toUpperCase()}
    </span>
  )
);

const StatPill = ({ icon: Icon, label, value }) => (
  <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
    <Icon className="w-5 h-5 text-indigo-500" />
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-lg font-bold text-slate-800">{value}</p>
    </div>
  </div>
);

function LetterCouples({ navigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [sort, setSort] = useState('recent');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetchLetterCouples({ page, limit: PAGE_SIZE, search: activeSearch, sort }));
    } catch (err) {
      if (err.message !== 'Unauthorized') setError('Couples could not be loaded. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, [page, activeSearch, sort]);

  useEffect(() => {
    load();
  }, [load]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setActiveSearch(search.trim());
  };

  const clearSearch = () => {
    setSearch('');
    setActiveSearch('');
    setPage(1);
  };

  const couples = data?.couples || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => navigate('/letters')}
            className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer mb-1"
          >
            ← Letters overview
          </button>
          <h2 className="text-2xl font-bold text-slate-800">Letter Couples</h2>
          <p className="text-slate-500 text-sm">Every couple that has sent a letter. Click a couple to read their letters.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={submitSearch} className="flex items-center bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm focus-within:border-indigo-500">
            <Search className="w-4 h-4 text-slate-400 mr-2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or email"
              aria-label="Search couples by partner name or email"
              className="bg-transparent text-sm font-medium text-slate-700 focus:outline-none w-48"
            />
            {activeSearch && (
              <button type="button" onClick={clearSearch} aria-label="Clear search" className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            )}
          </form>
          <div className="flex items-center bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm">
            <ArrowDownUp className="w-4 h-4 text-slate-400 mr-2" />
            <select
              aria-label="Sort couples"
              value={sort}
              onChange={(e) => { setSort(e.target.value); setPage(1); }}
              className="appearance-none bg-transparent pr-6 text-sm font-bold text-slate-700 focus:outline-none cursor-pointer"
            >
              <option value="recent">Latest letter</option>
              <option value="most">Most letters</option>
              <option value="oldest">First to write</option>
            </select>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatPill icon={Heart} label="Couples writing" value={data?.summary?.couples ?? '—'} />
        <StatPill icon={Repeat} label="Both partners write" value={data?.summary?.bothWrite ?? '—'} />
        <StatPill icon={Search} label={activeSearch ? `Matching “${activeSearch}”` : 'Showing'} value={pagination.total} />
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{error}</div>
      )}

      <div className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
        <div className="hidden md:grid grid-cols-[minmax(0,2.4fr)_repeat(3,minmax(0,1fr))_minmax(0,1.2fr)_24px] gap-4 px-5 py-3 text-[11px] font-bold uppercase tracking-wide text-slate-400 border-b border-slate-100">
          <span>Couple</span>
          <span>Letters</span>
          <span>Opened</span>
          <span>Status</span>
          <span>Latest letter</span>
          <span />
        </div>

        {loading && !data ? (
          <div className="flex items-center justify-center gap-3 py-20 text-sm font-semibold text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-600" /> Loading couples…
          </div>
        ) : (
          <ul className={`divide-y divide-slate-100 ${loading ? 'opacity-60' : ''}`}>
            {couples.map((couple) => (
              <li key={String(couple.coupleId)}>
                <button
                  type="button"
                  onClick={() => navigate(`/letter-couples/${couple.coupleId}`)}
                  className="w-full text-left grid grid-cols-2 md:grid-cols-[minmax(0,2.4fr)_repeat(3,minmax(0,1fr))_minmax(0,1.2fr)_24px] items-center gap-x-4 gap-y-2 px-5 py-3.5 hover:bg-indigo-50/40 transition-colors cursor-pointer"
                >
                  <div className="col-span-2 md:col-span-1 flex items-center gap-3 min-w-0">
                    <div className="flex -space-x-3">
                      {couple.partners.map((partner) => (
                        <PartnerAvatar key={String(partner.id)} partner={partner} />
                      ))}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 text-sm truncate">
                        {couple.partners.map((partner) => partner.name).join(' & ')}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {couple.partners.map((partner) => `${partner.name.split(' ')[0]} sent ${partner.sent}`).join(' · ')}
                      </p>
                    </div>
                  </div>
                  <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                    <Send className="w-3.5 h-3.5 text-indigo-400 md:hidden" />
                    {couple.totalLetters}
                    {couple.inFlight > 0 && (
                      <span className="text-[10px] font-semibold text-sky-600 bg-sky-50 border border-sky-200 rounded px-1.5 py-0.5">
                        {couple.inFlight} flying
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1.5 text-sm text-slate-600">
                    <MailOpen className="w-3.5 h-3.5 text-emerald-500 md:hidden" />
                    {couple.opened} of {couple.totalLetters}
                  </span>
                  <span>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                      couple.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}>
                      {couple.status === 'active' ? 'Together' : couple.status === 'unpaired' ? 'Unpaired' : couple.status}
                    </span>
                  </span>
                  <span className="text-xs text-slate-500">
                    <span className="block font-semibold text-slate-700">{timeAgo(couple.lastLetterAt)}</span>
                    first {formatDate(couple.firstLetterAt)}
                  </span>
                  <ChevronRight className="hidden md:block w-4 h-4 text-slate-300" />
                </button>
              </li>
            ))}
            {!couples.length && (
              <li className="py-16 text-center text-sm font-semibold text-slate-400">
                <Mail className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                {activeSearch ? 'No couples match this search' : 'No couples have sent letters yet'}
              </li>
            )}
          </ul>
        )}

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 text-xs text-slate-500">
            <span>Page {pagination.page} of {pagination.totalPages}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((value) => value - 1)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 hover:bg-slate-50 cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((value) => value + 1)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 hover:bg-slate-50 cursor-pointer disabled:cursor-default"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default LetterCouples;
