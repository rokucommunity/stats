// Records today's totals for every extension in vscode-extensions.json: installs and updates from the public
// Marketplace API, plus downloads from Open VSX. Both only report running totals (no history), so history builds
// up one snapshot per run.
//
// Usage: node scripts/fetch-vscode.mjs
import { loadExtensions, loadSnapshots, saveSnapshots } from './vscode-common.mjs';

const today = new Date().toISOString().slice(0, 10);

for (const { id: extensionId, formerIds } of loadExtensions()) {
    const ext = await getMarketplaceExtension(extensionId);
    if (!ext) {
        throw new Error(`Marketplace returned no extension for ${extensionId}`);
    }
    const stats = Object.fromEntries(ext.statistics.map(s => [s.statisticName, s.value]));
    const openVsxDownloads = await getOpenVsxDownloads(extensionId);

    const data = loadSnapshots(extensionId);
    // every release date, including ones published under former ids; the site uses these to estimate download
    // history from install history (updates arrive in bursts after each release)
    const releases = new Map();
    for (const listing of [ext, ...await Promise.all(formerIds.map(getMarketplaceExtension))]) {
        for (const v of listing?.versions ?? []) {
            const date = v.lastUpdated.slice(0, 10);
            if (!releases.has(v.version) || date < releases.get(v.version)) {
                releases.set(v.version, date);
            }
        }
    }
    data.releases = [...releases].map(([version, date]) => ({ version, date })).sort((a, b) => a.date.localeCompare(b.date));
    data.snapshots[today] = {
        installs: Math.round(stats.install ?? 0),
        updateCount: Math.round(stats.updateCount ?? 0),
        downloadCount: Math.round(stats.downloadCount ?? 0),
        ratingCount: Math.round(stats.ratingcount ?? 0),
        averageRating: Number((stats.averagerating ?? 0).toFixed(3)),
        openVsxDownloads,
        source: 'marketplace-api'
    };
    saveSnapshots(data);
    const s = data.snapshots[today];
    console.log(`[${extensionId}] ${today}: ${s.installs} Marketplace installs, ${s.updateCount} updates, ${s.openVsxDownloads ?? 'n/a'} Open VSX downloads`);
}

async function getMarketplaceExtension(extensionId) {
    const res = await fetch('https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery', {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            accept: 'application/json;api-version=3.0-preview.1',
            'user-agent': 'rokucommunity-stats-tracking'
        },
        // filterType 7 = extension name; flags 1 = include versions, 256 = include statistics
        body: JSON.stringify({ filters: [{ criteria: [{ filterType: 7, value: extensionId }] }], flags: 1 | 256 })
    });
    if (!res.ok) {
        throw new Error(`${res.status} ${res.statusText} from the Marketplace for ${extensionId}`);
    }
    return (await res.json()).results?.[0]?.extensions?.[0];
}

/**
 * Open VSX is the registry Cursor, Windsurf, VSCodium and other VS Code forks install from, so its users never
 * show up in the Marketplace's numbers. It reports one running download total (which includes updates).
 */
async function getOpenVsxDownloads(extensionId) {
    const [namespace, name] = extensionId.split('.');
    const res = await fetch(`https://open-vsx.org/api/${namespace}/${name}`, { headers: { 'user-agent': 'rokucommunity-stats-tracking' } });
    if (res.status === 404) {
        return undefined;
    }
    if (!res.ok) {
        throw new Error(`${res.status} ${res.statusText} from Open VSX for ${extensionId}`);
    }
    return (await res.json()).downloadCount;
}
