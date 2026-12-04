import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bird,
  Clock,
  Eye,
  EyeOff,
  Heart,
  Loader2,
  MailOpen,
  MapPin,
  Send,
} from 'lucide-react';
import { fetchLetterCoupleDetails } from './api';
import { PartnerAvatar } from './LetterCouples.jsx';

const PAPER_STYLES = {
  cream: { background: '#fbf5e6', border: '#eadfc3' },
  blush: { background: '#fbe9eb', border: '#efcdd2' },
  parchment: { background: '#f3e8cc', border: '#dcc79a' },
  white: { background: '#ffffff', border: '#e2e8f0' },
};

const TEXT_SIZES = { small: 'text-sm', medium: 'text-base', large: 'text-lg' };

const formatDateTime = (value) => (value
  ? new Date(value).toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—');

const formatDate = (value) => (value
  ? new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  : '—');

const formatHours = (hours) => {
  if (hours == null) return '—';
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  if (hours < 48) return `${Math.round(hours * 10) / 10} h`;
  return `${Math.round((hours / 24) * 10) / 10} days`;
};

const capitalize = (value) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : '');

const LetterStatus = ({ letter }) => {
  if (letter.recalledAt) return <span className="text-[10px] font-bold px-2 py-0.5 rounded-md border bg-rose-50 text-rose-700 border-rose-200">Recalled</span>;
  if (letter.readAt) return <span className="text-[10px] font-bold px-2 py-0.5 rounded-md border bg-emerald-50 text-emerald-700 border-emerald-200">Opened</span>;
  if (letter.status === 'flying') return <span className="text-[10px] font-bold px-2 py-0.5 rounded-md border bg-sky-50 text-sky-700 border-sky-200">In flight</span>;
  return <span className="text-[10px] font-bold px-2 py-0.5 rounded-md border bg-slate-100 text-slate-600 border-slate-200">Not opened</span>;
};

function LetterCard({ letter, alignRight, revealed, onToggle }) {
  const paper = PAPER_STYLES[letter.paper] || PAPER_STYLES.white;
  const hoursToOpen = letter.readAt && letter.deliveredAt
    ? Math.max(new Date(letter.readAt) - new Date(letter.deliveredAt), 0) / 3600000
    : null;

  return (
    <div className={`flex ${alignRight ? 'justify-end' : 'justify-start'}`}>
      <article
        className="w-full md:w-[78%] rounded-2xl border shadow-sm p-4"
        style={{ background: paper.background, borderColor: paper.border }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <p className="text-xs font-bold text-slate-700">
            {letter.senderName} <span className="font-normal text-slate-400">to</span> {letter.recipientName}
          </p>
          <LetterStatus letter={letter} />
        </div>

        {revealed ? (
          <p className={`whitespace-pre-wrap break-words font-serif leading-relaxed text-slate-800 ${TEXT_SIZES[letter.textSize] || 'text-base'}`}>
            {letter.body || <span className="italic text-slate-400">Empty letter</span>}
          </p>
        ) : (
          <button
            type="button"
            onClick={onToggle}
            className="w-full rounded-xl border border-dashed border-slate-300/80 bg-white/50 py-4 text-xs font-semibold text-slate-500 hover:bg-white/80 hover:text-slate-700 transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <Eye className="w-4 h-4" /> Show letter ({letter.body.length} characters)
          </button>
        )}

        <div className="mt-3 pt-2 border-t border-black/5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
          <span className="flex items-center gap-1"><Send className="w-3 h-3" /> Sent {formatDateTime(letter.sentAt)}</span>
          <span className="flex items-center gap-1"><Bird className="w-3 h-3" /> {capitalize(letter.bird)}</span>
          {letter.readAt ? (
            <span className="flex items-center gap-1"><MailOpen className="w-3 h-3" /> Opened {formatDateTime(letter.readAt)} ({formatHours(hoursToOpen)} after arriving)</span>
          ) : (
            <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {letter.status === 'flying' ? `Arrives ${formatDateTime(letter.deliverAt)}` : `Arrived ${formatDateTime(letter.deliveredAt)}`}</span>
          )}
          {letter.distanceKm != null && (
            <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {letter.distanceKm} km</span>
          )}
          {revealed && (
            <button type="button" onClick={onToggle} className="ml-auto flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
              <EyeOff className="w-3 h-3" /> Hide
            </button>
          )}
        </div>
      </article>
    </div>
  );
}

function LetterCoupleDetail({ coupleId, navigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sender, setSender] = useState('all');
  const [revealed, setRevealed] = useState(() => new Set());
  const [revealAll, setRevealAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await fetchLetterCoupleDetails(coupleId));
    } catch (err) {
      if (err.message !== 'Unauthorized') setError('This couple\'s letters could not be loaded.');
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
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <p className="text-sm font-semibold text-slate-500">Loading letters…</p>
      </div>
    );
  }

  const partners = data?.partners || [];
  const letters = (data?.letters || []).filter((letter) => sender === 'all' || String(letter.senderId) === sender);
  const firstPartnerId = String(partners[0]?.id || '');

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-5xl">
      <button
        type="button"
        onClick={() => navigate('/letter-couples')}
        className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> All letter couples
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
                  <span>First letter {formatDate(data.totals.firstLetterAt)}</span>
                </p>
              </div>
            </div>
            <div className="flex gap-6 text-center">
              <div>
                <p className="text-2xl font-bold text-slate-800">{data.totals.letters}</p>
                <p className="text-[11px] font-semibold text-slate-400 uppercase">Letters</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-emerald-600">{data.totals.opened}</p>
                <p className="text-[11px] font-semibold text-slate-400 uppercase">Opened</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-sky-600">{data.totals.inFlight}</p>
                <p className="text-[11px] font-semibold text-slate-400 uppercase">In flight</p>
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
                  <p className="font-bold text-slate-800">{partner.sent} sent</p>
                  <p className="text-slate-500">{partner.openRate}% opened by partner</p>
                  <p className="text-slate-400">opened after {formatHours(partner.medianHoursToBeOpened)}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm text-xs font-semibold">
              {[{ id: 'all', label: `All (${data.letters.length})` }, ...partners.map((partner) => ({
                id: String(partner.id),
                label: `From ${partner.name.split(' ')[0]} (${partner.sent})`,
              }))].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setSender(option.id)}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    sender === option.id ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => { setRevealAll((value) => !value); setRevealed(new Set()); }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50 cursor-pointer"
            >
              {revealAll ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              {revealAll ? 'Hide all letters' : 'Show all letters'}
            </button>
          </div>

          <p className="text-[11px] text-slate-400">
            Newest first. Letters are private writing between partners and stay hidden until you open them.
          </p>

          <div className="space-y-3">
            {letters.map((letter) => (
              <LetterCard
                key={String(letter.id)}
                letter={letter}
                alignRight={String(letter.senderId) !== firstPartnerId}
                revealed={revealAll !== revealed.has(String(letter.id))}
                onToggle={() => toggle(String(letter.id))}
              />
            ))}
            {!letters.length && (
              <p className="py-12 text-center text-sm font-semibold text-slate-400">No letters to show</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default LetterCoupleDetail;
