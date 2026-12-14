// Copies the VS Code extension's daily usage aggregates from the private telemetry-archive repo into
// data/telemetry/vscode-extension.json. telemetry-archive builds that file from its raw App Insights export with only
// counts in it; this script only keeps the fields the site shows, checks every count is a number, checks every
// breakdown value looks like a plain name seen on at least minMachines machines, and never prints a rejected value
// (Actions logs on this public repo are public), so an accidental change over there can't leak anything here.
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

// Only what the site shows. telemetry-archive produces more (startups, extension versions, screen resolutions...);
// those stay private unless a chart needs them, at which point add them here.
const COUNTS = [
    'activeMachines7d', 'activeMachines28d',
    'activeMachines30d', 'activeMachines90d', 'activeMachines182d', 'activeMachines365d', 'activeMachines730d', 'activeMachinesYtd', 'activeMachinesAllTime',
    'debugSessions'
];
const BREAKDOWNS = ['editor', 'os', 'country', 'rokuOs'];
// breakdown values are names like "Visual Studio Code", "United States" or "15.3"; anything else is refused
const VALUE_NAME = /^[\p{L}\p{N} .,'()&+-]{1,48}$/u;

const fromIndex = process.argv.indexOf('--from');
const source = fromIndex !== -1
    ? JSON.parse(fs.readFileSync(process.argv[fromIndex + 1], 'utf8'))
    : await download();
if (!source) {
    process.exit(0);
}

const days = source.days.map(day => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date)) {
        throw new Error('A day in the aggregates has a malformed date');
    }
    const out = { date: day.date };
    for (const key of COUNTS) {
        // a field telemetry-archive doesn't produce yet comes through as null rather than failing the run
        out[key] = count(day[key] ?? null, `${day.date} ${key}`, true);
    }
    for (const key of BREAKDOWNS) {
        out[key] = {};
        for (const [value, n] of Object.entries(day[key] ?? {})) {
            // the value itself is never echoed: if it's wrong it may be exactly what mustn't be published
            if (!VALUE_NAME.test(value)) {
                throw new Error(`${day.date} ${key} has a value that doesn't look like a plain name`);
            }
            out[key][value] = count(n, `${day.date} ${key} (one of its values)`);
            if (n < source.minMachines && value !== 'Other') {
                throw new Error(`${day.date} ${key} has a value on fewer than ${source.minMachines} machines`);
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
    throw new Error(`Expected a count for ${label}`);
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
