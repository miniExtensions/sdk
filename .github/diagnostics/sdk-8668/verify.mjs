import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const referenceSource = {
    commit: '63dec05aa23c2b0e0445645a6f618441e45740f7',
    tree: 'ece56be6fdf30ab2e8e18cc7002ee8e3f4a5f08e',
};
const referenceCi = {
    repository: 'miniExtensions/sdk',
    event: 'push',
    runId: '46506052094',
    runAttempt: '1',
    workflowSha: referenceSource.commit,
};
const referencePackage = {
    name: '@miniextensions/sdk',
    version: '0.1.0-alpha.0',
    filename: 'miniextensions-sdk-0.1.0-alpha.0.tgz',
    bytes: 6368731,
    sha256: 'd956ebf25bc9216d270849cb473c7640c459c6e0fd6cfb6213f5f3178777c8fc',
};
const referenceManifest = '7bdf8643dd84108bf15423a76b60e23d65bd50376aeb5bfea3597677de310393';
const referenceInventorySha = '4b3b2a5e13c53175b384088e881e5494a98dbdd9d45d8fc408776f3d45f1df4d';
const lanes = {
    react19: {
        react: '19.2.0',
        caseCount: 45,
        memberCount: 488,
        referenceSums: 'f9211452bb882e16c86f634c34d5df1d3450d703fb5e1509949300fb9e7208ed',
        preparedRequests: 10825,
        finalRequests: 11514,
    },
    react18: {
        react: '18.3.1',
        caseCount: 46,
        memberCount: 500,
        referenceSums: 'c12298ec73b908bf9dd120072ee5239c1c01e7da0d4f8deae127687518184c02',
        preparedRequests: 10832,
        finalRequests: 11521,
    },
};
const chrome = '158.0.8127.36';
const cutoffMs = 13 * 60 * 1000;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const hexDigest = /^[a-f0-9]{64}$/;
const emptyNetwork = /^(external|externalRequests|unexpectedRequests)$/i;

const historicalLockSha256 = '17d641e06c51e4cdb730bed01e6ad99ec5f5027c4429a14cb9c86013d6ffa81c';
const archiveFilename = 'miniextensions-sdk-0.1.0-alpha.0.tgz';
const archiveIntegrity = 'sha512-7RC51InO9oP2MZmcHNo2AJleABdk0StsPSPjlrtPKqf8KiQvKJdsgp5V/QC5PeOA6EovkeKDXLDFO7slIMxDdQ==';
const editorPeers = '(react-dom@18.3.1(react@18.3.1))(react@18.3.1)';

function sdkLocatorRows(absoluteDirectory, relativeDirectory) {
    const absolute = 'file:' + absoluteDirectory + '/' + archiveFilename;
    const relative = 'file:' + relativeDirectory + '/' + archiveFilename;
    return [
        '        specifier: ' + absolute,
        '        version: ' + relative + editorPeers,
        "  '@miniextensions/sdk@" + relative + "':",
        '    resolution: {integrity: ' + archiveIntegrity + ', tarball: ' + relative + '}',
        "  '@miniextensions/sdk@" + relative + editorPeers + "':",
    ];
}

// Only the file specifier and four pnpm-relative locators depend on the runner
// temp layout. Match complete rows before translating to their historical
// spelling, then require the hash of the entire retained dependency graph.
export function normalizeReferenceLock(bytes, { runnerTemp, runId } = {}) {
    assert(Buffer.isBuffer(bytes), 'Expected the retained lockfile bytes');
    let originalLayout = bytes;
    if (runnerTemp !== undefined || runId !== undefined) {
        assert.equal(typeof runId, 'string', 'Expected the outer diagnostic run ID');
        assert.match(runId, /^[1-9][0-9]*$/, 'Expected the outer diagnostic run ID');
        assert.equal(typeof runnerTemp, 'string', 'Expected the outer runner temp path');
        assert.match(runnerTemp, /^(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*)+$/, 'Expected a canonical Ubuntu runner temp path');
        assert.equal(posix.normalize(runnerTemp), runnerTemp, 'Expected a canonical Ubuntu runner temp path');
        const currentRows = sdkLocatorRows(
            runnerTemp + '/sdk-8668-' + runId + '-1/inputs/kit',
            '../../../../inputs/kit'
        );
        const historicalRows = sdkLocatorRows(
            '/home/runner/work/_temp/sdk-tested-customer-kit',
            '../../../../sdk-tested-customer-kit'
        );
        const replacements = new Map(currentRows.map((row, index) => [row, historicalRows[index]]));
        const seen = new Set();
        const lines = bytes.toString('utf8').split('\n').map((line) => {
            if (!replacements.has(line)) return line;
            assert(!seen.has(line), 'Duplicate pinned SDK locator row');
            seen.add(line);
            return replacements.get(line);
        });
        assert.equal(seen.size, currentRows.length, 'Missing exact pinned SDK locator rows');
        originalLayout = Buffer.from(lines.join('\n'));
    }
    assert.equal(
        createHash('sha256').update(originalLayout).digest('hex'),
        historicalLockSha256,
        'Pinned sibling-editor dependency graph changed after SDK locator restoration'
    );
    return originalLayout;
}

function regular(path) {
    assert(lstatSync(path).isFile(), 'Expected regular evidence file: ' + path);
    assert.equal(realpathSync(path), path, 'Redirected evidence file: ' + path);
    return readFileSync(path);
}

function directory(path) {
    assert(lstatSync(path).isDirectory(), 'Expected evidence directory: ' + path);
    assert.equal(realpathSync(path), path, 'Redirected evidence directory: ' + path);
}

function parseChecksumManifest(bytes, path) {
    const lines = bytes.toString('utf8').replace(/\r\n/g, '\n').split('\n');
    assert.equal(lines.pop(), '', 'Checksum manifest must end in a newline: ' + path);
    const members = new Map();
    const portableNames = new Set();
    for (const line of lines) {
        const match = /^([a-f0-9]{64}) {2}([A-Za-z0-9][A-Za-z0-9._-]*)$/.exec(line);
        assert(match, 'Malformed or unsafe checksum member: ' + path + ' ' + line);
        const [, digest, name] = match;
        const portableName = name.toLowerCase();
        assert(!portableNames.has(portableName), 'Duplicate checksum member: ' + name);
        portableNames.add(portableName);
        members.set(name, digest);
    }
    return members;
}

function captureEvidence(dir, lane, isReference) {
    directory(dir);
    const manifest = regular(join(dir, 'SHA256SUMS'));
    if (isReference)
        assert.equal(sha256(manifest), lane.referenceSums, 'Reference checksums changed');
    const members = parseChecksumManifest(manifest, dir);
    assert.equal(members.size, lane.memberCount, 'Unexpected number of checksummed members: ' + dir);
    assert.deepEqual(
        readdirSync(dir).sort(),
        ['SHA256SUMS', ...members.keys()].sort(),
        'Evidence directory must contain every checksummed member exactly once: ' + dir
    );
    const reports = {};
    const pngDimensions = {};
    let siblingEditorLock;
    for (const [name, digest] of members) {
        const bytes = regular(join(dir, name));
        assert.equal(sha256(bytes), digest, 'Evidence checksum mismatch: ' + join(dir, name));
        if (name.endsWith('.json')) {
            reports[name] = JSON.parse(bytes);
        } else if (name.endsWith('.png')) {
            assert.equal(bytes.subarray(0, 16).toString('hex'), '89504e470d0a1a0a0000000d49484452', 'Invalid PNG evidence: ' + name);
            const [width, height] = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
            assert(width > 0 && height > 0, 'Empty PNG evidence: ' + name);
            pngDimensions[name] = [width, height];
        } else if (name === 'html-editor-reference-lock.yaml') {
            siblingEditorLock = bytes;
        } else {
            assert.equal(name, 'html-editor-reference-install.log', 'Unexpected evidence file type');
        }
    }
    assert(reports['native-receipt.json'], 'Missing checksummed browser receipt');
    return { members, reports, pngDimensions, siblingEditorLock, receipt: reports['native-receipt.json'] };
}

export function verifyLaneReceipt(receipt, laneName, referenceCases) {
    const lane = lanes[laneName];
    assert(lane, 'Unsupported React lane: ' + laneName);
    assert.equal(receipt.schemaVersion, 1);
    assert.equal(receipt.status, 'passed');
    assert.equal(receipt.reactVersion, lane.react);
    assert.deepEqual(receipt.source, referenceSource, 'Wrong SDK source');
    assert.deepEqual(receipt.ci, referenceCi, 'Wrong source artifact CI identity');
    assert.deepEqual(receipt.package, referencePackage, 'Wrong SDK kit');
    assert.equal(receipt.fixtureManifestSha256, referenceManifest, 'Wrong proof manifest');
    assert.equal(receipt.node, 'v24.22.3');
    assert.equal(receipt.playwright, '1.64.0');
    assert.equal(receipt.chromium, chrome, 'Wrong Chromium build');
    assert.equal(receipt.browserExecutable?.version, 'Google Chrome ' + chrome);
    assert(posix.isAbsolute(receipt.browserExecutable?.path ?? ''), 'Expected resolved Ubuntu Chrome path');
    assert.equal(receipt.command, 'pnpm check:browser');
    assert.equal(receipt.channel, 'chrome');
    assert.equal(receipt.chromiumSandbox, true);
    assert.deepEqual(receipt.cleanup, { browser: 'completed', server: 'completed', consumer: 'completed' }, 'Browser, server or consumer cleanup failed');
    assert.deepEqual(receipt.network, [], 'Unexpected network traffic');
    assert.deepEqual(receipt.archiveMemberReads, { requests: lane.finalRequests, captures: 1164, entries: 1164 }, 'Final archive counts changed');
    assert(Number.isFinite(receipt.preparationDurationMs) && receipt.preparationDurationMs > 0, 'Missing positive preparation duration');
    assert(Array.isArray(receipt.results), 'Missing browser case results');
    const cases = receipt.results.map(({ name, status }) => {
        assert.equal(status, 'passed', 'Browser case failed: ' + name);
        assert.match(name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        return name;
    });
    assert.equal(cases.length, lane.caseCount, 'Browser case count changed');
    assert.equal(new Set(cases).size, cases.length, 'Duplicate browser case');
    if (referenceCases) assert.deepEqual(cases, referenceCases, 'Browser case order or inventory changed');
    return cases;
}

const sessionCases = [
    'session-off',
    'session-on',
    'session-event-session-clear',
    'session-event-session-key',
    'session-event-local-clear',
    'session-event-local-key',
];

// These fields varied in the pinned reference and a second completed lane
// with the same harness. Preserve the rest of every case and AX snapshot.
export function stableCaseEvidence(results) {
    const cases = structuredClone(results);
    const find = name => {
        const found = cases.find(item => item.name === name);
        assert(found, 'Missing case evidence: ' + name);
        return found;
    };
    const readonly = find('complete-readonly-text');
    const link = /^(    - link "http:\/\/127\.0\.0\.1:)([1-9][0-9]{0,4})(\/complete-readonly-text-target":)$/gm;
    const target = /^(      - \/url: http:\/\/127\.0\.0\.1:)([1-9][0-9]{0,4})(\/complete-readonly-text-target)$/gm;
    const ports = [];
    for (const pattern of [link, target]) {
        let matches = 0;
        readonly.ax = readonly.ax.replace(pattern, (_, prefix, port, suffix) => {
            assert(Number(port) <= 65535, 'Invalid lane loopback port');
            ports.push(port);
            matches++;
            return prefix + '<lane-port>' + suffix;
        });
        assert.equal(matches, 2, 'Readonly accessibility evidence has different loopback links');
    }
    assert.equal(new Set(ports).size, 1, 'Readonly accessibility evidence uses different lane ports');
    const [port] = ports;

    const csv = find('csv-export').state.calls;
    assert(Array.isArray(csv.urls), 'Missing CSV allocations');
    assert.equal(csv.urls.length, 6, 'CSV allocation count differs');
    assert.equal(new Set(csv.urls).size, 6, 'Duplicate CSV allocations');
    assert.deepEqual(csv.revoked, csv.urls, 'CSV revocations differ from allocations');
    const archiveUrl = new RegExp(
        '^blob:http://127\\.0\\.0\\.1:' + port +
        '/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'
    );
    for (const url of csv.urls) assert.match(url, archiveUrl, 'Unexpected CSV allocation URL');
    csv.urls = csv.urls.map((_, index) => '<lane-blob-' + (index + 1) + '>');
    csv.revoked = [...csv.urls];

    const calendly = find('calendly-frame-lifecycle').state;
    const calendlyPrefix = 'https://calendly.com/synthetic/no-bookings?keep=yes&email=synthetic%2Bqa%26team%40example.invalid&name=Synthetic+%26+Team&embed_domain=http%3A%2F%2F127.0.0.1%3A';
    const calendlySuffix = '&embed_type=PopupText';
    assert.equal(calendly.url, calendlyPrefix + port + calendlySuffix, 'Calendly fixture URL or lane port changed');
    calendly.url = calendlyPrefix + '<lane-port>' + calendlySuffix;

    for (const format of ['esm', 'cjs']) {
        const chart = find('complete-portal-chart-' + format).state.lifecycle[2];
        assert.equal(chart.id, 2);
        assert.equal(chart.kind, 'candidate');
        // These callbacks count browser-scheduled work. The case verifies the
        // interaction and lifecycle separately before emitting these totals.
        for (const field of ['draws', 'events']) {
            assert(Number.isSafeInteger(chart[field]) && chart[field] > 0, 'Invalid chart observation: ' + field);
            chart[field] = '<observed-positive-count>';
        }
    }
    for (const name of sessionCases) {
        let previous = 0;
        const { events } = find(name).state;
        assert(Array.isArray(events) && events.length > 0, 'Missing session event evidence: ' + name);
        for (const event of events) {
            assert(Number.isFinite(event.at) && event.at >= previous, 'Invalid session timestamp: ' + name);
            previous = event.at;
            event.at = '<observed-monotonic-time>';
        }
    }
    return cases;
}

function verifyStableCases(baseline, candidate) {
    const before = stableCaseEvidence(baseline);
    const after = stableCaseEvidence(candidate);
    assert.equal(after.length, before.length);
    for (const [index, item] of before.entries()) {
        const { state, ax, ...identity } = after[index];
        const { state: beforeState, ax: beforeAx, ...beforeIdentity } = item;
        assert.deepEqual(identity, beforeIdentity, 'Browser case identity differs');
        assert.deepEqual(state, beforeState, 'Stable browser case state differs: ' + item.name);
        assert.equal(ax, beforeAx, 'Accessibility snapshot differs: ' + item.name);
    }
}

function projectEvidence(reports, checksums, laneName) {
    const stable = {};
    let screenshotReferences = 0;
    let liveDocumentDigests = 0;
    const visit = (item, path) => {
        if (!item || typeof item !== 'object') return;
        for (const [key, value] of Object.entries(item)) {
            const here = [...path, key];
            const label = here.join('/');
            if (emptyNetwork.test(key)) {
                if (Array.isArray(value)) assert.deepEqual(value, [], 'Unexpected network: ' + label);
                else assert.equal(value, 0, 'Unexpected network count: ' + label);
            }
            if (typeof value === 'string') {
                const isDigest = /sha256$/i.test(key) || (path.at(-1) === 'archiveInputs' && !Array.isArray(item));
                if (!isDigest) continue;
                assert.match(value, hexDigest, 'Malformed digest: ' + label);
                if (key === 'sha256' && path.some(part => /^screenshots?$/i.test(part))) {
                    const name = posix.basename(item.path ?? item.name ?? item.file ?? item.filename ?? '');
                    assert(checksums.has(name), 'Screenshot digest lacks artifact: ' + label);
                    assert.equal(value, checksums.get(name), 'Screenshot digest mismatches artifact: ' + label);
                    screenshotReferences++;
                } else if (key === 'documentSha256') {
                    // The lookup fixture compares this live DOM before and
                    // after trusted interactions within each process.
                    liveDocumentDigests++;
                } else {
                    stable[label] = value;
                }
            } else {
                visit(value, here);
            }
        }
    };
    let siblingEditorBundleSha256;
    for (const [name, report] of Object.entries(reports)) {
        if (laneName === 'react18' && name === 'native-receipt.json') {
            // The producer embeds a fresh CSP nonce in this bundle. Record
            // its digest for this execution and compare every other leaf.
            const { bundleSha256, ...htmlEditorReference } = report.htmlEditorReference ?? {};
            assert.equal(htmlEditorReference.status, 'passed', 'Missing passed sibling editor runtime proof');
            assert(
                typeof bundleSha256 === 'string' && hexDigest.test(bundleSha256),
                'Missing or invalid sibling editor runtime bundle SHA-256'
            );
            siblingEditorBundleSha256 = bundleSha256;
            visit({ ...report, htmlEditorReference }, [name]);
        } else {
            visit(report, [name]);
        }
    }
    return { stable, screenshotReferences, liveDocumentDigests, siblingEditorBundleSha256 };
}

function readLogRecords(log) {
    const records = { preparation: [], summaries: [], runner: [], marks: [] };
    for (const raw of log.split(/\r?\n/)) {
        const line = raw.replace(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z /, '');
        const prefixes = [
            ['Archive-bound browser preparation: ', records.preparation],
            ['Native Chromium lane: ', records.summaries],
            ['Native Chromium runner: ', records.runner],
        ];
        for (const [prefix, values] of prefixes) {
            if (line.startsWith(prefix)) values.push(JSON.parse(line.slice(prefix.length)));
        }
        if (line.startsWith('{') && line.includes('"type":"native-browser-phase"'))
            records.marks.push(JSON.parse(line));
    }
    return records;
}

function milliseconds(ns) {
    return Number(ns) / 1e6;
}

function verifyPhases(events, lane) {
    const own = events.filter(mark => mark.react === lane.react);
    assert.equal(own.length, 100, 'Expected 50 timing start/end pairs: ' + lane.react);
    const pairs = [];
    let previousEnd = 0n;
    for (let index = 0; index < own.length; index += 2) {
        const [start, end] = own.slice(index, index + 2);
        assert.equal(start.event, 'start');
        assert.equal(start.outcome, undefined);
        assert.equal(start.elapsedNs, undefined);
        assert.equal(end.event, 'end');
        assert.equal(start.format, end.format);
        assert.equal(start.phase, end.phase);
        assert.equal(end.outcome, 'returned', 'Measured browser phase failed: ' + end.phase);
        assert.match(start.atNs, /^[1-9][0-9]*$/);
        assert.match(end.atNs, /^[1-9][0-9]*$/);
        assert.match(end.elapsedNs, /^[1-9][0-9]*$/);
        const startNs = BigInt(start.atNs);
        const endNs = BigInt(end.atNs);
        const elapsedNs = BigInt(end.elapsedNs);
        assert(startNs >= previousEnd, 'Overlapping or out-of-order phases: ' + start.phase);
        assert(endNs > startNs, 'Nonpositive phase time: ' + end.phase);
        assert.equal(elapsedNs, endNs - startNs, 'Phase elapsed mismatch: ' + end.phase);
        previousEnd = endNs;
        pairs.push({ format: start.format, phase: start.phase, elapsedMs: milliseconds(elapsedNs) });
    }
    assert.equal(sha256(JSON.stringify(pairs.map(({ format, phase }) => [format, phase]))), referenceInventorySha, 'Measured phase sequence changed: ' + lane.react);
    return {
        count: pairs.length,
        wallMs: milliseconds(previousEnd - BigInt(own[0].atNs)),
        sumMs: pairs.reduce((sum, phase) => sum + phase.elapsedMs, 0),
        pairs,
    };
}

function parseUtc(value) {
    assert.match(value, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    const epoch = Date.parse(value);
    assert(Number.isFinite(epoch) && new Date(epoch).toISOString() === value, 'Bad lane UTC time: ' + value);
    return epoch;
}

export function parseArmLog(log, receipts) {
    const { preparation, summaries, runner, marks } = readLogRecords(log);
    assert.equal(runner.length, 1, 'Expected one Ubuntu runner sample');
    assert.equal(runner[0].availableParallelism, 4, 'Unexpected runner CPU count');
    assert(Number.isSafeInteger(runner[0].memoryBytes) && runner[0].memoryBytes > 0, 'Missing runner memory');
    assert.equal(preparation.length, 2, 'Expected two preparations');
    assert.equal(summaries.length, 2, 'Expected two lane completion summaries');
    assert.equal(marks.length, 200, 'Unexpected total phase event count');
    const measured = {};
    let pairStart = Infinity;
    let pairEnd = 0;
    for (const [laneName, lane] of Object.entries(lanes)) {
        const receipt = receipts[laneName];
        const prep = preparation.filter(item => item.durationMs === receipt.preparationDurationMs);
        assert.equal(prep.length, 1, 'Preparation duration does not bind one log entry: ' + laneName);
        assert.deepEqual(prep[0], { durationMs: receipt.preparationDurationMs, requests: lane.preparedRequests, captures: 1153, entries: 1153 });
        const summary = summaries.filter(item => item.reactVersion === lane.react);
        assert.equal(summary.length, 1, 'Missing or duplicate terminal lane: ' + laneName);
        assert.equal(summary[0].outcome, 'passed');
        assert.equal(summary[0].archiveSha256, referencePackage.sha256);
        assert.deepEqual(summary[0].cases, receipt.results.map(item => item.name), 'Logged cases do not match lane receipt');
        const start = parseUtc(summary[0].startedAt);
        const end = parseUtc(summary[0].completedAt);
        const totalMs = end - start;
        assert(totalMs > 0 && totalMs <= cutoffMs, 'Lane exceeded the 13-minute bound: ' + laneName);
        const measuredPhases = verifyPhases(marks, lane);
        assert(measuredPhases.wallMs > 0 && measuredPhases.wallMs + receipt.preparationDurationMs < totalMs, 'Preparation and phase elapsed outside their lane bounds: ' + laneName);
        pairStart = Math.min(pairStart, start);
        pairEnd = Math.max(pairEnd, end);
        measured[laneName] = {
            reactVersion: lane.react,
            cases: receipt.results.length,
            preparationMs: receipt.preparationDurationMs,
            preparationCounts: { requests: prep[0].requests, captures: prep[0].captures, entries: prep[0].entries },
            finalCounts: receipt.archiveMemberReads,
            phaseMs: measuredPhases.wallMs,
            phaseSumMs: measuredPhases.sumMs,
            phasePairs: measuredPhases.count,
            phases: measuredPhases.pairs,
            laneMs: totalMs,
            cleanup: receipt.cleanup,
        };
    }
    assert(pairEnd - pairStart <= cutoffMs, 'Pair exceeded 13 minutes');
    return { runner: runner[0], pairMs: pairEnd - pairStart, lanes: measured };
}

export function verifyComparison(resultsRoot, execution) {
    const root = resolve(resultsRoot);
    directory(root);
    const results = {};
    const reference = {};
    for (const [laneName, lane] of Object.entries(lanes)) {
        for (const arm of ['reference', 'baseline', 'candidate']) {
            const group = join(root, arm);
            directory(group);
            const evidence = captureEvidence(join(group, laneName), lane, arm === 'reference');
            const cases = verifyLaneReceipt(evidence.receipt, laneName, reference[laneName]?.cases);
            const { stable, screenshotReferences, liveDocumentDigests, siblingEditorBundleSha256 } =
                projectEvidence(evidence.reports, evidence.members, laneName);
            if (arm === 'reference') {
                reference[laneName] = { ...evidence, cases, stable, screenshotReferences, liveDocumentDigests, siblingEditorBundleSha256 };
                continue;
            }
            assert.deepEqual([...evidence.members.keys()].sort(), [...reference[laneName].members.keys()].sort(), 'Evidence inventory changed: ' + arm + ' ' + laneName);
            assert.deepEqual(evidence.pngDimensions, reference[laneName].pngDimensions, 'Screenshot dimensions changed: ' + arm + ' ' + laneName);
            assert.deepEqual(stable, reference[laneName].stable, 'Stable source, fixture, bundle or case digest changed: ' + arm + ' ' + laneName);
            assert.equal(screenshotReferences, reference[laneName].screenshotReferences, 'Screenshot-reference coverage changed');
            assert.equal(liveDocumentDigests, reference[laneName].liveDocumentDigests, 'Mounted-document witness coverage changed');
            results[arm] ??= {};
            results[arm][laneName] = { ...evidence, siblingEditorBundleSha256 };
        }
        const baseline = results.baseline[laneName];
        const candidate = results.candidate[laneName];
        assert.deepEqual(baseline.receipt.browserExecutable, candidate.receipt.browserExecutable, 'Ubuntu Chrome executable path differs between arms');
        verifyStableCases(baseline.receipt.results, candidate.receipt.results);
        if (laneName === 'react18') {
            assert.deepEqual(baseline.siblingEditorLock, candidate.siblingEditorLock, 'Raw sibling editor locks differ between arms');
            const historical = normalizeReferenceLock(reference[laneName].siblingEditorLock);
            const normalized = normalizeReferenceLock(baseline.siblingEditorLock, execution);
            assert.deepEqual(normalized, historical, 'Sibling editor reference dependency graph changed');
        }
    }
    const comparison = {};
    for (const arm of ['baseline', 'candidate']) {
        const receipts = Object.fromEntries(Object.keys(lanes).map(lane => [lane, results[arm][lane].receipt]));
        comparison[arm] = parseArmLog(regular(join(root, arm + '.log')).toString('utf8'), receipts);
        for (const lane of Object.keys(lanes)) {
            const evidence = results[arm][lane];
            const changed = [...evidence.members].filter(([name, hash]) => hash !== reference[lane].members.get(name)).map(([name]) => name);
            comparison[arm].lanes[lane].evidence = {
                members: evidence.members.size,
                exactStableDigestLeaves: Object.keys(reference[lane].stable).length,
                screenshots: Object.keys(evidence.pngDimensions).length,
                screenshotReceiptReferences: reference[lane].screenshotReferences,
                inProcessDocumentDigests: reference[lane].liveDocumentDigests,
                rawFilesChangedFromHistoricalReference: changed,
            };
        }
    }
    assert.deepEqual(comparison.baseline.runner, comparison.candidate.runner, 'Runner settings differ between arms');
    return {
        outcome: 'passed',
        source: referenceSource,
        originalArtifactRun: referenceCi,
        package: referencePackage,
        fixtureManifestSha256: referenceManifest,
        browser: results.baseline.react19.receipt.browserExecutable,
        siblingEditorBundleSha256: {
            reference: reference.react18.siblingEditorBundleSha256,
            baseline: results.baseline.react18.siblingEditorBundleSha256,
            candidate: results.candidate.react18.siblingEditorBundleSha256,
        },
        siblingEditorLock: {
            rawSha256: sha256(results.baseline.react18.siblingEditorLock),
            historicalGraphSha256: historicalLockSha256,
        },
        ...comparison,
    };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
    assert.equal(process.argv.length, 3, 'Pass the comparison results root');
    const [root] = process.argv.slice(2);
    const { RUNNER_TEMP: runnerTemp, GITHUB_RUN_ID: runId, GITHUB_RUN_ATTEMPT: attempt } = process.env;
    assert.equal(attempt, '1', 'Expected the first outer diagnostic attempt');
    assert.match(runId ?? '', /^[1-9][0-9]*$/, 'Expected the real diagnostic run ID');
    assert.equal(resolve(root), join(runnerTemp, 'sdk-8668-' + runId + '-1', 'results'), 'Unexpected diagnostic results root');
    console.log(JSON.stringify(verifyComparison(root, { runnerTemp, runId }), null, 2));
}
