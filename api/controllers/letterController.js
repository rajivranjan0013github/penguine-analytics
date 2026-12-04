import mongoose from 'mongoose';
import { DAY_MS, clampDays, dateKey, percentage, startOfReportDay } from './analyticsController.js';

const HOUR_MS = 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * HOUR_MS;

const median = (values) => {
    const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
    if (!sorted.length) return null;
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

const round1 = (value) => (value == null ? null : Math.round(value * 10) / 10);

const bucketize = (values, buckets) => buckets.map(({ label, min, max }) => ({
    label,
    count: values.filter((value) => value >= min && value < max).length,
}));

const breakdown = (rows, pick, total) => {
    const counts = new Map();
    rows.forEach((row) => {
        const key = pick(row) || 'unset';
        counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts, ([name, count]) => ({ name, count, share: percentage(count, total) }))
        .sort((a, b) => b.count - a.count);
};

// Letter metadata only: the letter text never leaves the database, only its length.
const LETTER_PROJECTION = {
    coupleId: 1,
    senderId: 1,
    recipientId: 1,
    bird: 1,
    paper: 1,
    textSize: 1,
    status: 1,
    sentAt: 1,
    deliverAt: 1,
    deliveredAt: 1,
    readAt: 1,
    recalledAt: 1,
    isDecorative: '$route.isDecorative',
    distanceKm: '$route.distanceKm',
    bodyLength: { $strLenCP: { $ifNull: ['$body', ''] } },
};

export const getLetterAnalytics = async (req, res) => {
    try {
        const days = clampDays(req.query.days);
        const startDate = startOfReportDay(days - 1);
        const previousStart = new Date(startDate.getTime() - (days * DAY_MS));
        const db = mongoose.connection.db;
        const letters = db.collection('letters');

        const [rows, previousPeriodLetters, activeCouples, allTimeLetters, firstLetter] = await Promise.all([
            letters.aggregate([
                { $match: { sentAt: { $gte: startDate } } },
                { $project: LETTER_PROJECTION },
            ]).toArray(),
            letters.countDocuments({ sentAt: { $gte: previousStart, $lt: startDate } }),
            db.collection('couples').countDocuments({ status: 'active' }),
            letters.countDocuments(),
            letters.find({}, { projection: { sentAt: 1 } }).sort({ sentAt: 1 }).limit(1).next(),
        ]);

        const total = rows.length;
        const senders = new Map();
        const couples = new Map();
        rows.forEach((row) => {
            const senderKey = String(row.senderId);
            const coupleKey = String(row.coupleId);
            const sender = senders.get(senderKey) || { id: row.senderId, sent: 0, read: 0, delivered: 0 };
            sender.sent += 1;
            if (row.deliveredAt) sender.delivered += 1;
            if (row.readAt) sender.read += 1;
            senders.set(senderKey, sender);

            const couple = couples.get(coupleKey) || { count: 0, writers: new Set() };
            couple.count += 1;
            couple.writers.add(senderKey);
            couples.set(coupleKey, couple);
        });

        const delivered = rows.filter((row) => row.deliveredAt);
        const opened = rows.filter((row) => row.readAt);
        const flying = rows.filter((row) => row.status === 'flying').length;
        const recalled = rows.filter((row) => row.recalledAt).length;
        const twoWayCouples = Array.from(couples.values()).filter((couple) => couple.writers.size > 1).length;

        const hoursToOpen = opened
            .filter((row) => row.deliveredAt)
            .map((row) => Math.max(row.readAt - row.deliveredAt, 0) / HOUR_MS);
        const flightHours = rows.map((row) => (row.deliverAt - row.sentAt) / HOUR_MS);

        // Daily trend: letters sent (by sentAt) and letters opened (by readAt), report timezone.
        const trendByDate = new Map();
        const todayStart = startOfReportDay(0);
        for (let offset = days - 1; offset >= 0; offset -= 1) {
            const key = dateKey(new Date(todayStart.getTime() - (offset * DAY_MS)));
            trendByDate.set(key, { date: key, sent: 0, opened: 0, couples: new Set() });
        }
        rows.forEach((row) => {
            const sentDay = trendByDate.get(dateKey(row.sentAt));
            if (sentDay) {
                sentDay.sent += 1;
                sentDay.couples.add(String(row.coupleId));
            }
            const openedDay = row.readAt && trendByDate.get(dateKey(row.readAt));
            if (openedDay) openedDay.opened += 1;
        });

        const sendHours = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
        rows.forEach((row) => {
            sendHours[new Date(row.sentAt.getTime() + IST_OFFSET_MS).getUTCHours()].count += 1;
        });

        const birds = breakdown(rows, (row) => row.bird, total).map((bird) => ({
            ...bird,
            medianFlightHours: round1(median(rows
                .filter((row) => (row.bird || 'unset') === bird.name)
                .map((row) => (row.deliverAt - row.sentAt) / HOUR_MS))),
        }));

        const realRoutes = rows.filter((row) => row.isDecorative === false && Number.isFinite(row.distanceKm));
        const distances = realRoutes.map((row) => row.distanceKm);

        const topSenderStats = Array.from(senders.values()).sort((a, b) => b.sent - a.sent).slice(0, 8);
        const recentRows = [...rows].sort((a, b) => b.sentAt - a.sentAt).slice(0, 10);
        const userIds = [...new Set([
            ...topSenderStats.map((sender) => String(sender.id)),
            ...recentRows.flatMap((row) => [String(row.senderId), String(row.recipientId)]),
        ])].map((id) => (mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : id));
        const userDocs = userIds.length
            ? await db.collection('users')
                .find({ _id: { $in: userIds } }, { projection: { name: 1, avatar: 1 } })
                .toArray()
            : [];
        const usersById = new Map(userDocs.map((user) => [String(user._id), user]));
        const userSummary = (id) => {
            const user = usersById.get(String(id));
            return { id, name: user?.name || 'Unknown user', avatar: user?.avatar || null };
        };

        res.set('Cache-Control', 'private, no-store');
        res.json({
            metrics: {
                totalLetters: total,
                previousPeriodLetters,
                changePercent: previousPeriodLetters > 0
                    ? round1(((total - previousPeriodLetters) / previousPeriodLetters) * 100)
                    : null,
                allTimeLetters,
                firstLetterAt: firstLetter?.sentAt || null,
                uniqueSenders: senders.size,
                uniqueCouples: couples.size,
                activeCouples,
                coupleAdoption: percentage(couples.size, activeCouples),
                twoWayCouples,
                twoWayRate: percentage(twoWayCouples, couples.size),
                lettersPerCouple: couples.size ? round1(total / couples.size) : 0,
                delivered: delivered.length,
                inFlight: flying,
                opened: opened.length,
                unopened: delivered.length - delivered.filter((row) => row.readAt).length,
                openRate: percentage(delivered.filter((row) => row.readAt).length, delivered.length),
                recalled,
                medianHoursToOpen: round1(median(hoursToOpen)),
                medianFlightHours: round1(median(flightHours)),
                medianLength: median(rows.map((row) => row.bodyLength)),
            },
            trend: Array.from(trendByDate.values()).map(({ couples: dayCouples, ...day }) => ({
                ...day,
                couples: dayCouples.size,
            })),
            timeToOpen: [
                ...bucketize(hoursToOpen, [
                    { label: '< 1 hour', min: 0, max: 1 },
                    { label: '1–6 hours', min: 1, max: 6 },
                    { label: '6–24 hours', min: 6, max: 24 },
                    { label: '1–3 days', min: 24, max: 72 },
                    { label: '3+ days', min: 72, max: Infinity },
                ]),
                { label: 'Not opened', count: delivered.filter((row) => !row.readAt).length, muted: true },
            ],
            sendHours,
            birds,
            papers: breakdown(rows, (row) => row.paper, total),
            textSizes: breakdown(rows, (row) => row.textSize, total),
            lengths: bucketize(rows.map((row) => row.bodyLength), [
                { label: '< 50', min: 0, max: 50 },
                { label: '50–150', min: 50, max: 150 },
                { label: '150–300', min: 150, max: 300 },
                { label: '300–600', min: 300, max: 600 },
                { label: '600+', min: 600, max: Infinity },
            ]),
            routes: {
                real: realRoutes.length,
                decorative: total - realRoutes.length,
                realShare: percentage(realRoutes.length, total),
                medianDistanceKm: round1(median(distances)),
                distances: bucketize(distances, [
                    { label: '< 10 km', min: 0, max: 10 },
                    { label: '10–100 km', min: 10, max: 100 },
                    { label: '100–1,000 km', min: 100, max: 1000 },
                    { label: '1,000+ km', min: 1000, max: Infinity },
                ]),
            },
            coupleDepth: bucketize(Array.from(couples.values()).map((couple) => couple.count), [
                { label: '1 letter', min: 1, max: 2 },
                { label: '2–3', min: 2, max: 4 },
                { label: '4–9', min: 4, max: 10 },
                { label: '10+', min: 10, max: Infinity },
            ]),
            topSenders: topSenderStats.map((sender) => ({
                ...userSummary(sender.id),
                sent: sender.sent,
                openRate: percentage(sender.read, sender.delivered),
            })),
            recentLetters: recentRows.map((row) => ({
                id: row._id,
                sender: userSummary(row.senderId),
                recipient: userSummary(row.recipientId),
                bird: row.bird,
                paper: row.paper || null,
                status: row.status,
                sentAt: row.sentAt,
                deliverAt: row.deliverAt,
                readAt: row.readAt || null,
                length: row.bodyLength,
            })),
            range: { days, startDate },
        });
    } catch (err) {
        console.error('Error in getLetterAnalytics:', err);
        res.status(500).json({ error: 'Failed to fetch letter analytics' });
    }
};

const toObjectId = (value) => (
    mongoose.Types.ObjectId.isValid(value) ? new mongoose.Types.ObjectId(value) : null
);

const clampInteger = (value, fallback, minimum, maximum) => {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(Math.max(parsed, minimum), maximum);
};

const loadUsers = async (db, ids) => {
    const objectIds = [...new Set(ids.filter(Boolean).map(String))].map(toObjectId).filter(Boolean);
    if (!objectIds.length) return new Map();
    const docs = await db.collection('users')
        .find({ _id: { $in: objectIds } }, { projection: { name: 1, email: 1, avatar: 1, platform: 1, isPremium: 1 } })
        .toArray();
    return new Map(docs.map((user) => [String(user._id), user]));
};

const partnerSummary = (usersById, id) => {
    const user = usersById.get(String(id));
    return {
        id: id || null,
        name: user?.name || 'Unknown user',
        email: user?.email || null,
        avatar: user?.avatar || null,
        platform: user?.platform || null,
        isPremium: Boolean(user?.isPremium),
    };
};

const COUPLE_SORTS = {
    recent: (a, b) => b.lastLetterAt - a.lastLetterAt,
    most: (a, b) => b.totalLetters - a.totalLetters || b.lastLetterAt - a.lastLetterAt,
    oldest: (a, b) => a.firstLetterAt - b.firstLetterAt,
};

// Every couple that has sent at least one letter, with per-partner counts.
export const getLetterCouples = async (req, res) => {
    try {
        const page = clampInteger(req.query.page, 1, 1, 10_000);
        const limit = clampInteger(req.query.limit, 20, 1, 100);
        const search = String(req.query.search || '').trim().toLowerCase().slice(0, 100);
        const sort = COUPLE_SORTS[req.query.sort] ? req.query.sort : 'recent';
        const db = mongoose.connection.db;

        const grouped = await db.collection('letters').aggregate([
            {
                $group: {
                    _id: '$coupleId',
                    totalLetters: { $sum: 1 },
                    opened: { $sum: { $cond: [{ $ifNull: ['$readAt', false] }, 1, 0] } },
                    inFlight: { $sum: { $cond: [{ $eq: ['$status', 'flying'] }, 1, 0] } },
                    firstLetterAt: { $min: '$sentAt' },
                    lastLetterAt: { $max: '$sentAt' },
                    senders: { $push: '$senderId' },
                    recipients: { $addToSet: '$recipientId' },
                },
            },
        ]).toArray();

        const couples = await db.collection('couples')
            .find({ _id: { $in: grouped.map((row) => row._id) } }, { projection: { partner1: 1, partner2: 1, status: 1 } })
            .toArray();
        const couplesById = new Map(couples.map((couple) => [String(couple._id), couple]));

        const partnerIdsFor = (row) => {
            const couple = couplesById.get(String(row._id));
            const ids = couple
                ? [couple.partner1, couple.partner2]
                : [...new Set([...row.senders, ...row.recipients].map(String))].slice(0, 2);
            return ids.filter(Boolean);
        };
        const usersById = await loadUsers(db, grouped.flatMap(partnerIdsFor));

        let rows = grouped.map((row) => {
            const sentBy = new Map();
            row.senders.forEach((id) => sentBy.set(String(id), (sentBy.get(String(id)) || 0) + 1));
            const partners = partnerIdsFor(row).map((id) => ({
                ...partnerSummary(usersById, id),
                sent: sentBy.get(String(id)) || 0,
            }));
            return {
                coupleId: row._id,
                status: couplesById.get(String(row._id))?.status || 'unknown',
                partners,
                totalLetters: row.totalLetters,
                opened: row.opened,
                inFlight: row.inFlight,
                bothWrite: partners.filter((partner) => partner.sent > 0).length > 1,
                firstLetterAt: row.firstLetterAt,
                lastLetterAt: row.lastLetterAt,
            };
        });

        if (search) {
            rows = rows.filter((row) => row.partners.some((partner) => (
                partner.name.toLowerCase().includes(search)
                || (partner.email || '').toLowerCase().includes(search)
            )));
        }

        rows.sort(COUPLE_SORTS[sort]);
        const total = rows.length;

        res.set('Cache-Control', 'private, no-store');
        res.json({
            couples: rows.slice((page - 1) * limit, page * limit),
            pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
            summary: {
                couples: grouped.length,
                bothWrite: rows.filter((row) => row.bothWrite).length,
            },
        });
    } catch (err) {
        console.error('Error in getLetterCouples:', err);
        res.status(500).json({ error: 'Failed to fetch letter couples' });
    }
};

// One couple's letters, including the letter text, newest first.
export const getLetterCoupleDetails = async (req, res) => {
    try {
        const coupleId = toObjectId(req.params.coupleId);
        if (!coupleId) return res.status(400).json({ error: 'Invalid couple id' });

        const db = mongoose.connection.db;
        const [couple, letterDocs] = await Promise.all([
            db.collection('couples').findOne(
                { _id: coupleId },
                { projection: { partner1: 1, partner2: 1, status: 1, connectionDate: 1, relationshipStartDate: 1 } },
            ),
            db.collection('letters')
                .find({ coupleId }, {
                    projection: {
                        senderId: 1,
                        recipientId: 1,
                        body: 1,
                        bird: 1,
                        paper: 1,
                        textSize: 1,
                        status: 1,
                        sentAt: 1,
                        deliverAt: 1,
                        deliveredAt: 1,
                        readAt: 1,
                        recalledAt: 1,
                        'route.distanceKm': 1,
                        'route.isDecorative': 1,
                    },
                })
                .sort({ sentAt: -1 })
                .limit(500)
                .toArray(),
        ]);

        if (!couple && !letterDocs.length) return res.status(404).json({ error: 'Couple not found' });

        const partnerIds = couple
            ? [couple.partner1, couple.partner2].filter(Boolean)
            : [...new Set(letterDocs.flatMap((letter) => [String(letter.senderId), String(letter.recipientId)]))].slice(0, 2);
        const usersById = await loadUsers(db, [
            ...partnerIds,
            ...letterDocs.flatMap((letter) => [letter.senderId, letter.recipientId]),
        ]);

        const partners = partnerIds.map((id) => {
            const sent = letterDocs.filter((letter) => String(letter.senderId) === String(id));
            const delivered = sent.filter((letter) => letter.deliveredAt);
            const openedAfter = delivered
                .filter((letter) => letter.readAt)
                .map((letter) => Math.max(letter.readAt - letter.deliveredAt, 0) / HOUR_MS);
            return {
                ...partnerSummary(usersById, id),
                sent: sent.length,
                openedByPartner: openedAfter.length,
                openRate: percentage(openedAfter.length, delivered.length),
                medianHoursToBeOpened: round1(median(openedAfter)),
            };
        });

        res.set('Cache-Control', 'private, no-store');
        res.json({
            couple: {
                id: coupleId,
                status: couple?.status || 'unknown',
                connectionDate: couple?.connectionDate || null,
                relationshipStartDate: couple?.relationshipStartDate || null,
            },
            partners,
            totals: {
                letters: letterDocs.length,
                opened: letterDocs.filter((letter) => letter.readAt).length,
                inFlight: letterDocs.filter((letter) => letter.status === 'flying').length,
                firstLetterAt: letterDocs.at(-1)?.sentAt || null,
                lastLetterAt: letterDocs[0]?.sentAt || null,
            },
            letters: letterDocs.map((letter) => ({
                id: letter._id,
                senderId: letter.senderId,
                senderName: partnerSummary(usersById, letter.senderId).name,
                recipientName: partnerSummary(usersById, letter.recipientId).name,
                body: letter.body || '',
                bird: letter.bird,
                paper: letter.paper || null,
                textSize: letter.textSize || null,
                status: letter.status,
                sentAt: letter.sentAt,
                deliverAt: letter.deliverAt,
                deliveredAt: letter.deliveredAt || null,
                readAt: letter.readAt || null,
                recalledAt: letter.recalledAt || null,
                distanceKm: letter.route?.isDecorative === false ? letter.route?.distanceKm ?? null : null,
            })),
        });
    } catch (err) {
        console.error('Error in getLetterCoupleDetails:', err);
        res.status(500).json({ error: 'Failed to fetch couple letters' });
    }
};
