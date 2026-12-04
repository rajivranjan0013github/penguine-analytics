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

// Memory metadata only: titles, captions and photos never leave the database.
const MEMORY_PROJECTION = {
    coupleId: 1,
    createdBy: 1,
    entryType: 1,
    iconKey: 1,
    capturedAt: 1,
    capturedAtSource: 1,
    createdAt: 1,
    hasPhoto: { $gt: [{ $strLenCP: { $ifNull: ['$imageUrl', ''] } }, 0] },
    hasCaption: { $gt: [{ $strLenCP: { $trim: { input: { $ifNull: ['$caption', ''] } } } }, 0] },
};

export const getMemoryAnalytics = async (req, res) => {
    try {
        const days = clampDays(req.query.days);
        const startDate = startOfReportDay(days - 1);
        const previousStart = new Date(startDate.getTime() - (days * DAY_MS));
        const db = mongoose.connection.db;
        const memories = db.collection('memories');
        const live = { deletedAt: null };

        const [rows, previousPeriodMemories, activeCouples, allTimeMemories, deletedInPeriod, firstMemory] = await Promise.all([
            memories.aggregate([
                { $match: { ...live, createdAt: { $gte: startDate } } },
                { $project: MEMORY_PROJECTION },
            ]).toArray(),
            memories.countDocuments({ ...live, createdAt: { $gte: previousStart, $lt: startDate } }),
            db.collection('couples').countDocuments({ status: 'active' }),
            memories.countDocuments(live),
            memories.countDocuments({ deletedAt: { $gte: startDate } }),
            memories.find({}, { projection: { createdAt: 1 } }).sort({ createdAt: 1 }).limit(1).next(),
        ]);

        const total = rows.length;
        const creators = new Map();
        const couples = new Map();
        rows.forEach((row) => {
            const creatorKey = String(row.createdBy);
            const coupleKey = String(row.coupleId);
            const creator = creators.get(creatorKey) || { id: row.createdBy, added: 0, photos: 0 };
            creator.added += 1;
            if (row.hasPhoto) creator.photos += 1;
            creators.set(creatorKey, creator);

            const couple = couples.get(coupleKey) || { count: 0, contributors: new Set() };
            couple.count += 1;
            couple.contributors.add(creatorKey);
            couples.set(coupleKey, couple);
        });

        const photos = rows.filter((row) => row.hasPhoto).length;
        const captioned = rows.filter((row) => row.hasCaption).length;
        const specialDates = rows.filter((row) => row.entryType === 'special_date').length;
        const twoWayCouples = Array.from(couples.values()).filter((couple) => couple.contributors.size > 1).length;

        // How far back the remembered moment is from the day it was added.
        const daysBack = rows
            .filter((row) => row.capturedAt && row.createdAt)
            .map((row) => (row.createdAt - row.capturedAt) / DAY_MS);

        const trendByDate = new Map();
        const todayStart = startOfReportDay(0);
        for (let offset = days - 1; offset >= 0; offset -= 1) {
            const key = dateKey(new Date(todayStart.getTime() - (offset * DAY_MS)));
            trendByDate.set(key, { date: key, memories: 0, specialDates: 0, couples: new Set() });
        }
        rows.forEach((row) => {
            const day = trendByDate.get(dateKey(row.createdAt));
            if (!day) return;
            if (row.entryType === 'special_date') day.specialDates += 1;
            else day.memories += 1;
            day.couples.add(String(row.coupleId));
        });

        const addHours = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
        rows.forEach((row) => {
            addHours[new Date(row.createdAt.getTime() + IST_OFFSET_MS).getUTCHours()].count += 1;
        });

        const topCreatorStats = Array.from(creators.values()).sort((a, b) => b.added - a.added).slice(0, 8);
        const recentRows = [...rows].sort((a, b) => b.createdAt - a.createdAt).slice(0, 10);
        const userIds = [...new Set([
            ...topCreatorStats.map((creator) => String(creator.id)),
            ...recentRows.map((row) => String(row.createdBy)),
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
                totalMemories: total,
                previousPeriodMemories,
                changePercent: previousPeriodMemories > 0
                    ? round1(((total - previousPeriodMemories) / previousPeriodMemories) * 100)
                    : null,
                allTimeMemories,
                firstMemoryAt: firstMemory?.createdAt || null,
                uniqueCreators: creators.size,
                uniqueCouples: couples.size,
                activeCouples,
                coupleAdoption: percentage(couples.size, activeCouples),
                twoWayCouples,
                twoWayRate: percentage(twoWayCouples, couples.size),
                memoriesPerCouple: couples.size ? round1(total / couples.size) : 0,
                specialDates,
                moments: total - specialDates,
                photos,
                photoRate: percentage(photos, total),
                captioned,
                captionRate: percentage(captioned, total),
                deletedInPeriod,
                medianDaysBack: round1(median(daysBack)),
            },
            trend: Array.from(trendByDate.values()).map(({ couples: dayCouples, ...day }) => ({
                ...day,
                total: day.memories + day.specialDates,
                couples: dayCouples.size,
            })),
            entryTypes: breakdown(rows, (row) => row.entryType, total),
            icons: breakdown(rows, (row) => row.iconKey, total),
            dateSources: breakdown(rows, (row) => row.capturedAtSource, total),
            addHours,
            daysBack: bucketize(daysBack, [
                { label: 'Future', min: -Infinity, max: -1 },
                { label: 'Same day', min: -1, max: 1 },
                { label: '< 1 month', min: 1, max: 30 },
                { label: '1–12 months', min: 30, max: 365 },
                { label: '1–5 years', min: 365, max: 365 * 5 },
                { label: '5+ years', min: 365 * 5, max: Infinity },
            ]).filter((bucket) => bucket.label !== 'Future' || bucket.count > 0),
            coupleDepth: bucketize(Array.from(couples.values()).map((couple) => couple.count), [
                { label: '1 entry', min: 1, max: 2 },
                { label: '2–3', min: 2, max: 4 },
                { label: '4–9', min: 4, max: 10 },
                { label: '10+', min: 10, max: Infinity },
            ]),
            topCreators: topCreatorStats.map((creator) => ({
                ...userSummary(creator.id),
                added: creator.added,
                photoRate: percentage(creator.photos, creator.added),
            })),
            recentMemories: recentRows.map((row) => ({
                id: row._id,
                creator: userSummary(row.createdBy),
                entryType: row.entryType || null,
                iconKey: row.iconKey || null,
                hasPhoto: row.hasPhoto,
                hasCaption: row.hasCaption,
                capturedAt: row.capturedAt || null,
                createdAt: row.createdAt,
            })),
            range: { days, startDate },
        });
    } catch (err) {
        console.error('Error in getMemoryAnalytics:', err);
        res.status(500).json({ error: 'Failed to fetch memory analytics' });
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
    recent: (a, b) => b.lastAddedAt - a.lastAddedAt,
    most: (a, b) => b.totalEntries - a.totalEntries || b.lastAddedAt - a.lastAddedAt,
    oldest: (a, b) => a.firstAddedAt - b.firstAddedAt,
};

// Every couple with at least one saved (not deleted) memory, with per-partner counts.
export const getMemoryCouples = async (req, res) => {
    try {
        const page = clampInteger(req.query.page, 1, 1, 10_000);
        const limit = clampInteger(req.query.limit, 20, 1, 100);
        const search = String(req.query.search || '').trim().toLowerCase().slice(0, 100);
        const sort = COUPLE_SORTS[req.query.sort] ? req.query.sort : 'recent';
        const db = mongoose.connection.db;

        const grouped = await db.collection('memories').aggregate([
            { $match: { deletedAt: null } },
            {
                $group: {
                    _id: '$coupleId',
                    totalEntries: { $sum: 1 },
                    specialDates: { $sum: { $cond: [{ $eq: ['$entryType', 'special_date'] }, 1, 0] } },
                    photos: { $sum: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$imageUrl', ''] } }, 0] }, 1, 0] } },
                    firstAddedAt: { $min: '$createdAt' },
                    lastAddedAt: { $max: '$createdAt' },
                    creators: { $push: '$createdBy' },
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
                : [...new Set(row.creators.map(String))].slice(0, 2);
            return ids.filter(Boolean);
        };
        const usersById = await loadUsers(db, grouped.flatMap(partnerIdsFor));

        let rows = grouped.map((row) => {
            const addedBy = new Map();
            row.creators.forEach((id) => addedBy.set(String(id), (addedBy.get(String(id)) || 0) + 1));
            const partners = partnerIdsFor(row).map((id) => ({
                ...partnerSummary(usersById, id),
                added: addedBy.get(String(id)) || 0,
            }));
            return {
                coupleId: row._id,
                status: couplesById.get(String(row._id))?.status || 'unknown',
                partners,
                totalEntries: row.totalEntries,
                specialDates: row.specialDates,
                moments: row.totalEntries - row.specialDates,
                photos: row.photos,
                bothAdd: partners.filter((partner) => partner.added > 0).length > 1,
                firstAddedAt: row.firstAddedAt,
                lastAddedAt: row.lastAddedAt,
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
                bothAdd: rows.filter((row) => row.bothAdd).length,
            },
        });
    } catch (err) {
        console.error('Error in getMemoryCouples:', err);
        res.status(500).json({ error: 'Failed to fetch memory couples' });
    }
};

// One couple's timeline, including titles, captions and photos, ordered by the moment's date.
export const getMemoryCoupleDetails = async (req, res) => {
    try {
        const coupleId = toObjectId(req.params.coupleId);
        if (!coupleId) return res.status(400).json({ error: 'Invalid couple id' });

        const db = mongoose.connection.db;
        const [couple, memoryDocs] = await Promise.all([
            db.collection('couples').findOne(
                { _id: coupleId },
                { projection: { partner1: 1, partner2: 1, status: 1, connectionDate: 1, relationshipStartDate: 1 } },
            ),
            db.collection('memories')
                .find({ coupleId }, {
                    projection: {
                        createdBy: 1,
                        entryType: 1,
                        iconKey: 1,
                        title: 1,
                        caption: 1,
                        imageUrl: 1,
                        width: 1,
                        height: 1,
                        capturedAt: 1,
                        capturedAtSource: 1,
                        createdAt: 1,
                        deletedAt: 1,
                    },
                })
                .sort({ capturedAt: -1, createdAt: -1 })
                .limit(500)
                .toArray(),
        ]);

        if (!couple && !memoryDocs.length) return res.status(404).json({ error: 'Couple not found' });

        const live = memoryDocs.filter((memory) => !memory.deletedAt);
        const partnerIds = couple
            ? [couple.partner1, couple.partner2].filter(Boolean)
            : [...new Set(memoryDocs.map((memory) => String(memory.createdBy)))].slice(0, 2);
        const usersById = await loadUsers(db, [...partnerIds, ...memoryDocs.map((memory) => memory.createdBy)]);

        const partners = partnerIds.map((id) => {
            const added = live.filter((memory) => String(memory.createdBy) === String(id));
            return {
                ...partnerSummary(usersById, id),
                added: added.length,
                photos: added.filter((memory) => memory.imageUrl).length,
                specialDates: added.filter((memory) => memory.entryType === 'special_date').length,
            };
        });

        const createdTimes = live.map((memory) => memory.createdAt).filter(Boolean).sort((a, b) => a - b);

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
                entries: live.length,
                specialDates: live.filter((memory) => memory.entryType === 'special_date').length,
                photos: live.filter((memory) => memory.imageUrl).length,
                deleted: memoryDocs.length - live.length,
                firstAddedAt: createdTimes[0] || null,
                lastAddedAt: createdTimes.at(-1) || null,
            },
            memories: memoryDocs.map((memory) => ({
                id: memory._id,
                createdBy: memory.createdBy,
                creatorName: partnerSummary(usersById, memory.createdBy).name,
                entryType: memory.entryType || null,
                iconKey: memory.iconKey || null,
                title: memory.title || '',
                caption: memory.caption || '',
                imageUrl: memory.imageUrl || null,
                width: memory.width || null,
                height: memory.height || null,
                capturedAt: memory.capturedAt || null,
                capturedAtSource: memory.capturedAtSource || null,
                createdAt: memory.createdAt || null,
                deletedAt: memory.deletedAt || null,
            })),
        });
    } catch (err) {
        console.error('Error in getMemoryCoupleDetails:', err);
        res.status(500).json({ error: 'Failed to fetch couple memories' });
    }
};
