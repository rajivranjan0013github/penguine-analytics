import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarHeart,
  Camera,
  Clock,
  Eye,
  EyeOff,
  Heart,
  ImageOff,
  Loader2,
  Trash2,
} from 'lucide-react';
import { fetchMemoryCoupleDetails } from './api';
import { PartnerAvatar } from './LetterCouples.jsx';
import { ICON_EMOJI } from './memoryIcons.js';

const DATE_SOURCES = {
  manual: 'date picked by user',
  exif: 'date from photo',
  upload_time: 'date is upload time',
};

const formatDate = (value) => (value
  ? new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  : '—');

const formatDateTime = (value) => (value
  ? new Date(value).toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—');

const capitalize = (value) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : '');

function Photo({ memory }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl bg-slate-100 py-8 text-xs font-semibold text-slate-400">
        <ImageOff className="w-4 h-4" /> Photo could not be loaded
      </div>
    );
  }
  return (
    <a href={memory.imageUrl} target="_blank" rel="noreferrer noopener" className="block">
      <img
        src={memory.imageUrl}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full max-h-80 object-cover rounded-xl bg-slate-100"
        style={memory.width && memory.height ? { aspectRatio: `${memory.width} / ${memory.height}` } : undefined}
      />
    </a>
  );
}

function MemoryCard({ memory, revealed, onToggle }) {
  const isSpecialDate = memory.entryType === 'special_date';
  const hasContent = Boolean(memory.title || memory.caption || memory.imageUrl);

  return (
    <article className={`rounded-2xl border bg-white shadow-sm p-4 ${memory.deletedAt ? 'opacity-60 border-dashed border-slate-300' : 'border-slate-100'}`}>
      <div className="flex items-start gap-3">
        <span className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg flex-shrink-0 ${isSpecialDate ? 'bg-rose-50' : 'bg-violet-50'}`}>
          {ICON_EMOJI[memory.iconKey] || '•'}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-slate-800">{formatDate(memory.capturedAt)}</p>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
              isSpecialDate ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-violet-50 text-violet-700 border-violet-200'
            }`}>
              {isSpecialDate ? 'Special date' : 'Memory'}
            </span>
            {memory.imageUrl && <Camera className="w-3.5 h-3.5 text-slate-400" aria-label="Has photo" />}
            {memory.deletedAt && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md border bg-slate-100 text-slate-600 border-slate-200 flex items-center gap-1">
                <Trash2 className="w-3 h-3" /> Deleted {formatDate(memory.deletedAt)}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Added by {memory.creatorName} · {formatDateTime(memory.createdAt)}
            {memory.capturedAtSource && ` · ${DATE_SOURCES[memory.capturedAtSource] || memory.capturedAtSource}`}
          </p>
        </div>
        {revealed && hasContent && (
          <button type="button" onClick={onToggle} className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
            <EyeOff className="w-3 h-3" /> Hide
          </button>
        )}
      </div>

      {hasContent && (
        <div className="mt-3 sm:pl-[52px]">
          {revealed ? (
            <div className="space-y-2">
              {memory.title && <p className="font-semibold text-slate-800 break-words">{memory.title}</p>}
              {memory.caption && <p className="text-sm text-slate-600 whitespace-pre-wrap break-words">{memory.caption}</p>}
              {memory.imageUrl && <Photo memory={memory} />}
            </div>
          ) : (
            <button
              type="button"
              onClick={onToggle}
              className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50/60 py-3 text-xs font-semibold text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <Eye className="w-4 h-4" /> Show {[memory.title && 'title', memory.caption && 'caption', memory.imageUrl && 'photo'].filter(Boolean).join(', ')}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function MemoryCoupleDetail({ coupleId, navigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creator, setCreator] = useState('all');
  const [type, setType] = useState('all');
  const [showDeleted, setShowDeleted] = useState(false);
  const [revealed, setRevealed] = useState(() => new Set());
  const [revealAll, setRevealAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetchMemoryCoupleDetails(coupleId));
    } catch (err) {
      if (err.message !== 'Unauthorized') setError('This couple\'s memories could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [coupleId]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = (id) => setRevealed((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  if (loading && !data) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
        <p className="text-sm font-semibold text-slate-500">Loading memories…</p>
      </div>
    );
  }

  const partners = data?.partners || [];
  const memories = (data?.memories || []).filter((memory) => (
    (showDeleted || !memory.deletedAt)
    && (creator === 'all' || String(memory.createdBy) === creator)
    && (type === 'all' || (type === 'special_date') === (memory.entryType === 'special_date'))
  ));

  // Group the timeline by the year of the remembered moment.
  const byYear = [];
  memories.forEach((memory) => {
    const year = memory.capturedAt ? new Date(memory.capturedAt).getFullYear() : 'Undated';
    const group = byYear.at(-1);
    if (group?.year === year) group.items.push(memory);
    else byYear.push({ year, items: [memory] });
  });

  const tabClass = (active) => `px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
    active ? 'bg-violet-600 text-white' : 'text-slate-600 hover:bg-slate-50'
  }`;

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-5xl">
      <button
        type="button"
        onClick={() => navigate('/memory-couples')}
        className="flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> All memory couples
      </button>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{error}</div>
      )}

      {data && (
        <>
          <header className="rounded-2xl border border-slate-100 bg-white shadow-sm p-5 flex flex-col md:flex-row md:items-center gap-4 justify-between">
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex -space-x-3">
                {partners.map((partner) => <PartnerAvatar key={String(partner.id)} partner={partner} size="w-12 h-12" />)}
              </div>
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-slate-800 truncate">
                  {partners.map((partner) => partner.name).join(' & ')}
                </h2>
                <p className="text-xs text-slate-500 flex flex-wrap gap-x-3">
                  <span className="flex items-center gap-1">
                    <Heart className="w-3 h-3 text-rose-400" />
                    {data.couple.status === 'active' ? 'Together' : capitalize(data.couple.status)}
                    {data.couple.connectionDate && ` · connected ${formatDate(data.couple.connectionDate)}`}
                  </span>
                  {data.couple.relationshipStartDate && <span>Dating since {formatDate(data.couple.relationshipStartDate)}</span>}
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> First entry {formatDate(data.totals.firstAddedAt)}</span>
                </p>
              </div>
            </div>
            <div className="flex gap-6 text-center">
              <div>
                <p className="text-2xl font-bold text-slate-800">{data.totals.entries}</p>
                <p className="text-[11px] font-semibold text-slate-400 uppercase">Entries</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-rose-500">{data.totals.specialDates}</p>
                <p className="text-[11px] font-semibold text-slate-400 uppercase">Special dates</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-emerald-600">{data.totals.photos}</p>
                <p className="text-[11px] font-semibold text-slate-400 uppercase">Photos</p>
              </div>
            </div>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {partners.map((partner) => (
              <div key={String(partner.id)} className="rounded-2xl border border-slate-100 bg-white shadow-sm p-4 flex items-center gap-3">
                <PartnerAvatar partner={partner} size="w-10 h-10" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-800 text-sm truncate">
                    {partner.name}
                    {partner.isPremium && <span className="ml-2 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">Premium</span>}
                  </p>
                  <p className="text-xs text-slate-400 truncate">{partner.email || 'No email'}{partner.platform ? ` · ${partner.platform}` : ''}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-bold text-slate-800">{partner.added} added</p>
                  <p className="text-slate-500">{partner.specialDates} special dates</p>
                  <p className="text-slate-400">{partner.photos} with photo</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm text-xs font-semibold">
                {[{ id: 'all', label: 'Everyone' }, ...partners.map((partner) => ({
                  id: String(partner.id),
                  label: `By ${partner.name.split(' ')[0]} (${partner.added})`,
                }))].map((option) => (
                  <button key={option.id} type="button" onClick={() => setCreator(option.id)} className={tabClass(creator === option.id)}>
                    {option.label}
                  </button>
                ))}
              </div>
              <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm text-xs font-semibold">
                {[
                  { id: 'all', label: 'All types' },
                  { id: 'special_date', label: 'Special dates' },
                  { id: 'memory', label: 'Memories' },
                ].map((option) => (
                  <button key={option.id} type="button" onClick={() => setType(option.id)} className={tabClass(type === option.id)}>
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {data.totals.deleted > 0 && (
                <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 shadow-sm cursor-pointer">
                  <input type="checkbox" checked={showDeleted} onChange={(e) => setShowDeleted(e.target.checked)} className="accent-violet-600" />
                  Show deleted ({data.totals.deleted})
                </label>
              )}
              <button
                type="button"
                onClick={() => { setRevealAll((value) => !value); setRevealed(new Set()); }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50 cursor-pointer"
              >
                {revealAll ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {revealAll ? 'Hide all' : 'Show all'}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            Ordered by the moment's date, newest first. Titles, captions and photos are private to the couple and stay hidden until you open them.
          </p>

          <div className="space-y-6">
            {byYear.map((group) => (
              <section key={group.year}>
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400 mb-3">
                  <CalendarHeart className="w-4 h-4" /> {group.year}
                  <span className="font-semibold normal-case tracking-normal">· {group.items.length} {group.items.length === 1 ? 'entry' : 'entries'}</span>
                </h3>
                <div className="space-y-3 border-l-2 border-violet-100 pl-4">
                  {group.items.map((memory) => (
                    <MemoryCard
                      key={String(memory.id)}
                      memory={memory}
                      revealed={revealAll !== revealed.has(String(memory.id))}
                      onToggle={() => toggle(String(memory.id))}
                    />
                  ))}
                </div>
              </section>
            ))}
            {!memories.length && (
              <p className="py-12 text-center text-sm font-semibold text-slate-400">No memories to show</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default MemoryCoupleDetail;
