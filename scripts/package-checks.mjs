import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
    closeSync,
    lstatSync,
    openSync,
    readFileSync,
    readSync,
    realpathSync,
} from 'node:fs';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { isAbsolute, join, relative, resolve, sep, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const sdkPath = 'node_modules/@miniextensions/sdk';
const tarBlockBytes = 512;
const maxTarCaptureBytes = 1024 * 1024;
const maxIndexedArchiveBytes = 64 * 1024 * 1024;
const ustarSignature = Buffer.from('ustar\0' + '00');
const ustarMetadataOctals = [
    [100, 108], // mode
    [108, 116], // uid
    [116, 124], // gid
    [136, 148], // mtime
    [329, 337], // device major
    [337, 345], // device minor
];

function readUstarText(field) {
    const end = field.indexOf(0);
    const text = end === -1 ? field : field.subarray(0, end);
    if (
        text.some((byte) => byte < 32 || byte > 126) ||
        (end !== -1 && field.subarray(end).some(Boolean))
    )
        return null;
    return text.toString('ascii');
}

function readUstarOctal(field) {
    const digits = /^ *([0-7]+)[\0 ]*$/.exec(field.toString('latin1'));
    return digits == null ? NaN : Number.parseInt(digits[1], 8);
}

// pnpm pack emits plain USTAR files. Index that layout from the admitted
// bytes once. Leave any extended, malformed or ambiguous archive to tar.
function indexPackedUstarMembers(snapshot) {
    if (process.env.TAR_OPTIONS) return null;
    let tar;
    try {
        tar = gunzipSync(snapshot, { maxOutputLength: maxIndexedArchiveBytes });
    } catch {
        return null;
    }
    if (tar.length % tarBlockBytes !== 0) return null;

    const members = new Map();
    let offset = 0;
    while (offset + 2 * tarBlockBytes <= tar.length) {
        const start = offset + tarBlockBytes;
        const header = tar.subarray(offset, start);
        if (!header.some(Boolean)) {
            if (tar.subarray(offset).some(Boolean)) return null;
            // tar may find descendants when asked for a parent path. Only
            // index archives where regular member names cannot overlap that way.
            for (const member of members.keys()) {
                for (
                    let parent = posix.dirname(member);
                    parent !== 'package';
                    parent = posix.dirname(parent)
                ) {
                    if (members.has(parent)) return null;
                }
            }
            return members;
        }
        if (
            header[156] !== 48 ||
            header.subarray(157, 257).some(Boolean) ||
            !header.subarray(257, 265).equals(ustarSignature) ||
            header.subarray(500).some(Boolean) ||
            ustarMetadataOctals.some(([first, last]) => {
                const field = header.subarray(first, last);
                return (
                    field.some(Boolean) &&
                    !Number.isSafeInteger(readUstarOctal(field))
                );
            })
        )
            return null;

        let checksum = 0;
        for (let index = 0; index < tarBlockBytes; index++) {
            checksum += index >= 148 && index < 156 ? 32 : header[index];
        }
        if (checksum !== readUstarOctal(header.subarray(148, 156))) return null;

        const name = readUstarText(header.subarray(0, 100));
        const prefix = readUstarText(header.subarray(345, 500));
        if (name == null || !name || prefix == null) return null;
        const member = prefix ? `${prefix}/${name}` : name;
        if (
            !member.startsWith('package/') ||
            member.endsWith('/') ||
            member.includes('\\') ||
            posix.normalize(member) !== member ||
            members.has(member)
        )
            return null;

        const size = readUstarOctal(header.subarray(124, 136));
        if (!Number.isSafeInteger(size) || size > tar.length - start)
            return null;
        const end = start + size;
        offset = start + Math.ceil(size / tarBlockBytes) * tarBlockBytes;
        if (tar.subarray(end, offset).some(Boolean)) return null;
        members.set(member, tar.subarray(start, end));
    }
    return null;
}

// One reader belongs to one admitted archive and one preparation run. Admit
// the first snapshot by digest, then compare freshly read bytes with that
// private snapshot on every request, including cache hits. Installed inputs
// are still read and compared by each caller, never cached here.
export function createArchiveMemberReader({ archivePath, expectedSha256 }) {
    assert.match(expectedSha256, /^[a-f0-9]{64}$/);
    const archive = resolve(archivePath);
    const members = new Map();
    let admittedSnapshot;
    let scratch;
    let indexedMembers;
    let requests = 0;
    let captures = 0;
    const read = (member) => {
        assert.equal(typeof member, 'string');
        assert(
            member.startsWith('package/') &&
                !member.endsWith('/') &&
                !isAbsolute(member) &&
                !member.includes('\\') &&
                !member.includes('\0') &&
                !/[*?\[\]]/.test(member) &&
                !member.split('/').includes('..') &&
                posix.normalize(member) === member,
            'Archive member must be an exact package path'
        );
        assert(
            lstatSync(archive).isFile(),
            'Archive must remain a regular file'
        );
        assert.equal(
            realpathSync(archive),
            archive,
            'Archive must not be redirected'
        );
        let snapshot;
        if (admittedSnapshot === undefined) {
            snapshot = readFileSync(archive);
            assert.equal(
                createHash('sha256').update(snapshot).digest('hex'),
                expectedSha256,
                'Admitted archive bytes changed'
            );
            admittedSnapshot = snapshot;
            indexedMembers = indexPackedUstarMembers(snapshot);
            // One extra byte detects a file that grew past the admitted EOF.
            scratch = Buffer.allocUnsafe(snapshot.length + 1);
        } else {
            const descriptor = openSync(archive, 'r');
            let bytesRead = 0;
            try {
                while (bytesRead < scratch.length) {
                    const count = readSync(
                        descriptor,
                        scratch,
                        bytesRead,
                        scratch.length - bytesRead,
                        null
                    );
                    if (count === 0) break;
                    bytesRead += count;
                }
            } finally {
                closeSync(descriptor);
            }
            snapshot = scratch.subarray(0, bytesRead);
            assert(
                snapshot.equals(admittedSnapshot),
                'Admitted archive bytes changed'
            );
        }
        requests++;
        if (!members.has(member)) {
            captures++;
            const indexed = indexedMembers?.get(member);
            // Preserve tar's matching, capture limit and errors on all inputs
            // the plain USTAR index cannot serve.
            const bytes =
                indexed != null && indexed.length <= maxTarCaptureBytes
                    ? indexed
                    : execFileSync('tar', ['-xzOf', '-', member], {
                          input: snapshot,
                      });
            members.set(member, Buffer.from(bytes));
        }
        return Buffer.from(members.get(member));
    };
    read.stats = () =>
        Object.freeze({ requests, captures, entries: members.size });
    return read;
}

function isWithin(root, path) {
    const difference = relative(root, path);
    return (
        difference === '' ||
        (!isAbsolute(difference) &&
            difference !== '..' &&
            !difference.startsWith(`..${sep}`))
    );
}

function withoutFences(markdown) {
    let fence;
    return markdown
        .split('\n')
        .map((line) => {
            const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
            if (fence) {
                if (marker?.[0] === fence[0] && marker.length >= fence.length) {
                    fence = undefined;
                }
                return '';
            }
            if (marker) {
                fence = marker;
                return '';
            }
            return line;
        })
        .join('\n');
}

// This covers the inline/reference destinations and ATX headings used by the
// shipped guides. It intentionally does not implement a full Markdown parser.
function markdownTargets(markdown) {
    const prose = withoutFences(markdown).replace(/(`+)[\s\S]*?\1/g, '');
    const references = new Map();
    const normalize = (label) =>
        label.trim().replace(/\s+/g, ' ').toLowerCase();
    const text = prose.replace(
        /^ {0,3}\[([^\]]+)\]:[ \t]*(<[^>\n]+>|\S+).*$/gm,
        (_, label, target) => {
            references.set(normalize(label), target);
            return '';
        }
    );
    const targets = Array.from(
        text.matchAll(
            /\[[^\]]*\]\(\s*(<[^>]+>|[^\s)]+)(?:\s+["'][^\n]*["'])?\s*\)/g
        ),
        (match) => match[1]
    );
    for (const [, label, reference] of text.matchAll(
        /\[([^\]]+)\]\[([^\]]*)\]/g
    )) {
        const name = normalize(reference || label);
        assert(references.has(name), `Undefined Markdown reference: ${name}`);
        targets.push(references.get(name));
    }
    for (const [, label] of text.matchAll(/\[([^\]]+)\](?![\[(])/g)) {
        const target = references.get(normalize(label));
        if (target) targets.push(target);
    }
    return targets.map((target) => target.replace(/^<|>$/g, ''));
}

function markdownAnchors(markdown) {
    const anchors = new Set();
    const counts = new Map();
    for (const [, heading] of withoutFences(markdown).matchAll(
        /^ {0,3}#{1,6}[ \t]+(.+)$/gm
    )) {
        const slug = heading
            .replace(/\s+#+\s*$/, '')
            .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
            .replace(/<[^>]*>/g, '')
            .toLowerCase()
            .replace(/[^\p{L}\p{N}\p{M}_\-\s]/gu, '')
            .trim()
            .replace(/\s/g, '-');
        const count = counts.get(slug) ?? 0;
        counts.set(slug, count + 1);
        anchors.add(count ? `${slug}-${count}` : slug);
    }
    return anchors;
}

export async function assertPackedDocLinks(packageRoot, packedPaths) {
    const root = await realpath(packageRoot);
    const shipped = new Set(packedPaths);
    for (const document of shipped) {
        if (!document.endsWith('.md')) continue;
        const sourcePath = resolve(root, document);
        assert(isWithin(root, sourcePath), `Doc escapes package: ${document}`);
        assert(
            isWithin(root, await realpath(sourcePath)),
            `Doc escapes package: ${document}`
        );
        const source = await readFile(sourcePath, 'utf8');
        for (const target of markdownTargets(source)) {
            assert(
                !/^[a-z]:[\\/]/i.test(target),
                `Absolute doc link in ${document}: ${target}`
            );
            if (/^(?!file:)[a-z][a-z\d+.-]*:/i.test(target)) continue;
            if (target.startsWith('//')) continue;
            const [location, rawFragment] = target.split('#', 2);
            const path = decodeURIComponent(location.split('?', 1)[0]);
            assert(
                !path.startsWith('/') &&
                    !path.includes('\\') &&
                    !/^[a-z]:/i.test(path),
                `Absolute doc link in ${document}: ${target}`
            );
            const destination = path
                ? posix.normalize(posix.join(posix.dirname(document), path))
                : document;
            assert(
                shipped.has(destination),
                `Unshipped doc link in ${document}: ${target}`
            );
            const destinationPath = resolve(root, destination);
            assert(
                isWithin(root, await realpath(destinationPath)),
                `Doc link escapes package in ${document}: ${target}`
            );
            assert(
                (await lstat(destinationPath)).isFile(),
                `Doc link is not a file in ${document}: ${target}`
            );
            if (rawFragment) {
                assert(
                    destination.endsWith('.md') &&
                        markdownAnchors(
                            await readFile(destinationPath, 'utf8')
                        ).has(decodeURIComponent(rawFragment)),
                    `Missing doc anchor in ${document}: ${target}`
                );
            }
        }
    }
}

function archiveFromSpec(spec, consumerRoot) {
    assert(
        spec?.startsWith('file:'),
        `SDK must resolve a file archive: ${spec}`
    );
    return spec.startsWith('file://')
        ? fileURLToPath(spec)
        : resolve(consumerRoot, spec.slice(5));
}

async function installedFiles(root, directory = root) {
    const files = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
        if (entry.name === 'node_modules' && entry.isDirectory()) continue;
        const path = join(directory, entry.name);
        assert(!entry.isSymbolicLink(), `Symlink in installed SDK: ${path}`);
        if (entry.isDirectory())
            files.push(...(await installedFiles(root, path)));
        else files.push(relative(root, path).split(sep).join('/'));
    }
    return files;
}

export async function assertInstalledArchive(
    consumerRoot,
    archivePath,
    packedMetadata
) {
    const consumer = await realpath(consumerRoot);
    const archive = await realpath(archivePath);
    const integrity = `sha512-${createHash('sha512')
        .update(await readFile(archive))
        .digest('base64')}`;
    assert.equal(packedMetadata.integrity, integrity, 'Packed archive changed');
    const lock = JSON.parse(
        await readFile(join(consumer, 'package-lock.json'), 'utf8')
    );
    const locked = lock.packages?.[sdkPath];
    assert(
        locked && !locked.link,
        'SDK must be an installed archive, not a link'
    );
    assert.equal(
        await realpath(archiveFromSpec(locked.resolved, consumer)),
        archive,
        'Lockfile resolved a different SDK archive'
    );
    assert.equal(locked.integrity, integrity, 'Lockfile SDK integrity changed');
    const installed = join(consumer, sdkPath);
    assert(
        (await lstat(installed)).isDirectory() &&
            (await realpath(installed)) === installed,
        'Installed SDK must be inside the clean consumer, without symlinks'
    );
    const metadata = JSON.parse(
        await readFile(join(installed, 'package.json'), 'utf8')
    );
    assert.equal(metadata.name, '@miniextensions/sdk');
    assert.equal(metadata.name, packedMetadata.name);
    assert.equal(metadata.version, packedMetadata.version);
    assert.deepEqual(
        (await installedFiles(installed)).sort(),
        packedMetadata.files.map(({ path }) => path).sort(),
        'Installed SDK file list differs from the packed archive'
    );
    for (const { path, size } of packedMetadata.files) {
        assert.equal(
            (await lstat(join(installed, path))).size,
            size,
            `Installed SDK file size differs: ${path}`
        );
    }
}

export async function assertBrowserInputs(metafile, consumerRoot) {
    const consumer = await realpath(consumerRoot);
    const installed = join(consumer, sdkPath);
    const dist = join(installed, 'dist');
    const nestedModules = join(installed, 'node_modules');
    const checkedPackages = new Set();
    let sdkInputs = 0;
    for (const input of Object.keys(metafile.inputs)) {
        const path = await realpath(resolve(consumer, input));
        assert(
            isWithin(consumer, path),
            `Browser build input escapes the clean consumer: ${input}`
        );
        if (!isWithin(installed, path)) continue;
        if (isWithin(nestedModules, path)) {
            // pnpm can place its installed dependencies beside the archive
            // payload. They are separate packages, never SDK dist inputs.
            const parts = relative(installed, path).split(sep);
            const start = parts.lastIndexOf('node_modules') + 1;
            const end = start + (parts[start]?.startsWith('@') ? 2 : 1);
            const invalidDependency = `Invalid nested browser dependency: ${input}`;
            assert(end < parts.length, invalidDependency);
            const packageRoot = join(installed, ...parts.slice(0, end));
            if (checkedPackages.has(packageRoot)) continue;
            const manifestPath = join(packageRoot, 'package.json');
            const manifestFile = await lstat(manifestPath).catch(() => null);
            assert(manifestFile?.isFile(), invalidDependency);
            const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
            assert(
                manifest.name === parts.slice(start, end).join('/') &&
                    manifest.name !== '@miniextensions/sdk' &&
                    typeof manifest.version === 'string' &&
                    manifest.version.length > 0,
                invalidDependency
            );
            checkedPackages.add(packageRoot);
            continue;
        }
        assert(
            isWithin(dist, path),
            `Browser build imported SDK source outside dist: ${input}`
        );
        sdkInputs++;
    }
    assert(
        sdkInputs > 0,
        'Browser build did not bundle the installed SDK dist'
    );
}

/** Check the independently loadable starter and its installed Rich Text assets. */
export async function assertBrowserRichTextAssets(main, editor, consumerRoot) {
    await assertBrowserInputs(editor, consumerRoot);
    const inputs = (metadata) =>
        Object.keys(metadata.inputs).map((path) => path.replaceAll('\\', '/'));
    const entryFor = (metadata, asset) =>
        Object.entries(metadata.outputs).find(([path]) =>
            path.replaceAll('\\', '/').endsWith('/' + asset)
        )?.[1].entryPoint;

    assert.equal(entryFor(main, 'main.js'), 'src/main.ts');
    assert.equal(
        entryFor(editor, 'rich-text-editor.js'),
        'src/richTextEditor.ts'
    );
    const isReact = (path) =>
        /(?:^|\/)node_modules\/(?:react|react-dom)\//.test(path);
    assert(
        !inputs(main).some(
            (path) => isReact(path) || path === 'src/richTextEditor.ts'
        ),
        'The main browser bundle must stay independent of the lazy React editor'
    );
    assert(
        inputs(editor).includes(
            'node_modules/@miniextensions/sdk/dist/esm/react/RichTextField.js'
        ) && inputs(editor).some(isReact),
        'The lazy editor must bundle the installed SDK editor and React'
    );

    assert(
        Object.values(editor.outputs).every((output) =>
            output.imports.every((entry) => !entry.external)
        ),
        'The lazy editor must not require external runtime modules'
    );
    const consumer = await realpath(consumerRoot);
    const require = createRequire(join(consumer, 'package.json'));
    for (const name of ['react', 'react-dom']) {
        const manifest = require.resolve(name + '/package.json');
        assert(
            isWithin(join(consumer, 'node_modules'), await realpath(manifest))
        );
        assert.equal(
            JSON.parse(await readFile(manifest, 'utf8')).version,
            '18.3.1'
        );
    }
    const publicCss = require.resolve(
        '@miniextensions/sdk/react/rich-text.css'
    );
    assert.equal(
        publicCss,
        join(consumer, sdkPath, 'dist/esm/react/rich-text.css')
    );
    assert.deepEqual(
        await readFile(join(consumer, '.generated/rich-text-editor.css')),
        await readFile(publicCss),
        'The built editor CSS must be the exact installed public stylesheet'
    );
}
