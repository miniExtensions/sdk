import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { execPackageFileSync } from './package-manager-launch.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
    mkdtemp,
    mkdir,
    readFile,
    readdir,
    realpath,
    rm,
    symlink,
    writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { transformSync } from 'esbuild';
import {
    assertBrowserInputs,
    assertInstalledArchive,
    assertPackedDocLinks,
    createArchiveMemberReader,
} from './package-checks.mjs';
import { retainCheckedPackage } from './retain-checked-package.mjs';
import {
    assertPublicDistribution,
    publicPostgresRuntimeArtifacts,
} from './distribution-checks.mjs';
import {
    compilePostgresRuntime,
    postgresAttachmentRuntimeModule,
    postgresRuntimeOutputHashes,
} from './postgres-runtime-artifacts.mjs';
import './postgres-runtime-artifacts.test.mjs';
import './postgres-presentation-runtime-artifacts.test.mjs';
import {
    compilePostgresPresentationRuntime,
    postgresPresentationRuntimeModule,
    postgresPresentationRuntimeOutputHashes,
} from './postgres-presentation-runtime-artifacts.mjs';
import {
    assertPostgresRuntimeArtifactSet,
    assertPostgresRuntimeEmitter,
    postgresRuntimeArtifactSpecifications,
    postgresRuntimeRegistrySha256,
} from './postgres-runtime-artifact-registry.mjs';
import './postgres-config-receipts.test.mjs';
import './postgres-form-access-receipts.test.mjs';
import './postgres-copy-planning-receipts.test.mjs';
import './postgres-contract-declarations.test.mjs';
import { runPackedTailChecks } from './packed-tail-checks.mjs';
import {
    assertCollaboratorNeighborTarget,
    completeCollaboratorBrowserSource,
} from './complete-collaborator-browser-checks.mjs';
import { createProcessGroupObserver } from './process-group-observer.mjs';
import {
    assertStarterConfirmationSDKInputs,
    prepareStarterConfirmationProof,
} from './browser-linked-child-confirmation-native.mjs';
import './process-group-observer.test.mjs';
import './attachment-phase-receipts.test.mjs';
import './browser-rich-text-zoom.test.mjs';
import './browser-rich-text-focus.test.mjs';
import './portal-chart-inputs.test.mjs';
import './collaborator-inputs.test.mjs';
import './source-package-checks.test.mjs';
import './npm-release-age.test.mjs';
import './package-manager-launch.test.mjs';
import './age-qualified-consumer-install.test.mjs';
import {
    assertPrivacyProofInventory,
    privacyScenarioInventory,
    privacyAuthScenarioInventory,
} from './privacy-proof-inventory.mjs';

async function temporaryRoot(t) {
    const root = await realpath(
        await mkdtemp(join(tmpdir(), 'sdk-package-guard-'))
    );
    t.after(() => rm(root, { recursive: true, force: true }));
    return root;
}

async function write(root, path, content) {
    const target = join(root, path);
    await mkdir(join(target, '..'), { recursive: true });
    await writeFile(target, content);
}

async function archiveFixture(
    t,
    values = { 'a.txt': 'alpha', 'b.txt': 'bravo' }
) {
    const root = await temporaryRoot(t);
    const archive = join(root, 'sdk.tgz');
    for (const [name, bytes] of Object.entries(values))
        await write(root, 'package/' + name, bytes);
    const pack = () =>
        execFileSync('tar', ['-czf', archive, '-C', root, 'package']);
    pack();
    const expectedSha256 = createHash('sha256')
        .update(await readFile(archive))
        .digest('hex');
    return {
        root,
        archive,
        pack,
        reader: () =>
            createArchiveMemberReader({ archivePath: archive, expectedSha256 }),
    };
}

test('archive reader reuses admitted members without exposing mutable cached bytes', async (t) => {
    const fixture = await archiveFixture(t);
    const read = fixture.reader();
    read('package/a.txt').fill(0);
    assert.equal(read('package/a.txt').toString(), 'alpha');
    assert.equal(read('package/b.txt').toString(), 'bravo');
    assert.deepEqual(read.stats(), { requests: 3, captures: 2, entries: 2 });
    assert(Object.isFrozen(read.stats()));
});

test('warm archive reads still reject changed installed bytes and archive replacements', async (t) => {
    const fixture = await archiveFixture(t);
    const read = fixture.reader();
    const installed = join(fixture.root, 'installed.txt');
    await writeFile(installed, 'alpha');
    assert.deepEqual(await readFile(installed), read('package/a.txt'));
    await writeFile(installed, 'other');
    const changed = await readFile(installed);
    assert.throws(() => assert.deepEqual(changed, read('package/a.txt')));
    const admitted = await readFile(fixture.archive);
    const changedHeader = Buffer.from(admitted);
    changedHeader[4] ^= 1; // Gzip header timestamp, with the same member bytes.
    await writeFile(fixture.archive, changedHeader);
    assert.throws(
        () => read('package/a.txt'),
        /Admitted archive bytes changed/
    );
    await writeFile(fixture.archive, admitted);
    assert.equal(read('package/a.txt').toString(), 'alpha');
    await write(fixture.root, 'package/a.txt', 'omega');
    fixture.pack();
    assert.throws(
        () => read('package/a.txt'),
        /Admitted archive bytes changed/
    );
});

test('archive readers isolate their admitted archives and exact package paths', async (t) => {
    const a = (await archiveFixture(t)).reader();
    const b = (await archiveFixture(t, { 'a.txt': 'omega' })).reader();
    assert.equal(a('package/a.txt').toString(), 'alpha');
    assert.equal(b('package/a.txt').toString(), 'omega');
    for (const member of [
        '/package/a.txt',
        'package/',
        'package/directory/',
        'package/*.txt',
        'package/a?.txt',
        'package/[ab].txt',
        'package/../a.txt',
        'package/./a.txt',
        'package/a\\b',
        'package/a\0b',
    ])
        assert.throws(() => a(member), /exact package path/);
});

test('warm archive reads reject symlink substitution and redirected parent paths', async (t) => {
    const fixture = await archiveFixture(t);
    const read = fixture.reader();
    read('package/a.txt');
    const saved = join(fixture.root, 'saved.tgz');
    await writeFile(saved, await readFile(fixture.archive));
    await rm(fixture.archive);
    await symlink(saved, fixture.archive);
    assert.throws(() => read('package/a.txt'), /regular file/);
    const redirected = join(fixture.root, 'redirected');
    await symlink(fixture.root, redirected);
    const throughParent = createArchiveMemberReader({
        archivePath: join(redirected, 'saved.tgz'),
        expectedSha256: createHash('sha256')
            .update(await readFile(saved))
            .digest('hex'),
    });
    assert.throws(() => throughParent('package/a.txt'), /not be redirected/);
});

test('archive reader preserves the default capture guard and does not cache failures', async (t) => {
    const fixture = await archiveFixture(t, {
        'large.bin': Buffer.alloc(1024 * 1024 + 1, 65),
    });
    const read = fixture.reader();
    for (let attempt = 0; attempt < 2; attempt++)
        assert.throws(
            () => read('package/large.bin'),
            (error) => error.code === 'ENOBUFS'
        );
    assert.deepEqual(read.stats(), { requests: 2, captures: 2, entries: 0 });
    assert.throws(() => read('package/missing.txt'));
    assert.equal(read.stats().entries, 0);
});

test('archive reader rejects an incorrect admitted digest before extraction', async (t) => {
    const fixture = await archiveFixture(t);
    const read = createArchiveMemberReader({
        archivePath: fixture.archive,
        expectedSha256: '0'.repeat(64),
    });
    assert.throws(
        () => read('package/a.txt'),
        /Admitted archive bytes changed/
    );
    assert.deepEqual(read.stats(), { requests: 0, captures: 0, entries: 0 });
});

test('warm archive reads reject replacement by a directory', async (t) => {
    const fixture = await archiveFixture(t);
    const read = fixture.reader();
    read('package/a.txt');
    await rm(fixture.archive);
    await mkdir(fixture.archive);
    assert.throws(() => read('package/a.txt'), /regular file/);
});

test('collaborator native fixture emits valid ESM and CommonJS browser JavaScript', () => {
    // The React page is generated inside a raw string, beyond this module's
    // own syntax check. Parse both real outputs without launching a browser.
    for (const format of ['esm', 'cjs'])
        assert.doesNotThrow(() =>
            transformSync(completeCollaboratorBrowserSource(format), {
                loader: 'js',
                format: 'esm',
                target: 'es2022',
            })
        );
});

test('collaborator native neighbor geometry distinguishes overlap, modality and occlusion', async (t) => {
    // Measured in the retained React 19.2.0 native failure receipt. The
    // negative control below puts a synthetic target inside that real popup;
    // the native fixture separately measures its original-layout target.
    const popupRect = { left: 17, right: 495, top: 159, bottom: 249 };
    const clearTarget = {
        targetRect: { left: 520, right: 690, top: 190, bottom: 214 },
        popupRect,
        visible: true,
        disabled: false,
        inert: false,
        ariaHidden: false,
        hitTarget: true,
        hitPopup: false,
    };
    await t.test(
        'rejects a target covered by the retained popup bounds',
        () => {
            assert.throws(
                () =>
                    assertCollaboratorNeighborTarget({
                        ...clearTarget,
                        targetRect: {
                            left: 16,
                            right: 150,
                            top: 210,
                            bottom: 234,
                        },
                        hitTarget: false,
                        hitPopup: true,
                    }),
                /popup/i
            );
        }
    );
    await t.test('accepts an independently reachable sibling control', () => {
        assert.doesNotThrow(() =>
            assertCollaboratorNeighborTarget(clearTarget)
        );
    });
    await t.test(
        'rejects inert or hidden siblings even outside the popup',
        () => {
            for (const policy of [{ inert: true }, { ariaHidden: true }])
                assert.throws(
                    () =>
                        assertCollaboratorNeighborTarget({
                            ...clearTarget,
                            ...policy,
                        }),
                    /inert|hidden/i
                );
        }
    );
    await t.test(
        'rejects a separate overlay at an otherwise clear point',
        () => {
            assert.throws(
                () =>
                    assertCollaboratorNeighborTarget({
                        ...clearTarget,
                        hitTarget: false,
                    }),
                /hit|occlu|pointer/i
            );
        }
    );
    await t.test('rejects absent or invalid geometry', () => {
        for (const targetRect of [
            null,
            { left: 520, right: 520, top: 190, bottom: 214 },
            { left: NaN, right: 690, top: 190, bottom: 214 },
        ])
            assert.throws(() =>
                assertCollaboratorNeighborTarget({
                    ...clearTarget,
                    targetRect,
                })
            );
    });
});

test('documented source starter install refreshes a same-version archive lock', async (t) => {
    const root = await temporaryRoot(t);
    const consumer = join(root, 'examples/browser');
    const archiveName = 'miniextensions-sdk-0.1.0-alpha.0.tgz';
    const spec = `file:../../${archiveName}`;
    const name = '@miniextensions/sdk';
    const version = '0.1.0-alpha.0';
    // No registry dependencies or live API: exercise npm's actual local-archive
    // integrity handling with the same name/version/path as the shipped kit.
    await write(
        root,
        'payload/package/package.json',
        JSON.stringify({ name, version })
    );
    await write(root, 'payload/package/marker.txt', 'fresh archive');
    execFileSync('tar', [
        '-czf',
        join(root, archiveName),
        '-C',
        join(root, 'payload'),
        'package',
    ]);
    const manifest = {
        name: 'source-starter-consumer',
        version,
        dependencies: { [name]: spec },
    };
    await write(
        root,
        'examples/browser/package.json',
        JSON.stringify(manifest)
    );
    await write(
        root,
        'examples/browser/package-lock.json',
        JSON.stringify({
            name: manifest.name,
            version,
            lockfileVersion: 3,
            requires: true,
            packages: {
                '': manifest,
                [`node_modules/${name}`]: {
                    version,
                    resolved: spec,
                    integrity: `sha512-${createHash('sha512').update('older same-version archive').digest('base64')}`,
                },
            },
        })
    );
    const readme = await readFile(
        new URL('../examples/browser/README.md', import.meta.url),
        'utf8'
    );
    const installCommand = (source) => {
        const section = source
            .replace(/\r\n/g, '\n')
            .split('## Run from a source checkout\n')[1]
            ?.split('\n## ')[0];
        const body = section?.match(/```sh\n([\s\S]*?)```/)?.[1];
        const install = body
            ?.split('\n')
            .filter((line) => line.startsWith('npm install'));
        assert.equal(
            install?.length,
            1,
            'Expected one source-startup install command'
        );
        return install[0].split(/\s+/).slice(1);
    };
    const lf = readme.replace(/\r\n/g, '\n');
    const args = installCommand(readme);
    assert.deepEqual(installCommand(lf), args);
    assert.deepEqual(installCommand(lf.replace(/\n/g, '\r\n')), args);
    const options = {
        cwd: consumer,
        encoding: 'utf8',
        timeout: 30000,
        env: {
            ...process.env,
            npm_config_cache: join(root, 'npm-cache'),
            npm_config_offline: 'true',
            npm_config_audit: 'false',
            npm_config_fund: 'false',
            npm_config_ignore_scripts: 'true',
        },
    };
    execPackageFileSync('npm', args, options);
    const lock = JSON.parse(
        await readFile(join(consumer, 'package-lock.json'), 'utf8')
    );
    const integrity = `sha512-${createHash('sha512')
        .update(await readFile(join(root, archiveName)))
        .digest('base64')}`;
    assert.equal(lock.packages[`node_modules/${name}`].integrity, integrity);
    assert.equal(
        await readFile(
            join(consumer, `node_modules/${name}/marker.txt`),
            'utf8'
        ),
        'fresh archive'
    );
    // The refreshed lock must also support a clean reinstall of that archive.
    await rm(join(consumer, 'node_modules'), { recursive: true, force: true });
    execPackageFileSync(
        'npm',
        ['ci', '--ignore-scripts', '--no-audit', '--no-fund'],
        options
    );
    assert.equal(
        await readFile(
            join(consumer, `node_modules/${name}/marker.txt`),
            'utf8'
        ),
        'fresh archive'
    );
});

async function proofInventoryFixture(t) {
    const root = await temporaryRoot(t);
    const routes = [
        ...privacyScenarioInventory.map((scenario) => ['starter', scenario]),
        ...privacyAuthScenarioInventory.map((scenario) => ['auth', scenario]),
    ];
    const menu = routes
        .map(
            ([kind, scenario]) =>
                `<a href="${kind}/index.html?scenario=${scenario}">${scenario}</a>`
        )
        .join('\n');
    const readme = routes
        .map(
            ([kind, scenario]) =>
                `[${scenario}](${kind}/index.html?scenario=${scenario})`
        )
        .join('\n');
    const factory = `export function createPrivacyFixture(scenario) {
        return { fetch() { throw new Error('Inventory guard must never dispatch transport.'); },
            state: { scenario, calls: [], unexpected: [] } };
    }\n`;
    await Promise.all([
        write(root, 'package.json', '{"type":"module"}\n'),
        write(root, 'fixture.js', factory),
        write(
            root,
            'manifest.json',
            JSON.stringify({ scenarios: privacyScenarioInventory })
        ),
        write(root, 'index.html', menu),
        write(root, 'README.md', readme),
    ]);
    return { root, menu, readme };
}

function assertRuntimePrerequisites(readme) {
    const normalized = readme.replace(/\r\n/g, '\n');
    const heading = /^## Obtain the actual runtime configuration$/m;
    const configuration = normalized.split(heading)[1]?.split(/^## /m)[0];
    assert.ok(
        configuration?.trim(),
        'Runtime configuration prerequisites must be present'
    );
    assert.match(configuration, /extension\.shareId/);
    assert.match(configuration, /default-domain/);
    assert.match(configuration, /custom-domain slug is not the Share ID/);
    assert.match(configuration, /no public SDK discovery endpoint/);
    assert.match(configuration, /workspace administrator or deployment owner/);
}

test('onboarding documents stored Share ID discovery without invented setup UI', async () => {
    const root = new URL('../', import.meta.url);
    const manifest = JSON.parse(
        await readFile(new URL('package.json', root), 'utf8')
    );
    for (const path of manifest.files.filter((path) => path.endsWith('.md'))) {
        const doc = await readFile(new URL(path, root), 'utf8');
        assert.doesNotMatch(
            doc,
            /SDK[\s*-]+setup[\s*]+card|getSdkSetup|workspace[\s*]+SDK[\s*]+setup/i,
            `${path} must not direct customers to nonexistent setup UI or endpoints`
        );
    }
    const readme = await readFile(new URL('README.md', root), 'utf8');
    assertRuntimePrerequisites(readme);
    const starter = await readFile(
        new URL('examples/browser/README.md', root),
        'utf8'
    );
    assert.match(starter, /README\.md#obtain-the-actual-runtime-configuration/);
});

test('runtime configuration prerequisites accept LF and CRLF without borrowing content from other sections', async () => {
    const raw = await readFile(
        new URL('../README.md', import.meta.url),
        'utf8'
    );
    const readme = raw.replace(/\r\n/g, '\n');
    const heading = '## Obtain the actual runtime configuration';
    const withoutHeading = readme.replace(heading, '## Renamed');
    const outsideSection = readme.replace(
        heading,
        `${heading}\n\nUnrelated text.\n\n## Separate section`
    );
    for (const newline of ['\n', '\r\n']) {
        const check = (text) =>
            assertRuntimePrerequisites(text.replace(/\n/g, newline));
        check(readme);
        assert.throws(
            () => check(withoutHeading),
            /Runtime configuration prerequisites must be present/
        );
        assert.throws(() => check(outsideSection), {
            code: 'ERR_ASSERTION',
            operator: 'match',
        });
    }
});

test('privacy proof inventory accepts complete declarations without dispatching fixture transport', async (t) => {
    const fixture = await proofInventoryFixture(t);
    assert.deepEqual(await assertPrivacyProofInventory(fixture.root), {
        scenarios: 33,
        authScenarios: 5,
    });
});

test('privacy proof inventory rejects a supported teardown omitted from the manifest', async (t) => {
    const fixture = await proofInventoryFixture(t);
    await write(
        fixture.root,
        'manifest.json',
        JSON.stringify({
            scenarios: privacyScenarioInventory.filter(
                (scenario) => scenario !== 'teardown-logout'
            ),
        })
    );
    await assert.rejects(
        assertPrivacyProofInventory(fixture.root),
        /Generated manifest: supported scenario inventory differs/
    );
});

test('privacy proof inventory rejects the merged address IME route omitted from the manifest', async (t) => {
    const fixture = await proofInventoryFixture(t);
    await write(
        fixture.root,
        'manifest.json',
        JSON.stringify({
            scenarios: privacyScenarioInventory.filter(
                (scenario) => scenario !== 'address-ime'
            ),
        })
    );
    await assert.rejects(
        assertPrivacyProofInventory(fixture.root),
        /Generated manifest: supported scenario inventory differs/
    );
});

test('privacy proof inventory rejects a supported teardown omitted from the generated menu', async (t) => {
    const fixture = await proofInventoryFixture(t);
    await write(
        fixture.root,
        'index.html',
        fixture.menu
            .split('\n')
            .filter((line) => !line.includes('teardown-disconnect'))
            .join('\n')
    );
    await assert.rejects(
        assertPrivacyProofInventory(fixture.root),
        /Generated menu starter: supported scenario inventory differs/
    );
});

test('privacy proof inventory rejects an unsupported route declared in the README', async (t) => {
    const fixture = await proofInventoryFixture(t);
    await write(
        fixture.root,
        'README.md',
        fixture.readme.replace(
            'scenario=teardown-logout',
            'scenario=unsupported-route'
        )
    );
    await assert.rejects(
        assertPrivacyProofInventory(fixture.root),
        /Generated README starter: supported scenario inventory differs/
    );
});

test('privacy proof inventory rejects a factory that returns another scenario for a declared route', async (t) => {
    const fixture = await proofInventoryFixture(t);
    await write(
        fixture.root,
        'fixture.js',
        `export function createPrivacyFixture(scenario) {
        return { fetch() { throw new Error('No transport.'); },
            state: { scenario: scenario === 'teardown-logout' ? 'portal' : scenario, calls: [], unexpected: [] } };
    }\n`
    );
    await assert.rejects(
        assertPrivacyProofInventory(fixture.root),
        /teardown-logout: unsupported generated route/
    );
});

test('privacy proof inventory rejects a factory that does not support a declared route', async (t) => {
    const fixture = await proofInventoryFixture(t);
    await write(
        fixture.root,
        'fixture.js',
        `export function createPrivacyFixture(scenario) {
        if (scenario === 'teardown-disconnect') throw new Error('Unsupported synthetic route.');
        return { fetch() { throw new Error('No transport.'); }, state: { scenario, calls: [], unexpected: [] } };
    }\n`
    );
    await assert.rejects(
        assertPrivacyProofInventory(fixture.root),
        /teardown-disconnect: unsupported generated route/
    );
});

async function distributionFixture(t) {
    const root = await temporaryRoot(t);
    const hash = (value) => createHash('sha256').update(value).digest('hex');
    const internal = {
        sourceRepository: 'synthetic/private-source',
        sourceRevision: 'a'.repeat(40),
        sources: [{ path: 'synthetic/internal-source.ts' }],
        compilerVersion: '5.9.3',
        generatorSha256: hash('fixture-generator'),
        transport: 'plain JSON',
        declarationCount: 1,
        generatedSha256: hash('fixture-generated-source'),
        dependencies: ['@trpc/server', 'airtable', 'zod', '@types/node'].map(
            (name) => ({ path: name + '/fixture.d.ts', sha256: hash(name) })
        ),
        operations: [
            {
                operation: 'loadExtension',
                input: 'Input',
                output: 'Output',
                route: 'syntheticPublicRoute',
                kind: 'POST',
                transport: 'v1',
                module: 'synthetic/private-module.ts',
            },
        ],
    };
    const declaration = 'export type Fixture = string;\n';
    const provenance = {
        schemaVersion: 1,
        compilerVersion: internal.compilerVersion,
        generatorSha256: internal.generatorSha256,
        transport: internal.transport,
        declarationCount: 1,
        generatedSha256: internal.generatedSha256,
        contractDeclarationsSha256: hash(declaration),
        operations: [
            {
                operation: 'loadExtension',
                input: 'Input',
                output: 'Output',
                route: 'syntheticPublicRoute',
                kind: 'POST',
                transport: 'v1',
            },
        ],
        dependencies: ['@trpc/server', 'airtable', 'zod', '@types/node'].map(
            (name) => ({ package: name, inputSha256: [hash(name)] })
        ),
    };
    const header =
        '// Generated by scripts/generate-runtime-contracts.mjs; do not edit.\n' +
        '// Enum values are emitted as their JSON string/number literals.\n';
    const files = {
        'dist/esm/runtime/contracts/generated.js': header + 'export {};\n',
        'dist/cjs/runtime/contracts/generated.js':
            '"use strict";\n' +
            header +
            'Object.defineProperty(exports, "__esModule", { value: true });\n',
        'docs/runtime.md':
            'Packaged declaration SHA256 `' + hash(declaration) + '`.\n',
        'THIRD_PARTY_NOTICES.md': await readFile(
            new URL('../THIRD_PARTY_NOTICES.md', import.meta.url)
        ),
    };
    for (const format of ['esm', 'cjs']) {
        files[`dist/${format}/runtime/contracts/generated.d.ts`] = declaration;
        files[`dist/${format}/runtime/contracts/generated.provenance.json`] =
            JSON.stringify(provenance);
    }
    for (const [path, content] of Object.entries(files))
        await write(root, path, content);
    return {
        root,
        internal,
        provenance,
        paths: Object.keys(files),
        check: () =>
            assertPublicDistribution(root, Object.keys(files), internal),
    };
}

test('public distribution accepts captured contracts and complete notices', async (t) => {
    const fixture = await distributionFixture(t);
    await fixture.check();
});

async function postgresDistributionFixture(
    t,
    { presentation = false, receiptVersion = presentation ? 4 : 3 } = {}
) {
    const fixture = await distributionFixture(t);
    const hash = (value) => createHash('sha256').update(value).digest('hex');
    const specifications = postgresRuntimeArtifactSpecifications({
        receiptVersion,
    });
    const aliases = [
        'PostgresValue',
        'PostgresTextColumnConfig',
        'PostgresBooleanColumnConfig',
        ...(receiptVersion >= 3
            ? ['PostgresNumericColumnConfig', 'PostgresDateColumnConfig']
            : []),
        ...(receiptVersion >= 5 ? ['PostgresEnumColumnConfig'] : []),
        ...(receiptVersion >= 6 ? ['PostgresUuidColumnConfig'] : []),
        ...(receiptVersion >= 7
            ? [
                  'PostgresTimestampColumnConfig',
                  'PostgresTimestamptzColumnConfig',
              ]
            : []),
        ...(receiptVersion >= 8
            ? ['PostgresTimeColumnConfig', 'PostgresTimetzColumnConfig']
            : []),
        ...(receiptVersion >= 9 ? ['PostgresIntervalColumnConfig'] : []),
        ...(receiptVersion >= 10
            ? ['PostgresJsonColumnConfig', 'PostgresJsonbColumnConfig']
            : []),
        ...(receiptVersion >= 11 ? ['PostgresByteaColumnConfig'] : []),
    ];
    const declaration = aliases
        .map(
            (name) =>
                `export type Canonical${name} = ${name === 'PostgresValue' ? 'string | null' : 'unknown'};\n`
        )
        .join('');
    const runtimeSource =
        'export const portableDisplayFixture: string = "synthetic";\n';
    const runtimeOutput = compilePostgresRuntime(runtimeSource);
    const runtimeArtifact = {
        module: postgresAttachmentRuntimeModule,
        sourcePath: 'types/postgres/attachmentDisplay.ts',
        sourceSha256: hash('synthetic canonical display source'),
        emitterSha256: hash(await readFile(specifications[0].emitter)),
        ...postgresRuntimeOutputHashes(runtimeSource),
    };
    const postgres = {
        sourceRepository: 'synthetic/private-postgres-source',
        sourceRevision: 'c'.repeat(40),
        sources: [
            { path: 'synthetic/internal-postgres-types.ts' },
            {
                path: runtimeArtifact.sourcePath,
                sha256: runtimeArtifact.sourceSha256,
            },
        ],
        compilerVersion: '5.9.3',
        generatorSha256: hash('fixture-postgres-generator'),
        contractFamily: 'postgres',
        aliases,
        transport: 'plain JSON',
        declarationCount: aliases.length,
        generatedSha256: hash('fixture-postgres-generated-source'),
        dependencies: [],
        runtimeArtifacts: [runtimeArtifact],
        configurationValidation: {
            receiptVersion,
            aliases: aliases.filter((name) => name !== 'PostgresValue'),
        },
        runtimeRegistrySha256: postgresRuntimeRegistrySha256(),
    };
    const runtimeOutputs = [
        { module: postgresAttachmentRuntimeModule, output: runtimeOutput },
    ];
    if (presentation) {
        const source = await readFile(
            new URL(
                '../src/runtime/contracts/postgresTextPresentation.generated.ts',
                import.meta.url
            ),
            'utf8'
        );
        const artifact = {
            module: postgresPresentationRuntimeModule,
            sourcePath: 'types/generated/postgres/text-presentation.ts',
            sourceSha256: hash('synthetic canonical presentation'),
            emitterSha256: hash(await readFile(specifications[1].emitter)),
            ...postgresPresentationRuntimeOutputHashes(source),
        };
        postgres.runtimeArtifacts.push(artifact);
        postgres.sources.push({
            path: artifact.sourcePath,
            sha256: artifact.sourceSha256,
        });
        runtimeOutputs.push({
            module: artifact.module,
            output: compilePostgresPresentationRuntime(source),
        });
    }
    const provenance = {
        schemaVersion: 1,
        contractFamily: postgres.contractFamily,
        aliases: postgres.aliases,
        runtimeArtifacts: publicPostgresRuntimeArtifacts(
            postgres.runtimeArtifacts,
            postgres.configurationValidation
        ),
        compilerVersion: postgres.compilerVersion,
        generatorSha256: postgres.generatorSha256,
        transport: postgres.transport,
        declarationCount: postgres.declarationCount,
        generatedSha256: postgres.generatedSha256,
        contractDeclarationsSha256: hash(declaration),
        operations: [],
        dependencies: ['@trpc/server', 'airtable', 'zod', '@types/node'].map(
            (name) => ({ package: name, inputSha256: [] })
        ),
    };
    const paths = [...fixture.paths];
    for (const format of ['esm', 'cjs']) {
        const prefix = `dist/${format}/runtime/contracts/postgres.generated`;
        for (const [suffix, content] of [
            ['.d.ts', declaration],
            ['.provenance.json', JSON.stringify(provenance)],
            [
                '.js',
                await readFile(
                    join(
                        fixture.root,
                        `dist/${format}/runtime/contracts/generated.js`
                    )
                ),
            ],
        ]) {
            const path = prefix + suffix;
            await write(fixture.root, path, content);
            paths.push(path);
        }
        for (const { module, output } of runtimeOutputs)
            for (const [suffix, content] of [
                ['.js', output[format]],
                ['.d.ts', output.declaration],
            ]) {
                const path = `dist/${format}/runtime/contracts/${module}${suffix}`;
                await write(fixture.root, path, content);
                paths.push(path);
            }
    }
    return {
        ...fixture,
        postgres,
        nativeProvenance: provenance,
        paths,
        check: () =>
            assertPublicDistribution(
                fixture.root,
                paths,
                fixture.internal,
                postgres
            ),
    };
}

test('public distribution accepts separate PostgreSQL metadata provenance', async (t) => {
    const fixture = await postgresDistributionFixture(t);
    await fixture.check();
});

test('archive checks require the independent Form access proof for its new alias', async (t) => {
    const fixture = await postgresDistributionFixture(t);
    fixture.postgres.aliases.push('PostgresFormRecordAccess');
    await assert.rejects(
        fixture.check,
        /Invalid canonical PostgreSQL Form access receipt: validator-provenance/
    );
});

test('archive checks reject a Form access validator substitution before accepting declarations', async (t) => {
    const fixture = await postgresDistributionFixture(t);
    const canonical = JSON.parse(
        await readFile(
            new URL(
                '../src/runtime/contracts/postgres.generated.provenance.json',
                import.meta.url
            ),
            'utf8'
        )
    );
    fixture.postgres.aliases.push('PostgresFormRecordAccess');
    fixture.postgres.formAccessValidation = {
        ...canonical.formAccessValidation,
        validatorSha256: '0'.repeat(64),
    };
    await assert.rejects(
        fixture.check,
        /Invalid canonical PostgreSQL Form access receipt: validator-provenance/
    );
});

for (const receiptVersion of [4, 5, 6, 7, 8, 9, 10, 11])
    test(`v${receiptVersion} public distribution requires both fixed runtime artifacts`, async (t) => {
        const fixture = await postgresDistributionFixture(t, {
            presentation: true,
            receiptVersion,
        });
        await fixture.check();
        for (const [name, mutate, message] of [
            [
                'missing policy',
                (p) => p.runtimeArtifacts.pop(),
                /Missing PostgreSQL display runtime provenance/,
            ],
            [
                'duplicate parser',
                (p) =>
                    (p.runtimeArtifacts[1].module =
                        postgresAttachmentRuntimeModule),
                /Unexpected PostgreSQL runtime module/,
            ],
            [
                'unknown module',
                (p) => (p.runtimeArtifacts[1].module = 'private.generated'),
                /Unexpected PostgreSQL runtime module/,
            ],
            [
                'authored input substitution',
                (p) =>
                    (p.runtimeArtifacts[1].sourcePath =
                        'types/extensions/postgres/textColumnPresentation.ts'),
                /Unexpected PostgreSQL runtime source/,
            ],
            [
                'legacy receipt',
                (p) => (p.configurationValidation.receiptVersion = 3),
                /Unexpected packaged PostgreSQL contract file|declaration-inventory/,
            ],
        ])
            await t.test(name, async (t) => {
                const fixture = await postgresDistributionFixture(t, {
                    presentation: true,
                    receiptVersion,
                });
                mutate(fixture.postgres);
                await assert.rejects(fixture.check(), message);
            });
    });

test('archive guard refuses swapped per-module emitter metadata with unchanged runtime bytes', async (t) => {
    for (const index of [0, 1])
        await t.test(index === 0 ? 'parser' : 'presentation', async (t) => {
            const fixture = await postgresDistributionFixture(t, {
                presentation: true,
            });
            const wrong =
                fixture.postgres.runtimeArtifacts[1 - index].emitterSha256;
            assert.notEqual(
                wrong,
                fixture.postgres.runtimeArtifacts[index].emitterSha256
            );
            fixture.postgres.runtimeArtifacts[index].emitterSha256 = wrong;
            fixture.nativeProvenance.runtimeArtifacts[index].emitterSha256 =
                wrong;
            for (const format of ['esm', 'cjs'])
                await write(
                    fixture.root,
                    `dist/${format}/runtime/contracts/postgres.generated.provenance.json`,
                    JSON.stringify(fixture.nativeProvenance)
                );
            await assert.rejects(
                fixture.check(),
                /emitter provenance is stale/
            );
        });
});

for (const receiptVersion of [4, 5, 6, 7, 8, 9, 10, 11])
    test(`v${receiptVersion} runtime registry binds each module to its own emitter bytes`, () => {
        const proof = { receiptVersion };
        const specifications = postgresRuntimeArtifactSpecifications(proof);
        const artifacts = specifications.map((specification) => ({
            module: specification.module,
            sourcePath: specification.sourcePath,
            emitterSha256: createHash('sha256')
                .update(readFileSync(specification.emitter))
                .digest('hex'),
        }));
        assertPostgresRuntimeArtifactSet(artifacts, proof);
        for (const artifact of artifacts)
            assertPostgresRuntimeEmitter(artifact, proof);
        assert.throws(
            () =>
                assertPostgresRuntimeEmitter(
                    {
                        ...artifacts[1],
                        emitterSha256: artifacts[0].emitterSha256,
                    },
                    proof
                ),
            /emitter provenance is stale/
        );
        assert.throws(
            () =>
                assertPostgresRuntimeArtifactSet(artifacts, {
                    receiptVersion: 3,
                }),
            /Missing PostgreSQL display runtime provenance/
        );
        assert.throws(
            () => postgresRuntimeArtifactSpecifications(undefined),
            /Unknown PostgreSQL runtime receipt version/
        );
        assert.throws(
            () =>
                postgresRuntimeArtifactSpecifications({ receiptVersion: null }),
            /Unknown PostgreSQL runtime receipt version/
        );
    });

test('a legacy proof cannot leave an unrecorded policy in the actual package', async (t) => {
    const fixture = await postgresDistributionFixture(t, {
        presentation: true,
    });
    fixture.postgres.configurationValidation = { receiptVersion: 3 };
    fixture.postgres.runtimeArtifacts.pop();
    fixture.nativeProvenance.runtimeArtifacts = publicPostgresRuntimeArtifacts(
        fixture.postgres.runtimeArtifacts,
        fixture.postgres.configurationValidation
    );
    for (const format of ['esm', 'cjs'])
        await write(
            fixture.root,
            `dist/${format}/runtime/contracts/postgres.generated.provenance.json`,
            JSON.stringify(fixture.nativeProvenance)
        );
    await assert.rejects(
        fixture.check(),
        /Unexpected packaged PostgreSQL contract file/
    );
});

test('unknown unrecorded contract files cannot enter the actual archive inventory', async (t) => {
    const fixture = await postgresDistributionFixture(t, {
        presentation: true,
    });
    for (const suffix of ['.js', '.d.ts']) {
        const path = `dist/esm/runtime/contracts/postgresUntracked.generated${suffix}`;
        await write(fixture.root, path, 'export {};\n');
        fixture.paths.push(path);
    }
    await assert.rejects(
        fixture.check(),
        /Unexpected packaged PostgreSQL contract file/
    );
});

test('independent distribution validation requires explicit receipt version and current registry bytes', async (t) => {
    for (const [name, mutate, reason] of [
        [
            'missing version',
            (p) => delete p.configurationValidation,
            /declaration-inventory/,
        ],
        [
            'registry hash',
            (p) => (p.runtimeRegistrySha256 = '0'.repeat(64)),
            /registry provenance is stale/,
        ],
    ])
        await t.test(name, async (t) => {
            const fixture = await postgresDistributionFixture(t, {
                presentation: true,
            });
            mutate(fixture.postgres);
            await assert.rejects(fixture.check(), reason);
        });
});

test('policy bytes and declarations cannot drift from recorded outputs', async (t) => {
    for (const suffix of ['.js', '.d.ts'])
        await t.test(suffix, async (t) => {
            const fixture = await postgresDistributionFixture(t, {
                presentation: true,
            });
            const path = `dist/esm/runtime/contracts/${postgresPresentationRuntimeModule}${suffix}`;
            await write(
                fixture.root,
                path,
                (await readFile(join(fixture.root, path), 'utf8')) +
                    '\n// changed output\n'
            );
            await assert.rejects(
                fixture.check(),
                /runtime (bytes|declarations) differ/
            );
        });
});

test('policy declarations cannot import Zod even with rehashed output metadata', async (t) => {
    const fixture = await postgresDistributionFixture(t, {
        presentation: true,
    });
    const declaration =
        'import type { ZodType } from "zod";\nexport type Policy = ZodType;\n';
    fixture.postgres.runtimeArtifacts[1].declarationsSha256 = createHash(
        'sha256'
    )
        .update(declaration)
        .digest('hex');
    fixture.nativeProvenance.runtimeArtifacts = publicPostgresRuntimeArtifacts(
        fixture.postgres.runtimeArtifacts,
        fixture.postgres.configurationValidation
    );
    for (const format of ['esm', 'cjs']) {
        await write(
            fixture.root,
            `dist/${format}/runtime/contracts/${postgresPresentationRuntimeModule}.d.ts`,
            declaration
        );
        await write(
            fixture.root,
            `dist/${format}/runtime/contracts/postgres.generated.provenance.json`,
            JSON.stringify(fixture.nativeProvenance)
        );
    }
    await assert.rejects(
        fixture.check(),
        /presentation declarations must remain import-free/
    );
});

test('policy JavaScript stays import-free despite rehashed output metadata', async (t) => {
    for (const format of ['esm', 'cjs'])
        await t.test(format, async (t) => {
            const fixture = await postgresDistributionFixture(t, {
                presentation: true,
            });
            const path = `dist/${format}/runtime/contracts/${postgresPresentationRuntimeModule}.js`;
            const dependency =
                format === 'esm'
                    ? 'import { z } from "zod";\n'
                    : 'require("zod");\n';
            const runtime =
                dependency + (await readFile(join(fixture.root, path), 'utf8'));
            fixture.postgres.runtimeArtifacts[1].moduleSha256[format] =
                createHash('sha256').update(runtime).digest('hex');
            fixture.nativeProvenance.runtimeArtifacts =
                publicPostgresRuntimeArtifacts(
                    fixture.postgres.runtimeArtifacts,
                    fixture.postgres.configurationValidation
                );
            await write(fixture.root, path, runtime);
            for (const output of ['esm', 'cjs'])
                await write(
                    fixture.root,
                    `dist/${output}/runtime/contracts/postgres.generated.provenance.json`,
                    JSON.stringify(fixture.nativeProvenance)
                );
            await assert.rejects(
                fixture.check(),
                /presentation runtime must remain import-free/
            );
        });
});

test('private canonical policy generator banners are refused outside hashed runtime modules', async (t) => {
    const fixture = await postgresDistributionFixture(t, {
        presentation: true,
    });
    const path = 'docs/runtime.md';
    await write(
        fixture.root,
        path,
        (await readFile(join(fixture.root, path), 'utf8')) +
            '\n// Generated by types/scripts/postgres-configs/generate.ts\n'
    );
    await assert.rejects(fixture.check(), /Private source provenance shipped/);
});

test('public distribution rejects private PostgreSQL provenance in package files', async (t) => {
    for (const [path, leaked] of [
        ['dist/esm/runtime/contracts/postgres.generated.js', 'revision'],
        ['docs/runtime.md', 'source'],
    ]) {
        await t.test(path, async (t) => {
            const fixture = await postgresDistributionFixture(t);
            const original = await readFile(join(fixture.root, path), 'utf8');
            const value =
                leaked === 'revision'
                    ? fixture.postgres.sourceRevision
                    : fixture.postgres.sources[0].path;
            await write(fixture.root, path, original + '// ' + value + '\n');
            await assert.rejects(
                fixture.check(),
                /Private source provenance shipped/
            );
        });
    }
});

test('public distribution rejects changed PostgreSQL declaration bytes', async (t) => {
    const fixture = await postgresDistributionFixture(t);
    const changed = (
        await readFile(
            join(
                fixture.root,
                'dist/esm/runtime/contracts/postgres.generated.d.ts'
            ),
            'utf8'
        )
    ).replace(
        'CanonicalPostgresValue = string | null',
        'CanonicalPostgresValue = number'
    );
    for (const format of ['esm', 'cjs'])
        await write(
            fixture.root,
            `dist/${format}/runtime/contracts/postgres.generated.d.ts`,
            changed
        );
    await assert.rejects(
        fixture.check(),
        /PostgreSQL provenance does not identify/
    );
});

test('public archive rejects UUID declaration inventory tampering even with matching public hashes', async (t) => {
    for (const mode of [
        'paired-downgrade',
        'missing',
        'duplicate',
        'injected-into-v5',
    ])
        await t.test(mode, async (t) => {
            const fixture = await postgresDistributionFixture(t, {
                presentation: true,
                receiptVersion: mode === 'injected-into-v5' ? 5 : 6,
            });
            let declarations = await readFile(
                join(
                    fixture.root,
                    'dist/esm/runtime/contracts/postgres.generated.d.ts'
                ),
                'utf8'
            );
            if (mode === 'paired-downgrade') {
                fixture.postgres.configurationValidation.receiptVersion = 5;
                fixture.postgres.aliases = fixture.postgres.aliases.filter(
                    (name) => name !== 'PostgresUuidColumnConfig'
                );
                fixture.postgres.configurationValidation.aliases =
                    fixture.postgres.configurationValidation.aliases.filter(
                        (name) => name !== 'PostgresUuidColumnConfig'
                    );
                fixture.nativeProvenance.aliases = fixture.postgres.aliases;
            } else if (mode === 'missing')
                declarations = declarations.replace(
                    'export type CanonicalPostgresUuidColumnConfig = unknown;\n',
                    ''
                );
            else
                declarations +=
                    '\nexport type CanonicalPostgresUuidColumnConfig = unknown;\n';
            fixture.nativeProvenance.contractDeclarationsSha256 = createHash(
                'sha256'
            )
                .update(declarations)
                .digest('hex');
            for (const format of ['esm', 'cjs']) {
                const prefix = `dist/${format}/runtime/contracts/postgres.generated`;
                await write(fixture.root, prefix + '.d.ts', declarations);
                await write(
                    fixture.root,
                    prefix + '.provenance.json',
                    JSON.stringify(fixture.nativeProvenance)
                );
            }
            await assert.rejects(fixture.check(), /declaration-inventory/);
        });
});

test('public archive rejects paired temporal alias removal and a v6 downgrade', async (t) => {
    const fixture = await postgresDistributionFixture(t, {
        presentation: true,
        receiptVersion: 7,
    });
    await fixture.check();
    const temporal = new Set([
        'PostgresTimestampColumnConfig',
        'PostgresTimestamptzColumnConfig',
    ]);
    fixture.postgres.configurationValidation.receiptVersion = 6;
    fixture.postgres.configurationValidation.aliases =
        fixture.postgres.configurationValidation.aliases.filter(
            (name) => !temporal.has(name)
        );
    fixture.postgres.aliases = fixture.postgres.aliases.filter(
        (name) => !temporal.has(name)
    );
    fixture.nativeProvenance.aliases = fixture.postgres.aliases;
    for (const format of ['esm', 'cjs'])
        await write(
            fixture.root,
            `dist/${format}/runtime/contracts/postgres.generated.provenance.json`,
            JSON.stringify(fixture.nativeProvenance)
        );
    await assert.rejects(fixture.check(), /declaration-inventory/);
});

test('public archive rejects paired time alias removal and a v7 downgrade', async (t) => {
    const fixture = await postgresDistributionFixture(t, {
        presentation: true,
        receiptVersion: 8,
    });
    await fixture.check();
    const temporal = new Set([
        'PostgresTimeColumnConfig',
        'PostgresTimetzColumnConfig',
    ]);
    fixture.postgres.configurationValidation.receiptVersion = 7;
    fixture.postgres.configurationValidation.aliases =
        fixture.postgres.configurationValidation.aliases.filter(
            (name) => !temporal.has(name)
        );
    fixture.postgres.aliases = fixture.postgres.aliases.filter(
        (name) => !temporal.has(name)
    );
    fixture.nativeProvenance.aliases = fixture.postgres.aliases;
    for (const format of ['esm', 'cjs'])
        await write(
            fixture.root,
            `dist/${format}/runtime/contracts/postgres.generated.provenance.json`,
            JSON.stringify(fixture.nativeProvenance)
        );
    await assert.rejects(fixture.check(), /declaration-inventory/);
});

test('public archive rejects interval alias removal and a v8 downgrade', async (t) => {
    const fixture = await postgresDistributionFixture(t, {
        presentation: true,
        receiptVersion: 9,
    });
    await fixture.check();
    const temporal = new Set(['PostgresIntervalColumnConfig']);
    fixture.postgres.configurationValidation.receiptVersion = 8;
    fixture.postgres.configurationValidation.aliases =
        fixture.postgres.configurationValidation.aliases.filter(
            (name) => !temporal.has(name)
        );
    fixture.postgres.aliases = fixture.postgres.aliases.filter(
        (name) => !temporal.has(name)
    );
    fixture.nativeProvenance.aliases = fixture.postgres.aliases;
    for (const format of ['esm', 'cjs'])
        await write(
            fixture.root,
            `dist/${format}/runtime/contracts/postgres.generated.provenance.json`,
            JSON.stringify(fixture.nativeProvenance)
        );
    await assert.rejects(fixture.check(), /declaration-inventory/);
});

test('public archive rejects paired JSON alias removal and a v9 downgrade', async (t) => {
    const fixture = await postgresDistributionFixture(t, {
        presentation: true,
        receiptVersion: 10,
    });
    await fixture.check();
    const temporal = new Set([
        'PostgresJsonColumnConfig',
        'PostgresJsonbColumnConfig',
    ]);
    fixture.postgres.configurationValidation.receiptVersion = 9;
    fixture.postgres.configurationValidation.aliases =
        fixture.postgres.configurationValidation.aliases.filter(
            (name) => !temporal.has(name)
        );
    fixture.postgres.aliases = fixture.postgres.aliases.filter(
        (name) => !temporal.has(name)
    );
    fixture.nativeProvenance.aliases = fixture.postgres.aliases;
    for (const format of ['esm', 'cjs'])
        await write(
            fixture.root,
            `dist/${format}/runtime/contracts/postgres.generated.provenance.json`,
            JSON.stringify(fixture.nativeProvenance)
        );
    await assert.rejects(fixture.check(), /declaration-inventory/);
});

test('public archive rejects paired BYTEA alias removal and a v10 downgrade', async (t) => {
    const fixture = await postgresDistributionFixture(t, {
        presentation: true,
        receiptVersion: 11,
    });
    await fixture.check();
    const temporal = new Set(['PostgresByteaColumnConfig']);
    fixture.postgres.configurationValidation.receiptVersion = 10;
    fixture.postgres.configurationValidation.aliases =
        fixture.postgres.configurationValidation.aliases.filter(
            (name) => !temporal.has(name)
        );
    fixture.postgres.aliases = fixture.postgres.aliases.filter(
        (name) => !temporal.has(name)
    );
    fixture.nativeProvenance.aliases = fixture.postgres.aliases;
    for (const format of ['esm', 'cjs'])
        await write(
            fixture.root,
            `dist/${format}/runtime/contracts/postgres.generated.provenance.json`,
            JSON.stringify(fixture.nativeProvenance)
        );
    await assert.rejects(fixture.check(), /declaration-inventory/);
});

test('public archive rejects paired omission of composed authoring aliases', async (t) => {
    const fixture = await postgresDistributionFixture(t);
    const authoring = [
        'PostgresConfiguredColumn',
        'PostgresReadableRelationConfiguration',
        'PostgresFormDraftState',
        'PostgresFormDraft',
        'PostgresPortalTab',
        'PostgresPortalDraftState',
        'PostgresPortalDraft',
        'PostgresNativeDraft',
        'PostgresRelationshipOperator',
        'PostgresRelationshipCollation',
        'PostgresRelationshipConfig',
        'PostgresRelationshipColumn',
        'PostgresRelationshipBinding',
        'PostgresRelationshipSelection',
        'PostgresRelationshipChange',
        'PostgresRelationshipClear',
        'PostgresRelationshipCandidate',
        'PostgresRelationshipCandidatePage',
        'PostgresRelationshipPresentation',
    ];
    const original = await readFile(
        join(
            fixture.root,
            'dist/esm/runtime/contracts/postgres.generated.d.ts'
        ),
        'utf8'
    );
    const declarations =
        original +
        authoring
            .map((name) => `export type Canonical${name} = unknown;\n`)
            .join('');
    fixture.postgres.aliases = [...fixture.postgres.aliases, ...authoring];
    fixture.postgres.declarationCount += authoring.length;
    fixture.nativeProvenance.aliases = fixture.postgres.aliases;
    fixture.nativeProvenance.declarationCount =
        fixture.postgres.declarationCount;
    fixture.nativeProvenance.contractDeclarationsSha256 = createHash('sha256')
        .update(declarations)
        .digest('hex');
    const persist = async () => {
        for (const format of ['esm', 'cjs']) {
            const prefix = `dist/${format}/runtime/contracts/postgres.generated`;
            await write(fixture.root, prefix + '.d.ts', declarations);
            await write(
                fixture.root,
                prefix + '.provenance.json',
                JSON.stringify(fixture.nativeProvenance)
            );
        }
    };
    await persist();
    await fixture.check();
    fixture.postgres.aliases = fixture.postgres.aliases.filter(
        (name) => !authoring.includes(name)
    );
    fixture.nativeProvenance.aliases = fixture.postgres.aliases;
    await persist();
    await assert.rejects(fixture.check(), /contract declaration inventory/);
});

test('public PostgreSQL declarations reject schema dependencies even with matching public hashes', async (t) => {
    for (const dependency of [
        'import type { ZodTypeAny } from "zod";\n',
        'type Schema = import("zod").ZodTypeAny;\n',
        'export type { ZodTypeAny } from "zod";\n',
        '/// <reference types="zod" />\n',
    ]) {
        await t.test(dependency.trim(), async (t) => {
            const fixture = await postgresDistributionFixture(t);
            const declaration =
                dependency +
                (await readFile(
                    join(
                        fixture.root,
                        'dist/esm/runtime/contracts/postgres.generated.d.ts'
                    ),
                    'utf8'
                ));
            const provenance = {
                ...fixture.nativeProvenance,
                contractDeclarationsSha256: createHash('sha256')
                    .update(declaration)
                    .digest('hex'),
            };
            for (const format of ['esm', 'cjs']) {
                const prefix = `dist/${format}/runtime/contracts/postgres.generated`;
                await write(fixture.root, prefix + '.d.ts', declaration);
                await write(
                    fixture.root,
                    prefix + '.provenance.json',
                    JSON.stringify(provenance)
                );
            }
            await assert.rejects(
                fixture.check(),
                /PostgreSQL declarations cannot import schemas or external modules/
            );
        });
    }
});

test('public distribution rejects PostgreSQL runtime code beyond type declarations', async (t) => {
    const fixture = await postgresDistributionFixture(t);
    await write(
        fixture.root,
        'dist/esm/runtime/contracts/postgres.generated.js',
        'export function unexpectedOperation() {}\n'
    );
    await assert.rejects(fixture.check(), /PostgreSQL runtime bytes changed/);
});

test('public distribution rejects missing or modified generated PostgreSQL display runtime', async (t) => {
    for (const format of ['esm', 'cjs']) {
        for (const suffix of ['.js', '.d.ts']) {
            await t.test(`${format}${suffix}`, async (t) => {
                const fixture = await postgresDistributionFixture(t);
                const path = `dist/${format}/runtime/contracts/${postgresAttachmentRuntimeModule}${suffix}`;
                await write(
                    fixture.root,
                    path,
                    'export const tampered = true;\n'
                );
                await assert.rejects(
                    fixture.check(),
                    /PostgreSQL display runtime (?:bytes|declarations) differ/
                );
            });
        }
        await t.test(`${format} missing`, async (t) => {
            const fixture = await postgresDistributionFixture(t);
            const path = `dist/${format}/runtime/contracts/${postgresAttachmentRuntimeModule}.js`;
            fixture.paths.splice(fixture.paths.indexOf(path), 1);
            await assert.rejects(
                fixture.check(),
                /Missing packaged PostgreSQL contract file/
            );
        });
    }
});

test('public runtime hashes cannot bless altered PostgreSQL implementation bytes', async (t) => {
    const fixture = await postgresDistributionFixture(t);
    const altered = 'export const replacedImplementation = true;\n';
    await write(
        fixture.root,
        `dist/esm/runtime/contracts/${postgresAttachmentRuntimeModule}.js`,
        altered
    );
    const receipt = structuredClone(fixture.nativeProvenance);
    receipt.runtimeArtifacts[0].moduleSha256.esm = createHash('sha256')
        .update(altered)
        .digest('hex');
    await write(
        fixture.root,
        'dist/esm/runtime/contracts/postgres.generated.provenance.json',
        JSON.stringify(receipt)
    );
    await assert.rejects(
        fixture.check(),
        /public runtime provenance differs from recorded outputs/
    );
});

test('public distribution rejects canonical display source or revision in runtime declarations', async (t) => {
    for (const leaked of ['source', 'revision']) {
        await t.test(leaked, async (t) => {
            const fixture = await postgresDistributionFixture(t);
            const value =
                leaked === 'source'
                    ? fixture.postgres.runtimeArtifacts[0].sourcePath
                    : fixture.postgres.sourceRevision;
            const path = `dist/esm/runtime/contracts/${postgresAttachmentRuntimeModule}.d.ts`;
            await write(
                fixture.root,
                path,
                (await readFile(join(fixture.root, path), 'utf8')) +
                    '// ' +
                    value +
                    '\n'
            );
            await assert.rejects(
                fixture.check(),
                /Private source provenance shipped/
            );
        });
    }
});

test('public distribution rejects private or expanded PostgreSQL metadata receipts', async (t) => {
    for (const [field, value, message] of [
        [
            'sourceRevision',
            'b'.repeat(40),
            /Unexpected PostgreSQL public provenance fields/,
        ],
        ['aliases', [], /lost native aliases/],
        [
            'configurationValidation',
            { validatorSha256: 'synthetic private validator' },
            /Unexpected PostgreSQL public provenance fields/,
        ],
        [
            'runtimeRegistrySha256',
            '0'.repeat(64),
            /Unexpected PostgreSQL public provenance fields/,
        ],
        [
            'operations',
            [{ operation: 'forms.save' }],
            /cannot claim runtime operations/,
        ],
    ]) {
        await t.test(field, async (t) => {
            const fixture = await postgresDistributionFixture(t);
            await write(
                fixture.root,
                'dist/esm/runtime/contracts/postgres.generated.provenance.json',
                JSON.stringify({ ...fixture.nativeProvenance, [field]: value })
            );
            await assert.rejects(fixture.check(), message);
        });
    }
});

async function capturedSdkDependencyFixture(t) {
    const fixture = await distributionFixture(t);
    const digest = createHash('sha256')
        .update('captured SDK field-kind declaration')
        .digest('hex');
    fixture.internal.dependencies.push({
        path: '@miniextensions/sdk/dist/esm/formulas/types.d.ts',
        sha256: digest,
    });
    fixture.provenance.dependencies.push({
        package: '@miniextensions/sdk',
        inputSha256: [digest],
    });
    for (const format of ['esm', 'cjs']) {
        await write(
            fixture.root,
            `dist/${format}/runtime/contracts/generated.provenance.json`,
            JSON.stringify(fixture.provenance)
        );
    }
    return fixture;
}

test('public distribution accepts captured SDK field-kind provenance', async (t) => {
    const fixture = await capturedSdkDependencyFixture(t);
    await fixture.check();
});

test('public distribution rejects other SDK declaration paths', async (t) => {
    for (const path of [
        '@miniextensions/sdk/dist/cjs/formulas/types.d.ts',
        '@miniextensions/sdk/dist/esm/runtime/index.d.ts',
        '@miniextensions/sdk/dist/esm/formulas/../runtime/types.d.ts',
        '@miniextensions/sdk-extra/dist/esm/formulas/types.d.ts',
    ]) {
        await t.test(path, async (t) => {
            const fixture = await capturedSdkDependencyFixture(t);
            fixture.internal.dependencies.at(-1).path = path;
            await assert.rejects(
                fixture.check(),
                /Unrecognized recorded contract dependency/
            );
        });
    }
});

test('public distribution rejects a changed captured SDK declaration hash', async (t) => {
    const fixture = await capturedSdkDependencyFixture(t);
    fixture.provenance.dependencies.at(-1).inputSha256 = ['0'.repeat(64)];
    await write(
        fixture.root,
        'dist/esm/runtime/contracts/generated.provenance.json',
        JSON.stringify(fixture.provenance)
    );
    await assert.rejects(fixture.check(), /differs from captured inputs/);
});

test('public distribution rejects omitted SDK declaration provenance', async (t) => {
    const fixture = await capturedSdkDependencyFixture(t);
    fixture.provenance.dependencies.pop();
    await write(
        fixture.root,
        'dist/esm/runtime/contracts/generated.provenance.json',
        JSON.stringify(fixture.provenance)
    );
    await assert.rejects(fixture.check(), /differs from captured inputs/);
});

test('public distribution rejects unrecorded backend paths and accepts public helper descriptions', async (t) => {
    const fixture = await distributionFixture(t);
    const original = await readFile(
        join(fixture.root, 'docs/runtime.md'),
        'utf8'
    );
    await write(
        fixture.root,
        'docs/runtime.md',
        original + 'Canonical `backend-src/trpc/publicRuntimeCors.ts` helper.\n'
    );
    await assert.rejects(
        fixture.check,
        /Private source provenance shipped in docs\/runtime.md/
    );
    await write(
        fixture.root,
        'docs/runtime.md',
        original + 'Canonical public-runtime CORS transport helper.\n'
    );
    await fixture.check();
});

test('public distribution rejects private paths in an otherwise unrelated guide', async (t) => {
    const fixture = await distributionFixture(t);
    await write(
        fixture.root,
        'docs/runtime.md',
        'Copied internal path: ' + fixture.internal.sources[0].path
    );
    await assert.rejects(fixture.check(), /Private source provenance shipped/);
});

test('public distribution rejects extra internal metadata even without a known private value', async (t) => {
    const fixture = await distributionFixture(t);
    await write(
        fixture.root,
        'dist/esm/runtime/contracts/generated.provenance.json',
        JSON.stringify({
            ...fixture.provenance,
            sourceRevision: 'b'.repeat(40),
        })
    );
    await assert.rejects(
        fixture.check(),
        /Unexpected public provenance fields/
    );
});

test('public distribution rejects declaration bytes that differ from the receipt', async (t) => {
    const fixture = await distributionFixture(t);
    for (const format of ['esm', 'cjs']) {
        await write(
            fixture.root,
            `dist/${format}/runtime/contracts/generated.d.ts`,
            'export type ChangedFixture = number;\n'
        );
    }
    await assert.rejects(
        fixture.check(),
        /does not identify packaged declarations/
    );
});

test('public distribution rejects a different captured dependency hash', async (t) => {
    const fixture = await distributionFixture(t);
    const changed = structuredClone(fixture.provenance);
    changed.dependencies[0].inputSha256 = ['0'.repeat(64)];
    await write(
        fixture.root,
        'dist/esm/runtime/contracts/generated.provenance.json',
        JSON.stringify(changed)
    );
    await assert.rejects(fixture.check(), /differs from captured inputs/);
});

test('public distribution rejects an abbreviated dependency permission notice', async (t) => {
    const fixture = await distributionFixture(t);
    const notices = await readFile(
        join(fixture.root, 'THIRD_PARTY_NOTICES.md'),
        'utf8'
    );
    await write(
        fixture.root,
        'THIRD_PARTY_NOTICES.md',
        notices.replace(
            /```text\n[\s\S]*?\n```/,
            '```text\nMIT summary only\n```'
        )
    );
    await assert.rejects(
        fixture.check(),
        /Missing or modified full dependency license/
    );
});

async function deliveryFixture(t) {
    const root = await temporaryRoot(t);
    const outputParent = await temporaryRoot(t);
    const installedPackage = join(root, 'node_modules/@miniextensions/sdk');
    const filename = 'miniextensions-sdk-0.1.0-alpha.0.tgz';
    const archivePath = join(root, filename);
    const guide = '# Browser starter\nUse the supplied archive.\n';
    await write(installedPackage, 'docs/browser-lifecycle.md', guide);
    await write(root, 'package/docs/browser-lifecycle.md', guide);
    execFileSync('tar', ['-czf', archivePath, '-C', root, 'package']);
    const archive = await readFile(archivePath);
    await write(installedPackage, '.private-fixture', 'must not be retained');
    return {
        archivePath,
        installedPackage,
        outputDirectory: join(outputParent, 'delivery'),
        packed: {
            name: '@miniextensions/sdk',
            version: '0.1.0-alpha.0',
            filename,
            integrity: `sha512-${createHash('sha512').update(archive).digest('base64')}`,
            files: [
                {
                    path: 'docs/browser-lifecycle.md',
                    size: Buffer.byteLength(guide),
                },
            ],
        },
        source: { commit: 'a'.repeat(40), tree: 'b'.repeat(40) },
        ci: {
            repository: 'miniExtensions/sdk',
            event: 'pull_request',
            runId: '123',
            runAttempt: '2',
            workflowSha: 'a'.repeat(40),
            pullRequestHeadSha: 'c'.repeat(40),
            token: 'never-upload-this-secret',
        },
        browserPortalChecks: 21,
    };
}

test('delivery preserves tested archive bytes and limits retained files and provenance', async (t) => {
    const fixture = await deliveryFixture(t);
    retainCheckedPackage(fixture);
    assert.deepEqual(
        (await readdir(fixture.outputDirectory)).sort(),
        [
            'SHA256SUMS',
            'artifact-receipt.json',
            fixture.packed.filename,
            'miniExtensions-SDK-INSTALL.md',
        ].sort()
    );
    const archive = await readFile(fixture.archivePath);
    assert.deepEqual(
        await readFile(join(fixture.outputDirectory, fixture.packed.filename)),
        archive
    );
    assert.deepEqual(
        await readFile(
            join(fixture.outputDirectory, 'miniExtensions-SDK-INSTALL.md')
        ),
        await readFile(
            join(fixture.installedPackage, 'docs/browser-lifecycle.md')
        )
    );
    const text = await readFile(
        join(fixture.outputDirectory, 'artifact-receipt.json'),
        'utf8'
    );
    const receipt = JSON.parse(text);
    assert.equal(
        receipt.package.sha256,
        createHash('sha256').update(archive).digest('hex')
    );
    assert.equal(receipt.package.integrity, fixture.packed.integrity);
    assert.equal(receipt.source.commit, fixture.source.commit);
    assert.equal(receipt.ci.pullRequestHeadSha, fixture.ci.pullRequestHeadSha);
    assert.notEqual(receipt.source.commit, receipt.ci.pullRequestHeadSha);
    assert.doesNotMatch(text, /never-upload-this-secret|private-fixture/);
    const sums = await readFile(
        join(fixture.outputDirectory, 'SHA256SUMS'),
        'utf8'
    );
    assert.equal(
        sums,
        `${receipt.package.sha256}  ${fixture.packed.filename}\n${receipt.guide.sha256}  miniExtensions-SDK-INSTALL.md\n`
    );
});

test('delivery rejects changed archive bytes before creating output', async (t) => {
    const fixture = await deliveryFixture(t);
    await writeFile(fixture.archivePath, 'a different archive');
    assert.throws(
        () => retainCheckedPackage(fixture),
        /Tested archive bytes changed/
    );
    await assert.rejects(readdir(fixture.outputDirectory), { code: 'ENOENT' });
});

test('delivery rejects same-length installed guide drift', async (t) => {
    const fixture = await deliveryFixture(t);
    const guidePath = join(
        fixture.installedPackage,
        'docs/browser-lifecycle.md'
    );
    const guide = await readFile(guidePath, 'utf8');
    await writeFile(guidePath, guide.replace('supplied', 'modified'));
    assert.throws(
        () => retainCheckedPackage(fixture),
        /Installed guide bytes differ from the tested archive/
    );
    await assert.rejects(readdir(fixture.outputDirectory), { code: 'ENOENT' });
});

test('delivery rejects symlinked input and output lost during consumer cleanup', async (t) => {
    const fixture = await deliveryFixture(t);
    const alias = join(await temporaryRoot(t), fixture.packed.filename);
    await symlink(fixture.archivePath, alias);
    assert.throws(
        () => retainCheckedPackage({ ...fixture, archivePath: alias }),
        /Archive must be a regular file/
    );
    assert.throws(
        () =>
            retainCheckedPackage({
                ...fixture,
                outputDirectory: join(fixture.archivePath, '..', 'delivery'),
            }),
        /survive consumer cleanup/
    );
    const guide = join(fixture.installedPackage, 'docs/browser-lifecycle.md');
    const original = join(fixture.installedPackage, 'guide.md');
    await writeFile(original, await readFile(guide));
    await rm(guide);
    await symlink(original, guide);
    assert.throws(
        () => retainCheckedPackage(fixture),
        /Guide must be a regular file/
    );
});

test('delivery refuses existing outputs and a mislabeled checkout commit', async (t) => {
    const fixture = await deliveryFixture(t);
    assert.throws(
        () =>
            retainCheckedPackage({
                ...fixture,
                ci: {
                    ...fixture.ci,
                    workflowSha: fixture.ci.pullRequestHeadSha,
                },
            }),
        /strictly equal/
    );
    await mkdir(fixture.outputDirectory);
    await writeFile(
        join(fixture.outputDirectory, 'keep.txt'),
        'existing output'
    );
    assert.throws(() => retainCheckedPackage(fixture), { code: 'EEXIST' });
    assert.equal(
        await readFile(join(fixture.outputDirectory, 'keep.txt'), 'utf8'),
        'existing output'
    );
    assert.deepEqual(await readdir(fixture.outputDirectory), ['keep.txt']);
});

test('shipped docs support local paths, heading anchors, and references', async (t) => {
    const root = await temporaryRoot(t);
    await write(
        root,
        'README.md',
        '# SDK\n[Guide](docs/runtime.md#save-a-form)\n[License][license]\n' +
            '[Runtime][]\n[Runtime]\n[license]: LICENSE\n' +
            '[Runtime]: docs/runtime.md#save-a-form-1\n' +
            '[Website](https://example.test/docs#unavailable)\n' +
            '`[inline code](missing.md)`\n```ts\n[code](missing.md)\n```\n'
    );
    await write(
        root,
        'docs/runtime.md',
        '# Runtime\n## Save a Form\n## Save a Form\n' +
            '[Readme](../README.md#sdk)\n[Here](#save-a-form)\n'
    );
    await write(root, 'LICENSE', 'MIT');
    await assertPackedDocLinks(root, [
        'README.md',
        'docs/runtime.md',
        'LICENSE',
    ]);
});

test('docs reject an existing checkout-only example outside the archive allowlist', async (t) => {
    const root = await temporaryRoot(t);
    await write(root, 'README.md', '[Example](examples/browser/README.md)');
    await write(root, 'examples/browser/README.md', '# Example');
    await assert.rejects(
        assertPackedDocLinks(root, ['README.md']),
        /Unshipped doc link/
    );
});

test('copied starter and sibling docs resolve without a source checkout', async (t) => {
    const root = await temporaryRoot(t);
    await write(
        root,
        'examples/browser/README.md',
        '# Starter\n[Lifecycle](../../docs/browser-lifecycle.md#copy-and-run)\n'
    );
    await write(
        root,
        'docs/browser-lifecycle.md',
        '# Lifecycle\n## Copy and run\n[Starter](../examples/browser/README.md)\n' +
            '[Recovery](../examples/browser/src/recovery.ts)\n'
    );
    await write(root, 'examples/browser/src/recovery.ts', 'export {};\n');
    await assertPackedDocLinks(root, [
        'examples/browser/README.md',
        'examples/browser/src/recovery.ts',
        'docs/browser-lifecycle.md',
    ]);
});

test('copied starter rejects omitted sibling documentation', async (t) => {
    const root = await temporaryRoot(t);
    await write(
        root,
        'examples/browser/README.md',
        '# Starter\n[Lifecycle](../../docs/browser-lifecycle.md)\n'
    );
    await write(root, 'docs/browser-lifecycle.md', '# Lifecycle\n');
    await assert.rejects(
        assertPackedDocLinks(root, ['examples/browser/README.md']),
        /Unshipped doc link/
    );
});

test('docs reject missing anchors and undefined references', async (t) => {
    const root = await temporaryRoot(t);
    await write(root, 'README.md', '# SDK\n[Guide](#wrong-heading)');
    await assert.rejects(
        assertPackedDocLinks(root, ['README.md']),
        /Missing doc anchor/
    );
    await write(root, 'README.md', '[Guide][missing-reference]');
    await assert.rejects(
        assertPackedDocLinks(root, ['README.md']),
        /Undefined Markdown reference/
    );
});

test('docs reject absolute paths, package traversal, and escaping symlinks', async (t) => {
    const root = await temporaryRoot(t);
    for (const target of [
        '/README.md',
        'C:\\README.md',
        '../README.md',
        '%2e%2e/README.md',
    ]) {
        await write(root, 'README.md', `[Escape](${target})`);
        await assert.rejects(
            assertPackedDocLinks(root, ['README.md']),
            /Absolute doc link|Unshipped doc link/
        );
    }
    const outside = await temporaryRoot(t);
    await write(outside, 'other.md', '# Other');
    await symlink(join(outside, 'other.md'), join(root, 'other.md'));
    await write(root, 'README.md', '[Escape](other.md)');
    await assert.rejects(
        assertPackedDocLinks(root, ['README.md', 'other.md']),
        /escapes package/
    );
});

async function installedFixture(t) {
    const root = await temporaryRoot(t);
    const archive = join(root, 'sdk.tgz');
    const consumer = join(root, 'consumer');
    const sdk = 'node_modules/@miniextensions/sdk';
    const packageJson = JSON.stringify({
        name: '@miniextensions/sdk',
        version: '0.1.0-alpha.0',
    });
    const archiveBytes = 'fresh packed bytes';
    const integrity = `sha512-${createHash('sha512')
        .update(archiveBytes)
        .digest('base64')}`;
    await writeFile(archive, archiveBytes);
    await write(consumer, `${sdk}/package.json`, packageJson);
    await write(consumer, `${sdk}/dist/esm/runtime/index.js`, 'export {};\n');
    const locked = { resolved: `file:${archive}`, integrity };
    const lock = { lockfileVersion: 3, packages: { [sdk]: locked } };
    const saveLock = () =>
        write(consumer, 'package-lock.json', JSON.stringify(lock));
    await saveLock();
    const packed = {
        name: '@miniextensions/sdk',
        version: '0.1.0-alpha.0',
        integrity,
        files: [
            { path: 'package.json', size: Buffer.byteLength(packageJson) },
            { path: 'dist/esm/runtime/index.js', size: 11 },
        ],
    };
    return { root, consumer, archive, packed, locked, saveLock, sdk };
}

test('archive provenance accepts the exact installed archive and pack file list', async (t) => {
    const { consumer, archive, packed, locked, saveLock } =
        await installedFixture(t);
    await assertInstalledArchive(consumer, archive, packed);
    locked.resolved = 'file:../sdk.tgz';
    await saveLock();
    await assertInstalledArchive(consumer, archive, packed);
});

test('archive provenance rejects a reused archive path even with identical bytes', async (t) => {
    const fixture = await installedFixture(t);
    const oldArchive = join(fixture.root, 'old-sdk.tgz');
    await writeFile(oldArchive, 'fresh packed bytes');
    fixture.locked.resolved = `file:${oldArchive}`;
    await fixture.saveLock();
    await assert.rejects(
        assertInstalledArchive(
            fixture.consumer,
            fixture.archive,
            fixture.packed
        ),
        /different SDK archive/
    );
});

test('archive provenance rejects stale lock integrity or modified archive bytes', async (t) => {
    const fixture = await installedFixture(t);
    fixture.locked.integrity = 'sha512-stale';
    await fixture.saveLock();
    await assert.rejects(
        assertInstalledArchive(
            fixture.consumer,
            fixture.archive,
            fixture.packed
        ),
        /Lockfile SDK integrity changed/
    );
    await writeFile(fixture.archive, 'replacement archive');
    await assert.rejects(
        assertInstalledArchive(
            fixture.consumer,
            fixture.archive,
            fixture.packed
        ),
        /Packed archive changed/
    );
});

test('archive provenance rejects a source checkout symlink', async (t) => {
    const fixture = await installedFixture(t);
    const installed = join(fixture.consumer, fixture.sdk);
    const outside = join(fixture.root, 'checkout');
    await mkdir(outside);
    await rm(installed, { recursive: true });
    await symlink(outside, installed);
    await assert.rejects(
        assertInstalledArchive(
            fixture.consumer,
            fixture.archive,
            fixture.packed
        ),
        /without symlinks/
    );
});

test('archive provenance rejects extra or changed installed files', async (t) => {
    const fixture = await installedFixture(t);
    const installed = join(fixture.consumer, fixture.sdk);
    await write(installed, 'extra.js', 'source import');
    await assert.rejects(
        assertInstalledArchive(
            fixture.consumer,
            fixture.archive,
            fixture.packed
        ),
        /file list differs/
    );
    await rm(join(installed, 'extra.js'));
    await write(installed, 'dist/esm/runtime/index.js', 'changed');
    await assert.rejects(
        assertInstalledArchive(
            fixture.consumer,
            fixture.archive,
            fixture.packed
        ),
        /file size differs/
    );
});

test('browser build requires bundled SDK dist inside the clean consumer', async (t) => {
    const fixture = await installedFixture(t);
    await write(
        fixture.consumer,
        'src/main.ts',
        'import "@miniextensions/sdk";'
    );
    await assertBrowserInputs(
        {
            inputs: {
                'src/main.ts': {},
                [`${fixture.sdk}/dist/esm/runtime/index.js`]: {},
            },
        },
        fixture.consumer
    );
    await assert.rejects(
        assertBrowserInputs(
            { inputs: { 'src/main.ts': {} } },
            fixture.consumer
        ),
        /did not bundle the installed SDK dist/
    );
});

test('browser build separates hoisted nested dependencies from SDK source', async (t) => {
    const fixture = await installedFixture(t);
    const dependency = `${fixture.sdk}/node_modules/entities`;
    await write(
        fixture.consumer,
        `${dependency}/package.json`,
        JSON.stringify({ name: 'entities', version: '2.1.0' })
    );
    const entityMap = `${dependency}/lib/maps/entities.json`;
    await write(fixture.consumer, entityMap, '{}');
    const dist = `${fixture.sdk}/dist/esm/runtime/index.js`;
    await assertBrowserInputs(
        { inputs: { [dist]: {}, [entityMap]: {} } },
        fixture.consumer
    );
    await assert.rejects(
        assertBrowserInputs({ inputs: { [entityMap]: {} } }, fixture.consumer),
        /did not bundle the installed SDK dist/
    );
});

test('browser build rejects unowned files and SDK copies in nested modules', async (t) => {
    const fixture = await installedFixture(t);
    const modules = `${fixture.sdk}/node_modules`;
    const sdkManifest = JSON.stringify({
        name: '@miniextensions/sdk',
        version: '0.1.0',
    });
    const loose = `${modules}/loose.js`;
    await write(fixture.consumer, loose, 'export {};');
    const inputs = [loose];
    for (const name of ['sdk', 'sdk-copy']) {
        const copy = `${modules}/@miniextensions/${name}`;
        const source = `${copy}/src/runtime/index.ts`;
        await write(fixture.consumer, `${copy}/package.json`, sdkManifest);
        await write(fixture.consumer, source, 'export {};');
        inputs.push(source);
    }
    for (const input of inputs) {
        await assert.rejects(
            assertBrowserInputs({ inputs: { [input]: {} } }, fixture.consumer),
            /Invalid nested browser dependency/
        );
    }
});

test('browser build rejects source imports and paths escaping the consumer', async (t) => {
    const fixture = await installedFixture(t);
    const source = `${fixture.sdk}/src/runtime/index.ts`;
    await write(fixture.consumer, source, 'export {};');
    await assert.rejects(
        assertBrowserInputs({ inputs: { [source]: {} } }, fixture.consumer),
        /SDK source outside dist/
    );
    await write(fixture.root, 'repo/src/runtime/index.ts', 'export {};');
    await assert.rejects(
        assertBrowserInputs(
            { inputs: { '../repo/src/runtime/index.ts': {} } },
            fixture.consumer
        ),
        /escapes the clean consumer/
    );
});

test('browser input containment checks real paths rather than symlink names', async (t) => {
    const fixture = await installedFixture(t);
    await write(fixture.root, 'checkout/index.js', 'export {};');
    const installed = join(fixture.consumer, fixture.sdk);
    await rm(installed, { recursive: true });
    await symlink(join(fixture.root, 'checkout'), installed);
    await assert.rejects(
        assertBrowserInputs(
            { inputs: { [`${fixture.sdk}/index.js`]: {} } },
            fixture.consumer
        ),
        /escapes the clean consumer/
    );
});

async function starterConfirmationInputFixture(t) {
    const vendor = 'vendor/phone-number-input';
    const headless = `${vendor}/sdk-headless.js`;
    const helpers = `${vendor}/packages/phone/helpers.js`;
    const metadata = `${vendor}/packages/phone/metadata.json`;
    const unrelated = `${vendor}/react-peer.js`;
    const otherVendor = 'dist/vendor/other/helper.js';
    const adaptation = `dist/${vendor}/ADAPTATIONS.json`;
    const esm = 'dist/esm/ui/index.js';
    const cjs = 'dist/cjs/ui/index.js';
    const source = {
        [headless]:
            "module.exports = require('./packages/phone/helpers.js');\n",
        [helpers]: "module.exports = require('./metadata.json');\n",
        [metadata]: '{"country":"GB"}\n',
        [unrelated]: 'module.exports = null;\n',
    };
    const digest = (value) => createHash('sha256').update(value).digest('hex');
    const edge = (from, specifier, target) => ({
        from,
        specifier,
        target,
        external: false,
        line: 1,
    });
    const manifest = {
        schemaVersion: 2,
        runtimeEdges: [
            edge(headless, './packages/phone/helpers.js', helpers),
            edge(helpers, './metadata.json', metadata),
        ],
    };
    const entries = {
        'package.json': JSON.stringify({
            name: '@miniextensions/sdk',
            exports: { './ui': `./${esm}` },
        }),
        [esm]: `import phone from '../../${headless}';\nexport const country = phone.country;\n`,
        [cjs]: 'module.exports = {};\n',
        [otherVendor]: 'module.exports = null;\n',
        [adaptation]: JSON.stringify(manifest),
        'examples/browser/index.html': '<!doctype html><main></main>\n',
        'examples/browser/styles.css': '\n',
        'examples/browser/src/main.ts': `
import { country } from '@miniextensions/sdk/ui';
import './portal.ts';
import './linkedChildPanel.ts';
import './confirmation.ts';
console.log(country);
`,
        ...Object.fromEntries(
            ['portal', 'linkedChildPanel', 'confirmation'].map((name) => [
                `examples/browser/src/${name}.ts`,
                `console.log('${name}');\n`,
            ])
        ),
        ...Object.fromEntries(
            Object.entries(source).map(([name, bytes]) => [
                `dist/${name}`,
                bytes,
            ])
        ),
    };
    const { root, archive: archivePath } = await archiveFixture(t, entries);
    const consumer = join(root, 'consumer');
    const app = join(consumer, 'confirmation-starter');
    const sdk = 'node_modules/@miniextensions/sdk';
    const installed = join(consumer, sdk);
    const archiveSha256 = digest(await readFile(archivePath));
    await mkdir(app, { recursive: true });
    for (const [member, bytes] of Object.entries(entries))
        await write(installed, member, bytes);
    const input = (member) => `../${sdk}/${member}`;
    const verify = (members, overrides = {}) =>
        assertStarterConfirmationSDKInputs({
            app,
            installed,
            inputs: members.map(input),
            archivePath,
            archiveSha256,
            ...overrides,
        });
    const rejectInput = (member, reason, overrides) =>
        assert.rejects(
            async () => verify([esm, member], overrides),
            (error) => {
                assert(error.message.includes(input(member)), error.message);
                assert.match(error.message, reason);
                return true;
            }
        );
    return {
        root,
        consumer,
        installed,
        archivePath,
        archiveSha256,
        esm,
        cjs,
        headless: `dist/${headless}`,
        helpers: `dist/${helpers}`,
        metadata: `dist/${metadata}`,
        unrelated: `dist/${unrelated}`,
        otherVendor,
        adaptation,
        entries,
        verify,
        rejectInput,
        installedGraphWithUnrelated: {
            ...manifest,
            runtimeEdges: [
                ...manifest.runtimeEdges,
                edge(headless, './react-peer.js', unrelated),
            ],
        },
    };
}

test('starter confirmation accepts installed ESM and archive-verified transitive Phone inputs', async (t) => {
    const fixture = await starterConfirmationInputFixture(t);
    await fixture.verify([fixture.esm]);
    await fixture.verify([
        fixture.metadata,
        fixture.esm,
        fixture.headless,
        fixture.helpers,
    ]);
});

test('starter confirmation refuses SDK inputs that resolve outside the installed root', async (t) => {
    for (const kind of ['esm', 'metadata']) {
        await t.test(kind, async (t) => {
            const fixture = await starterConfirmationInputFixture(t);
            const member = fixture[kind];
            const outside = join(fixture.root, 'outside');
            await writeFile(outside, fixture.entries[member]);
            const installed = join(fixture.installed, member);
            await rm(installed);
            await symlink(outside, installed);
            await fixture.rejectInput(
                member,
                /resolves outside installed SDK root/
            );
        });
    }
});

test('starter confirmation retains the installed lexical path of a bundled Phone symlink', async (t) => {
    const fixture = await starterConfirmationInputFixture(t);
    const outside = join(fixture.root, 'outside.json');
    await writeFile(outside, fixture.entries[fixture.metadata]);
    const installed = join(fixture.installed, fixture.metadata);
    await rm(installed);
    await symlink(outside, installed);
    await assert.rejects(
        prepareStarterConfirmationProof({
            consumer: fixture.consumer,
            output: fixture.root,
            root: join(fixture.root, 'package'),
            archivePath: fixture.archivePath,
            archiveSha256: fixture.archiveSha256,
        }),
        (error) => {
            assert(
                error.message.includes(
                    `../node_modules/@miniextensions/sdk/${fixture.metadata}`
                ),
                error.message
            );
            assert.match(error.message, /resolves outside installed SDK root/);
            return true;
        }
    );
});

test('starter confirmation refuses CommonJS and unreachable Phone members', async (t) => {
    const fixture = await starterConfirmationInputFixture(t);
    await fixture.rejectInput(
        fixture.cjs,
        /must resolve to dist\/esm or the private Phone closure/
    );
    await fixture.rejectInput(
        fixture.otherVendor,
        /must resolve to dist\/esm or the private Phone closure/
    );
    await fixture.rejectInput(
        fixture.unrelated,
        /not reachable from sdk-headless\.js/
    );
});

test('starter confirmation refuses an installed alias for a reachable Phone input', async (t) => {
    const fixture = await starterConfirmationInputFixture(t);
    const alias = fixture.unrelated;
    await rm(join(fixture.installed, alias));
    await symlink(
        join(fixture.installed, fixture.metadata),
        join(fixture.installed, alias)
    );
    await fixture.rejectInput(alias, /symlink|alias|redirect|not reachable/i);
});

test('starter confirmation refuses a Phone member whose installed bytes differ from the archive', async (t) => {
    const fixture = await starterConfirmationInputFixture(t);
    await write(fixture.installed, fixture.metadata, '{"country":"US"}\n');
    await fixture.rejectInput(
        fixture.metadata,
        /differs from admitted archive member/
    );
});

test('starter confirmation reads the Phone dependency graph from the archive instead of the installation', async (t) => {
    const fixture = await starterConfirmationInputFixture(t);
    await write(
        fixture.installed,
        fixture.adaptation,
        JSON.stringify(fixture.installedGraphWithUnrelated)
    );
    await fixture.rejectInput(
        fixture.unrelated,
        /not reachable from sdk-headless\.js/
    );
});

test('starter confirmation refuses Phone inputs when the archive digest differs', async (t) => {
    const fixture = await starterConfirmationInputFixture(t);
    await fixture.rejectInput(
        fixture.headless,
        /Admitted archive bytes changed/,
        {
            archiveSha256: '0'.repeat(64),
        }
    );
});

const packedTailResults = {
    attachment: { checks: 104, browserChecks: 90 },
    review: { checks: 58 },
};

async function waitForTailFile(root, name) {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
        try {
            return await readFile(join(root, name), 'utf8');
        } catch (error) {
            if (error.code !== 'ENOENT') throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.fail(`Packed tail fixture did not create ${name}`);
}

function assertTailGroupGone(pid) {
    assert.throws(() => process.kill(-Number(pid), 0), { code: 'ESRCH' });
}

async function packedTailFixture(t, plan = {}) {
    const root = await mkdtemp(join(tmpdir(), 'sdk-package-tail-guard-'));
    const observers = new Map();
    const createObserver = (options) => {
        const observer = createProcessGroupObserver(options);
        observers.set(options.pid, observer);
        return observer;
    };
    const groupState = async (pid) => {
        try {
            process.kill(-pid, 0);
        } catch (error) {
            if (error.code === 'ESRCH')
                return { state: 'gone', pid, members: [] };
            return {
                state: 'unresolved',
                pid,
                members: [],
                reason: `Process-group probe ${error.code ?? 'unknown'}`,
            };
        }
        const observer = observers.get(pid);
        if (!observer) return { state: 'unresolved', pid, members: [] };
        return observer.inspect();
    };
    const pidDrained = async (pid) => {
        try {
            process.kill(pid, 0);
        } catch (error) {
            return error.code === 'ESRCH';
        }
        for (const observer of observers.values()) {
            const state = await observer.inspectMember(pid);
            if (state.state === 'gone' || state.state === 'exited') return true;
        }
        return false;
    };
    // One owner handles termination, confirmed drain and eventual removal.
    // Preserve the PID evidence and root if any cleanup cannot be confirmed.
    t.after(async () => {
        const groups = [];
        const pids = [];
        for (const name of await readdir(root)) {
            if (
                !/^(?:(attachment|review)(\.grandchild)?|supervisor)\.pid$/.test(
                    name
                )
            )
                continue;
            const pid = Number(await readFile(join(root, name), 'utf8'));
            assert.ok(
                Number.isSafeInteger(pid) && pid > 1,
                `Invalid owned PID; retained fixture ${root}`
            );
            pids.push(pid);
            if (!name.includes('.grandchild.')) groups.push(pid);
        }
        for (const pid of observers.keys())
            if (!groups.includes(pid)) groups.push(pid);
        for (const pid of groups) {
            const state = await groupState(pid);
            if (state.state === 'gone' || state.state === 'exited') continue;
            const observer = observers.get(pid);
            if (observer) await observer.signal('SIGKILL');
        }
        const deadline = performance.now() + 3000;
        while (true) {
            const remaining = [];
            const states = await Promise.all(groups.map(groupState));
            for (const state of states)
                if (state.state !== 'gone' && state.state !== 'exited')
                    remaining.push(-state.pid);
            for (const pid of pids)
                if (!(await pidDrained(pid))) remaining.push(pid);
            if (remaining.length === 0) {
                await rm(root, { recursive: true, force: true });
                return;
            }
            assert.ok(
                performance.now() < deadline,
                `Cleanup unconfirmed for ${remaining.join(', ')} (${JSON.stringify(states)}); retained fixture ${root}`
            );
            await new Promise((resolve) => setTimeout(resolve, 25));
        }
    });
    await write(root, 'plan.json', JSON.stringify(plan));
    await write(root, 'happy-dom-fixture.mjs', 'export {};\n');
    await write(
        root,
        'worker.mjs',
        `import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
const [suite, directory, happyDomModulePath, ...extra] = process.argv.slice(2);
assert.deepEqual(extra, []);
assert.ok(suite === 'attachment' || suite === 'review');
assert.equal(happyDomModulePath, join(directory, 'happy-dom-fixture.mjs'));
const plan = JSON.parse(readFileSync(join(directory, 'plan.json'), 'utf8'));
const config = plan[suite] ?? {};
const file = (name) => join(directory, suite + '.' + name);
const wait = async (name) => {
    while (!existsSync(join(directory, name))) await delay(10);
};
const result = suite === 'attachment'
    ? { checks: 104, browserChecks: 90 } : { checks: 58 };
const report = { schemaVersion: 1, suite, result };
const send = (message) => new Promise((resolve, reject) => {
    process.send(message, (error) => error ? reject(error) : resolve());
});
const observe = (phase) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('fixture handshake timeout')), 10000);
    const finish = (error) => {
        clearTimeout(timer);
        process.off('message', acknowledged);
        if (error) reject(error); else resolve();
    };
    const acknowledged = (message) => {
        try { assert.deepEqual(message, { schemaVersion: 1, suite, phase, accepted: true }); finish(); }
        catch (error) { finish(error); }
    };
    process.on('message', acknowledged);
    void send({ schemaVersion: 1, suite, phase }).catch(finish);
});
if (config.exitSoon) setTimeout(() => process.exit(0), config.exitSoon);
writeFileSync(file('pid'), String(process.pid));
await observe('start');
if (config.mode === 'hang') {
    process.on('SIGTERM', async () => {
        writeFileSync(file('term'), 'SIGTERM');
        if (config.ignoreTerm) return;
        if (config.holdTerm) await wait(suite + '.release-term');
        writeFileSync(file('exited'), 'cooperative SIGTERM');
        process.exit(0);
    });
}
writeFileSync(file('ready'), 'ready');
await wait((suite === 'attachment' ? 'review' : 'attachment') + '.ready');
if (config.mode === 'hang') await new Promise(() => setInterval(() => {}, 1000));
if (config.mode === 'survivor') {
    const code = [
        "const fs = require('node:fs');",
        "fs.writeFileSync(process.argv[1] + '.pid', String(process.pid));",
        "process.on('SIGTERM', () => {",
        "fs.writeFileSync(process.argv[1] + '.term', 'SIGTERM');",
        "process.exit(0); });",
        "fs.writeFileSync(process.argv[1] + '.ready', 'ready');",
        "setInterval(() => {}, 1000);",
    ].join('');
    const child = spawn(process.execPath, ['-e', code, file('grandchild')], {
        stdio: 'ignore',
    });
    child.unref();
    await wait(suite + '.grandchild.ready');
}
if (!config.skipFinish) {
    await observe('finish');
    writeFileSync(file('finish-accepted'), 'accepted');
}
if (config.duplicateFinish) await observe('finish');
for (const message of config.reports ?? [report]) await send(message);
writeFileSync(file('reported'), 'reported');
if (config.hold) await wait(suite + '.release');
if (config.mode === 'throw') assert.fail('real packed tail fixture assertion');
if (config.mode === 'exit') process.exit(17);
process.disconnect();
`
    );
    const options = {
        consumerDirectory: root,
        happyDomModulePath: join(root, 'happy-dom-fixture.mjs'),
        workerFile: join(root, 'worker.mjs'),
        timeoutMs: 10000,
        terminationGraceMs: 100,
        drainTimeoutMs: 2000,
        createObserver,
    };
    return {
        root,
        options,
        async assertGroupsGone() {
            const states = [];
            for (const suite of ['attachment', 'review']) {
                const state = await groupState(
                    Number(await waitForTailFile(root, `${suite}.pid`))
                );
                assert.ok(
                    state.state === 'gone' || state.state === 'exited',
                    JSON.stringify(state)
                );
                states.push(state);
            }
            await write(
                root,
                'drain-observations.json',
                JSON.stringify(states)
            );
            return states;
        },
        async assertPidDrained(pid) {
            const states = await this.assertGroupsGone();
            assert.equal(await pidDrained(pid), true);
        },
        async registerSupervisor(pid) {
            const observer = createObserver({ pid });
            const deadline = performance.now() + 3000;
            let state;
            do {
                state = await observer.capture();
                if (state.state === 'live') return;
                await new Promise((resolve) => setTimeout(resolve, 25));
            } while (performance.now() < deadline);
            assert.equal(state.state, 'live', JSON.stringify(state));
        },
    };
}

function assertTailFailure(error, suite, cleanupSafe = true) {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.cleanupSafe, cleanupSafe);
    assert.match(
        error.errors.map((failure) => failure.message).join('\n'),
        new RegExp(suite)
    );
    return true;
}

test('packed tail maps both real workers and waits for close after valid IPC', async (t) => {
    const fixture = await packedTailFixture(t, {
        attachment: { hold: true },
        review: { hold: true },
    });
    let settled = false;
    const running = runPackedTailChecks(fixture.options).then(
        (result) => ({ result }),
        (error) => ({ error })
    );
    void running.then(() => {
        settled = true;
    });
    await Promise.race([
        Promise.all(
            ['attachment', 'review'].map((suite) =>
                waitForTailFile(fixture.root, `${suite}.reported`)
            )
        ),
        running.then((outcome) => {
            if (outcome.error) throw outcome.error;
            assert.fail('Workers completed before their explicit releases');
        }),
    ]);
    assert.equal(settled, false, 'valid IPC cannot stand in for child close');
    await write(fixture.root, 'attachment.release', 'release');
    assert.equal(settled, false, 'both owned children must close');
    await write(fixture.root, 'review.release', 'release');
    const outcome = await running;
    assert.equal(outcome.error, undefined);
    assert.deepEqual(outcome.result, packedTailResults);
    await fixture.assertGroupsGone();
});

test('packed tail rejects missing, malformed, mismatched and duplicate IPC', async (t) => {
    const report = {
        schemaVersion: 1,
        suite: 'attachment',
        result: packedTailResults.attachment,
    };
    const cases = [
        ['missing', []],
        ['malformed', ['not a report']],
        ['schema', [{ ...report, schemaVersion: 2 }]],
        ['suite', [{ ...report, suite: 'review' }]],
        ['result', [{ ...report, result: { checks: 104, browserChecks: 89 } }]],
        ['extra report field', [{ ...report, extra: true }]],
        [
            'extra result field',
            [{ ...report, result: { ...report.result, extra: true } }],
        ],
        ['duplicate', [report, report]],
    ];
    for (const [name, reports] of cases) {
        await t.test(name, async (t) => {
            const fixture = await packedTailFixture(t, {
                attachment: { reports },
            });
            await assert.rejects(
                runPackedTailChecks(fixture.options),
                (error) => {
                    assertTailFailure(error, 'attachment');
                    assert.match(
                        error.errors.map((item) => item.message).join('\n'),
                        name === 'missing'
                            ? /Missing single valid result/
                            : /Invalid worker result/
                    );
                    return true;
                }
            );
            assert.equal(
                await waitForTailFile(fixture.root, 'attachment.ready'),
                'ready'
            );
            assert.equal(
                await waitForTailFile(
                    fixture.root,
                    'attachment.finish-accepted'
                ),
                'accepted'
            );
            await fixture.assertGroupsGone();
        });
    }
});

test('packed tail rejects real assertion and nonzero exits after valid IPC and drains its peer', async (t) => {
    for (const mode of ['throw', 'exit']) {
        await t.test(mode, async (t) => {
            const fixture = await packedTailFixture(t, {
                attachment: { mode },
                review: { mode: 'hang', holdTerm: true },
            });
            let settled = false;
            const running = runPackedTailChecks({
                ...fixture.options,
                terminationGraceMs: 2000,
            }).then(
                () => ({ succeeded: true }),
                (error) => ({ error })
            );
            void running.then(() => {
                settled = true;
            });
            await waitForTailFile(fixture.root, 'review.term');
            assert.equal(settled, false, 'failure must drain the active peer');
            await write(fixture.root, 'review.release-term', 'release');
            const outcome = await running;
            assertTailFailure(outcome.error, 'attachment');
            assert.match(
                outcome.error.errors.map((item) => item.message).join('\n'),
                new RegExp(
                    `Worker exit code ${mode === 'throw' ? 1 : 17}, signal null`
                )
            );
            assert.equal(
                await waitForTailFile(
                    fixture.root,
                    'attachment.finish-accepted'
                ),
                'accepted'
            );
            assert.equal(
                await waitForTailFile(fixture.root, 'attachment.reported'),
                'reported'
            );
            assert.equal(
                await readFile(join(fixture.root, 'review.exited'), 'utf8'),
                'cooperative SIGTERM'
            );
            await fixture.assertGroupsGone();
        });
    }
});

test('packed tail times out and reaps children after SIGTERM or forced SIGKILL', async (t) => {
    for (const ignoreTerm of [false, true]) {
        await t.test(
            ignoreTerm ? 'SIGKILL escalation' : 'SIGTERM',
            async (t) => {
                const fixture = await packedTailFixture(t, {
                    attachment: { mode: 'hang', ignoreTerm },
                    review: { mode: 'hang', ignoreTerm },
                });
                await assert.rejects(
                    runPackedTailChecks({
                        ...fixture.options,
                        timeoutMs: 1000,
                    }),
                    (error) => {
                        assertTailFailure(error, 'attachment|review');
                        assert.match(
                            error.errors
                                .map((failure) => failure.message)
                                .join('\n'),
                            /Worker timed out/
                        );
                        return true;
                    }
                );
                for (const suite of ['attachment', 'review']) {
                    assert.equal(
                        await waitForTailFile(fixture.root, `${suite}.ready`),
                        'ready'
                    );
                    assert.equal(
                        await readFile(
                            join(fixture.root, `${suite}.term`),
                            'utf8'
                        ),
                        'SIGTERM'
                    );
                    if (ignoreTerm) {
                        await assert.rejects(
                            readFile(join(fixture.root, `${suite}.exited`)),
                            { code: 'ENOENT' }
                        );
                    } else {
                        assert.equal(
                            await readFile(
                                join(fixture.root, `${suite}.exited`),
                                'utf8'
                            ),
                            'cooperative SIGTERM'
                        );
                    }
                }
                await fixture.assertGroupsGone();
            }
        );
    }
});

test('packed tail rejects a zero-exit worker with an owned live grandchild and proves operational group drain', async (t) => {
    const fixture = await packedTailFixture(t, {
        attachment: { mode: 'survivor' },
    });
    let drainFailure;
    await assert.rejects(runPackedTailChecks(fixture.options), (error) => {
        drainFailure = error;
        assertTailFailure(error, 'attachment');
        assert.match(
            error.errors.map((item) => item.message).join('\n'),
            /Process group survived worker close/
        );
        return true;
    });
    assert.equal(
        await waitForTailFile(fixture.root, 'attachment.finish-accepted'),
        'accepted'
    );
    assert.equal(
        await readFile(
            join(fixture.root, 'attachment.grandchild.term'),
            'utf8'
        ).catch((error) => {
            // Preserve the actual signal/refusal evidence if the marker is absent.
            error.cause = drainFailure;
            throw error;
        }),
        'SIGTERM'
    );
    const grandchildPid = Number(
        await readFile(join(fixture.root, 'attachment.grandchild.pid'), 'utf8')
    );
    await fixture.assertPidDrained(grandchildPid);
    await fixture.assertGroupsGone();
});

test('packed tail retries transient TERM admission and preserves fail-closed escalation', async (t) => {
    for (const mode of [
        'transient',
        'transient-delayed-observation',
        'transient-slow-observation',
        'persistent',
    ]) {
        const permanent = mode === 'persistent';
        const delayedObservation = mode === 'transient-delayed-observation';
        const slowObservation = mode === 'transient-slow-observation';
        await t.test(
            delayedObservation
                ? 'transient refusal with delayed observation'
                : slowObservation
                  ? 'transient refusal before slow observation'
                  : permanent
                    ? 'persistent refusal'
                    : 'transient refusal',
            async (t) => {
                const fixture = await packedTailFixture(t, {
                    attachment: { mode: 'survivor' },
                });
                const attempts = [];
                const outcomes = [];
                const syscalls = [];
                const createObserver = (options) => {
                    const observer = fixture.options.createObserver({
                        ...options,
                        kill(target, name) {
                            process.kill(target, name);
                            if (name !== 0) syscalls.push({ target, name });
                        },
                    });
                    let refused = false;
                    let termSent = false;
                    let killAttempted = false;
                    let slowInspection = false;
                    return {
                        ...observer,
                        async inspect() {
                            if (
                                slowObservation &&
                                refused &&
                                !termSent &&
                                !killAttempted &&
                                !slowInspection
                            ) {
                                slowInspection = true;
                                // A redundant observation must not consume the
                                // cooperative window before a fresh TERM proof.
                                await new Promise((resolve) =>
                                    setTimeout(
                                        resolve,
                                        fixture.options.terminationGraceMs + 25
                                    )
                                );
                            }
                            if (
                                delayedObservation &&
                                termSent &&
                                !killAttempted
                            )
                                return {
                                    state: 'unresolved',
                                    reason: 'Injected observation churn after cooperative TERM',
                                    pid: options.pid,
                                    members: [],
                                };
                            return observer.inspect();
                        },
                        async signal(name) {
                            if (name === 'SIGKILL') killAttempted = true;
                            if (name === 'SIGTERM' && (permanent || !refused)) {
                                refused = true;
                                attempts.push({ name, admitted: false });
                                const state = {
                                    state: 'unresolved',
                                    reason: permanent
                                        ? 'Injected persistent ownership refusal'
                                        : 'Injected transient ownership refusal',
                                    pid: options.pid,
                                    members: [],
                                };
                                outcomes.push({ name, result: state });
                                return state;
                            }
                            const state = await observer.signal(name);
                            outcomes.push({ name, result: state });
                            if (name === 'SIGTERM' && state.state === 'live')
                                termSent = true;
                            attempts.push({
                                name,
                                admitted: state.state === 'live',
                            });
                            return state;
                        },
                    };
                };
                await assert.rejects(
                    runPackedTailChecks({ ...fixture.options, createObserver }),
                    (error) => {
                        assertTailFailure(error, 'attachment');
                        assert.match(
                            error.errors.map((item) => item.message).join('\n'),
                            /Cannot safely send SIGTERM/
                        );
                        return true;
                    }
                );
                t.diagnostic(
                    JSON.stringify({ mode, attempts, outcomes, syscalls })
                );
                const marker = () =>
                    readFile(
                        join(fixture.root, 'attachment.grandchild.term'),
                        'utf8'
                    );
                const ownedPid = Number(
                    await readFile(join(fixture.root, 'attachment.pid'), 'utf8')
                );
                if (permanent) {
                    await assert.rejects(marker, { code: 'ENOENT' });
                    assert.equal(
                        attempts.filter(
                            (event) =>
                                event.name === 'SIGTERM' && event.admitted
                        ).length,
                        0
                    );
                    assert.equal(
                        attempts.filter(
                            (event) =>
                                event.name === 'SIGKILL' && event.admitted
                        ).length,
                        1
                    );
                } else {
                    assert.equal(await marker(), 'SIGTERM');
                    assert.deepEqual(attempts[0], {
                        name: 'SIGTERM',
                        admitted: false,
                    });
                    assert.equal(
                        attempts.filter(
                            (event) =>
                                event.name === 'SIGTERM' && event.admitted
                        ).length,
                        1
                    );
                    assert.ok(
                        attempts
                            .filter((event) => event.name === 'SIGKILL')
                            .every((event) => !event.admitted)
                    );
                    if (delayedObservation)
                        assert.ok(
                            attempts.some(
                                (event) =>
                                    event.name === 'SIGKILL' && !event.admitted
                            )
                        );
                }
                // A signal attempt can return gone/exited without a syscall.
                // Prove physical delivery, not scheduler-dependent attempt count.
                assert.deepEqual(syscalls, [
                    {
                        target: -ownedPid,
                        name: permanent ? 'SIGKILL' : 'SIGTERM',
                    },
                ]);
                const grandchildPid = Number(
                    await readFile(
                        join(fixture.root, 'attachment.grandchild.pid'),
                        'utf8'
                    )
                );
                await fixture.assertPidDrained(grandchildPid);
                await fixture.assertGroupsGone();
            }
        );
    }
});

test('packed tail rejects missing or repeated finish acknowledgement before accepting a result', async (t) => {
    for (const plan of [{ skipFinish: true }, { duplicateFinish: true }]) {
        await t.test(JSON.stringify(plan), async (t) => {
            const fixture = await packedTailFixture(t, { attachment: plan });
            await assert.rejects(
                runPackedTailChecks(fixture.options),
                (error) => {
                    assertTailFailure(error, 'attachment');
                    assert.match(
                        error.errors.map((item) => item.message).join('\n'),
                        plan.skipFinish
                            ? /Invalid worker result/
                            : /Invalid worker cohort handshake/
                    );
                    return true;
                }
            );
            assert.equal(
                await waitForTailFile(fixture.root, 'attachment.ready'),
                'ready'
            );
            if (plan.duplicateFinish)
                assert.equal(
                    await waitForTailFile(
                        fixture.root,
                        'attachment.finish-accepted'
                    ),
                    'accepted'
                );
            await fixture.assertGroupsGone();
        });
    }
});

test('an observer constructor failure after fork retains unsafe cleanup without signalling an unobserved child', async (t) => {
    const fixture = await packedTailFixture(t, {
        attachment: { exitSoon: 1000 },
        review: { exitSoon: 1000 },
    });
    const pids = [];
    await assert.rejects(
        runPackedTailChecks({
            ...fixture.options,
            terminationGraceMs: 20,
            drainTimeoutMs: 50,
            createObserver(options) {
                fixture.options.createObserver(options);
                pids.push(options.pid);
                throw new Error(
                    'Expected observer constructor failure after fork'
                );
            },
        }),
        (error) => {
            assertTailFailure(error, 'attachment', false);
            assert.match(
                error.errors.map((item) => item.message).join('\n'),
                /launch failed/
            );
            return true;
        }
    );
    assert.equal(pids.length, 2);
    for (const pid of pids) process.kill(pid, 0);
    // The owned fixture children self-exit; teardown observes ESRCH before rm.
    assert.ok((await readdir(fixture.root)).includes('plan.json'));
});

test('packed tail reports spawn errors with suite identity and safely drains both attempts', async (t) => {
    const fixture = await packedTailFixture(t);
    await assert.rejects(
        runPackedTailChecks({
            ...fixture.options,
            execPath: join(fixture.root, 'missing-node-executable'),
        }),
        (error) => {
            assertTailFailure(error, 'attachment');
            assert.match(
                error.errors.map((failure) => failure.message).join('\n'),
                /review/
            );
            return true;
        }
    );
});

test('packed tail drains real workers before a signalled child supervisor rejects', async (t) => {
    for (const signal of ['SIGINT', 'SIGTERM']) {
        await t.test(signal, { timeout: 15000 }, async (t) => {
            const fixture = await packedTailFixture(t, {
                attachment: { mode: 'hang' },
                review: { mode: 'hang' },
            });
            const helperUrl = new URL(
                './packed-tail-checks.mjs',
                import.meta.url
            );
            await write(
                fixture.root,
                'supervisor.mjs',
                `import { runPackedTailChecks } from ${JSON.stringify(helperUrl.href)};
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const options = ${JSON.stringify(fixture.options)};
const gone = (target) => {
    try { process.kill(target, 0); return false; }
    catch (error) { if (error.code === 'ESRCH') return true; throw error; }
};
let outcome;
try {
    await runPackedTailChecks(options);
    outcome = { succeeded: true };
} catch (error) {
    outcome = {
        name: error.name,
        cleanupSafe: error.cleanupSafe,
        messages: error.errors.map((failure) => failure.message),
        workers: Object.fromEntries(['attachment', 'review'].map((suite) => {
            const pid = Number(readFileSync(join(options.consumerDirectory, suite + '.pid'), 'utf8'));
            return [suite, { pidGone: gone(pid), groupGone: gone(-pid) }];
        })),
    };
    process.exitCode = 23;
}
writeFileSync(join(options.consumerDirectory, 'supervisor.outcome.json'), JSON.stringify(outcome));
`
            );
            const supervisor = spawn(
                process.execPath,
                [join(fixture.root, 'supervisor.mjs')],
                { detached: true, stdio: 'ignore' }
            );
            const completion = new Promise((resolve) => {
                supervisor.once('error', (error) => resolve({ error }));
                supervisor.once('close', (code, exitSignal) =>
                    resolve({ code, exitSignal })
                );
            });
            assert.ok(supervisor.pid);
            await write(fixture.root, 'supervisor.pid', String(supervisor.pid));
            await fixture.registerSupervisor(supervisor.pid);
            await Promise.all(
                ['attachment', 'review'].map((suite) =>
                    waitForTailFile(fixture.root, `${suite}.ready`)
                )
            );
            process.kill(supervisor.pid, signal);
            const exit = await completion;
            assert.equal(exit.error, undefined);
            assert.equal(exit.code, 23);
            assert.equal(exit.exitSignal, null);
            const outcome = JSON.parse(
                await readFile(
                    join(fixture.root, 'supervisor.outcome.json'),
                    'utf8'
                )
            );
            assert.equal(outcome.name, 'AggregateError');
            assert.equal(outcome.cleanupSafe, true);
            assert.match(
                outcome.messages.join('\n'),
                new RegExp(`Parent received ${signal}`)
            );
            assert.deepEqual(outcome.workers, {
                attachment: { pidGone: true, groupGone: true },
                review: { pidGone: true, groupGone: true },
            });
            await fixture.assertGroupsGone();
            assertTailGroupGone(supervisor.pid);
        });
    }
});

test('packed tail allows healthy cohort capture beyond termination grace within the worker deadline', async (t) => {
    const fixture = await packedTailFixture(t, {
        attachment: { hold: true },
        review: { hold: true },
    });
    assert.equal(fixture.options.terminationGraceMs, 100);
    assert.equal(fixture.options.timeoutMs, 10000);
    const captures = [];
    let completed = false;
    const running = runPackedTailChecks({
        ...fixture.options,
        createObserver(options) {
            const observer = fixture.options.createObserver(options);
            return {
                ...observer,
                async capture() {
                    const started = performance.now();
                    await new Promise((resolve) => setTimeout(resolve, 150));
                    const observation = await observer.capture();
                    captures.push({
                        pid: options.pid,
                        elapsedMs: performance.now() - started,
                        state: observation.state,
                    });
                    return observation;
                },
            };
        },
    }).then(
        (result) => {
            completed = true;
            return { result };
        },
        (error) => {
            completed = true;
            return { error };
        }
    );
    const reported = (async () => {
        while (!completed) {
            try {
                await Promise.all(
                    ['attachment', 'review'].map((suite) =>
                        readFile(
                            join(fixture.root, `${suite}.reported`),
                            'utf8'
                        )
                    )
                );
                return { reported: true };
            } catch (error) {
                if (error.code !== 'ENOENT') throw error;
            }
            await new Promise((resolve) => setTimeout(resolve, 10));
        }
        return null;
    })();
    const first = await Promise.race([running, reported]);
    if (first === null || !Object.hasOwn(first, 'reported')) {
        const outcome = first ?? (await running);
        if (outcome.error) throw outcome.error;
        assert.fail('Healthy held workers completed before both reports.');
    }
    assert.equal(
        completed,
        false,
        'Valid IPC must not bypass held worker close.'
    );
    const workerPids = [];
    for (const suite of ['attachment', 'review']) {
        const pid = Number(
            await readFile(join(fixture.root, `${suite}.pid`), 'utf8')
        );
        process.kill(pid, 0);
        workerPids.push(pid);
    }
    const acceptedCaptures = captures.filter(
        (capture) => capture.state === 'live'
    );
    assert.equal(acceptedCaptures.length, 4);
    for (const pid of workerPids) {
        const owned = acceptedCaptures.filter((capture) => capture.pid === pid);
        assert.equal(
            owned.length,
            2,
            'Both start and finish must be captured.'
        );
        assert.ok(owned.every((capture) => capture.elapsedMs > 100));
    }
    await Promise.all(
        ['attachment', 'review'].map((suite) =>
            write(fixture.root, `${suite}.release`, 'explicit close release')
        )
    );
    const outcome = await running;
    if (outcome.error) throw outcome.error;
    assert.deepEqual(outcome.result, packedTailResults);
    await fixture.assertGroupsGone();
});
