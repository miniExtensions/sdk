import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const directory = dirname(fileURLToPath(import.meta.url));
export const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
export const recipes = readJson(join(directory, 'recipes.json'));
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const fingerprint = value => hash(JSON.stringify(value));
export const arms = ['baseline', 'candidate'];
export const lanes = ['react18', 'react19'];
export const readerHashes = {
    baseline: 'c59ba14ae12a0ad69bbe7b6a72079e57b365f4197b6d4e236c0df189a625680b',
    candidate:'04c62e80a52c70d364664d2b54cb32fa319f01257669b4345e2ccd93a62e477d',
};
export const root = resolve(process.argv[2]);
export const payload = join(root, 'payload');
export const slash = path => path.split(sep).join('/');
export const regular = path => {
    assert(lstatSync(path).isFile() && resolve(path) === realpathSync(path), 'Expected an owned regular file: '+path);
    return readFileSync(path);
};
export function within(base, path) {
    const rel = relative(base, path);
    assert(rel && !rel.startsWith('..'+sep) && rel !== '..' && resolve(base, rel) === resolve(path));
    return slash(rel);
}
export function canonicalPath(path, label) {
    return path.startsWith(label+'/') ? '@fixture/'+path.slice(label.length+1) : path;
}
export function normalizedBytes(bytes, metadata, inputNames) {
    const { entry, label } = metadata;
    assert.match(label, /^\.[a-z0-9-]+-[a-zA-Z0-9]{6}$/);
    assert(entry.startsWith(label+'/'));
    assert.equal(metadata.nonce, null);
    const prefix = Buffer.from(label+'/');
    const result = Buffer.from(bytes);
    const offsets = [];
    for (let index = bytes.indexOf(prefix); index >= 0; index = bytes.indexOf(prefix, index+prefix.length)) {
        const pos = index+prefix.length-7;
        const start = bytes.lastIndexOf(10, pos)+1;
        const end = bytes.indexOf(10, pos);
        const line = bytes.subarray(start, end === -1 ? bytes.length : end).toString('utf8').trim();
        const file = line.startsWith('// ') ? line.slice(3) :
            line.startsWith('/* ') && line.endsWith(' */') ? line.slice(3,-3) : null;
        const labelLine = file?.startsWith(label+'/') && inputNames.has(file);
        const moduleKey = entry.endsWith('/host.cjs') && line === '"'+entry+'"() {';
        assert(labelLine || moduleKey, 'Generated label at an unexpected site in '+entry);
        result.write('000000', pos, 'ascii');
        offsets.push(pos);
    }
    assert(offsets.length > 0, 'No generated source label in '+entry);
    return { result, offsets };
}
