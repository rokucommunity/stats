// Copies the VS Code extension's daily usage aggregates from the private telemetry-archive repo into
// data/telemetry/vscode-extension.json. telemetry-archive builds that file from its raw App Insights export with only
// counts in it; this script only keeps the fields it knows and checks every value is a number, so an accidental change
// over there can't leak anything into this public repo.
//
// Auth: TELEMETRY_ARCHIVE_TOKEN (CI mints one from the rokucommunity-bot app), else your `gh` login.
//
// Usage: node scripts/fetch-telemetry.mjs
//        node scripts/fetch-telemetry.mjs --from ../telemetry-archive/aggregates/vscode-extension.json   (local copy)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { root } from './vscode-common.mjs';

const SOURCE = 'https://api.github.com/repos/rokucommunity/telemetry-archive/contents/aggregates/vscode-extension.json';
const outFile = path.join(root, 'data', 'telemetry', 'vscode-extension.json');

const COUNTS = [
    'activeMachines', 'activeMachines7d', 'activeMachines28d',
    'activeMachines30d', 'activeMachines90d', 'activeMachines182d', 'activeMachines365d', 'activeMachines730d', 'activeMachinesYtd', 'activeMachinesAllTime',
    'debuggingMachines', 'startups', 'debugSessions', 'remoteControlToggles'
];
const BREAKDOWNS = ['editor', 'os', 'extensionVersion', 'country', 'rokuOs', 'debugConnection', 'resolution'];

const fromIndex = process.argv.indexOf('--from');
const source = fromIndex !== -1
    ? JSON.parse(fs.readFileSync(process.argv[fromIndex + 1], 'utf8'))
    : await download();
if (!source) {
    process.exit(0);
}

const days = source.days.map(day => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date)) {
        throw new Error(`Unexpected date ${JSON.stringify(day.date)}`);
    }
    const out = { date: day.date };
    for (const key of COUNTS) {
        // a field telemetry-archive doesn't produce yet comes through as null rather than failing the run
        out[key] = count(day[key] ?? null, `${day.date} ${key}`, true);
    }
    for (const key of BREAKDOWNS) {
        out[key] = {};
        for (const [value, n] of Object.entries(day[key] ?? {})) {
            out[key][value] = count(n, `${day.date} ${key}.${value}`);
            if (n < source.minMachines && value !== 'Other') {
                throw new Error(`${day.date} ${key}.${value} has ${n} machines, under the ${source.minMachines} minimum`);
            }
        }
    }
    return out;
});

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify({ minMachines: source.minMachines, days }, null, 1) + '\n');
console.log(`[telemetry] ${days.length} days (${days[0]?.date ?? '-'} to ${days.at(-1)?.date ?? '-'})`);

function count(n, label, nullable = false) {
    if ((nullable && n === null) || (Number.isInteger(n) && n >= 0)) {
        return n;
    }
    throw new Error(`Expected a count for ${label}, got ${JSON.stringify(n)}`);
}

async function download() {
    const token = process.env.TELEMETRY_ARCHIVE_TOKEN || ghToken();
    if (!token) {
        console.warn('No TELEMETRY_ARCHIVE_TOKEN and no gh login; skipping telemetry');
        return undefined;
    }
    const res = await fetch(SOURCE, {
        headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github.raw+json', 'user-agent': 'rokucommunity-stats-tracking' }
    });
    if (!res.ok) {
        throw new Error(`${res.status} ${res.statusText} reading telemetry-archive's aggregates`);
    }
    return res.json();
}

function ghToken() {
    try {
        return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
    } catch {
        return undefined;
    }
}
