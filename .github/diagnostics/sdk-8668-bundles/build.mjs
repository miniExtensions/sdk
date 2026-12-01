import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { createRequire, registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { arms, canonicalPath, directory, fingerprint, hash, lanes, payload, readJson, readerHashes, recipes, regular, root, slash, within } from './common.mjs';

const [arm, lane] = process.argv.slice(3);
assert(arms.includes(arm) && lanes.includes(lane));
assert.equal(process.version,'v24.22.3');
const require = createRequire(import.meta.url);
const consumer = join(root,'consumers',arm,lane);
const project = join(root,'source',arm);
const esbuild = require(join(root,'tools/node_modules/esbuild'));
assert.equal(esbuild.version,'0.25.10');
const lock = regular(join(consumer,'package-lock.json'));
assert.equal(hash(lock),recipes.lanes[lane].lock);
const version = lane === 'react18' ? '18.3.1' : '19.2.0';
const pkg = name => readJson(join(consumer,'node_modules',name,'package.json')).version;
assert.equal(pkg('react'),version);
assert.equal(pkg('react-dom'),version);
if (lane === 'react18') {
    assert.equal(pkg('react-signature-pad-wrapper'),'3.3.4');
    assert.equal(pkg('signature_pad'),'4.1.7');
}
const reader = join(project,'scripts/package-checks.mjs');
assert.equal(hash(regular(reader)),readerHashes[arm]);
const archive = (await import(pathToFileURL(reader))).createArchiveMemberReader({
    archivePath:join(consumer,'sdk.tgz'), expectedSha256:recipes.kit,
});
const tmp = join(root,'captures',arm,lane);
mkdirSync(tmp,{recursive:true});
mkdirSync(join(payload,'objects'),{recursive:true});
const generated = new Map();
const cached = new Map();
const captured = new Set();
let job;

const asData = code => 'data:text/javascript,'+encodeURIComponent(code);
const bridge = asData('export const build = options => globalThis.__sdkCapture8668.build(options); export const transform = (...args) => globalThis.__sdkCapture8668.transform(...args);');
const blocked = asData("export function createServer(){ throw Error('HTTP server prohibited in build-only diagnostic'); }");
registerHooks({resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(pathToFileURL(project).href+'/')) {
        if (specifier === 'esbuild') return {url:bridge,shortCircuit:true};
        if (specifier === 'node:http') return {url:blocked,shortCircuit:true};
        if (/playwright|puppeteer|chromium|selenium/i.test(specifier)) throw Error('Browser import prohibited');
    }
    return next(specifier,context);
}});

function prepareModule(r) {
    if (generated.has(r.fn)) return generated.get(r.fn);
    const source = regular(join(project,r.script));
    assert.equal(hash(source),r.scriptHash);
    const text = source.toString('utf8');
    const p = r.projection;
    let prefix = text.slice(0,p.end);
    // The locked React 18 consumer already contains both exact Signature reference packages.
    if (p.preinstalledSignature) {
        const [start,end] = p.preinstalledSignature;
        const original = prefix.slice(start,end);
        assert(original.includes('react-signature-pad-wrapper@3.3.4') && original.includes('signature_pad@4.1.7'));
        prefix = prefix.slice(0,start)+prefix.slice(end);
    }
    // Only the authenticated historical entry-generation prefix is executable.
    // No interaction, navigation, server creation, or browser launch follows the build.
    const ending = p.mode === 'css'
        ? 'return globalThis.__sdkCapture8668.finalStyle(css, styleEntry, styleBuild.outputFiles[0].contents);'
        : 'return await build('+text.slice(...p.options)+');';
    const file = join(project,'scripts','8668-buildonly-'+lane+'-'+r.fn+'.mjs');
    writeFileSync(file,prefix+ending+'\n} finally {} }\n',{flag:'wx'});
    const value = import(pathToFileURL(file));
    generated.set(r.fn,value);
    return value;
}

function facts(options, result, r) {
    assert.equal(resolve(options.absWorkingDir),consumer);
    assert.equal(options.entryPoints.length,1);
    const entry = within(consumer,options.entryPoints[0]);
    const label = entry.split('/')[0];
    assert.equal(label.slice(0,-6),r.prefix);
    assert.match(label.slice(-6),/^[A-Za-z0-9]{6}$/);
    assert.equal(canonicalPath(entry,label),r.entry);
    const canon = {...options,absWorkingDir:'.',entryPoints:[r.entry]};
    if (canon.outfile) canon.outfile=canonicalPath(within(consumer,canon.outfile),label);
    assert.deepEqual(canon,r.options);
    const inputs = [];
    for (const name of Object.keys(result.metafile.inputs)) {
        const path = resolve(consumer,name);
        assert.equal(within(consumer,path),name);
        let digest = name.startsWith('node_modules/') ? cached.get(name) : undefined;
        if (!digest) {
            const bytes = regular(path);
            digest = hash(bytes);
            const sdk = 'node_modules/@miniextensions/sdk/';
            if (name.startsWith(sdk)) assert.equal(digest,hash(archive('package/'+name.slice(sdk.length))),name);
            if (name.startsWith('node_modules/')) cached.set(name,digest);
        }
        inputs.push([name,digest]);
    }
    // Normalize only the generated entry name and these exact six installation-root imports.
    const stable = inputs.map(([name,digest]) => {
        const path = canonicalPath(name,label);
        if (path === '@fixture/styles.css') {
            const ordered = ['datetime','text','complete-readonly-text','button','html-description','field-presentation'];
            const expected = ordered.map(n=>"@import '"+slash(join(consumer,'node_modules/@miniextensions/sdk/dist/esm/react',n+'.css'))+"';").join('\n');
            assert.equal(regular(join(consumer,name)).toString(),expected);
            digest = 'six-verified-sdk-css-imports';
        }
        return [path,digest];
    }).sort((a,b)=>Buffer.compare(Buffer.from(a[0]),Buffer.from(b[0])));
    return {entry,label,nonce:null,options:canon,consumerRoot:consumer,inputs,inputSet:fingerprint(stable)};
}

function save(id, raw, meta) {
    assert(!captured.has(id),'Duplicate output: '+id);
    const r=recipes.cases[id], digest=hash(raw), ext=id.endsWith('-style')?'css':'js';
    const admitted=recipes.lanes[lane].outputs[id];
    assert.equal(meta.inputs.length,admitted.inputCount,'Unadmitted input count: '+id);
    assert.equal(meta.inputSet,admitted.inputSet,'Unadmitted input graph: '+id);
    const object='objects/'+digest+'.'+ext;
    if (existsSync(join(payload,object))) assert(regular(join(payload,object)).equals(raw));
    else writeFileSync(join(payload,object),raw,{flag:'wx'});
    assert(existsSync(join(consumer,meta.entry)),'Capture must precede cleanup');
    const desc={id,arm,lane,react:version,object,sha256:digest,bytes:raw.length,script:r.script,sourceSha256:r.scriptHash,sourceBlob:r.blob,fn:r.fn,reader:readerHashes[arm],...meta};
    writeFileSync(join(tmp,id+'.json'),JSON.stringify(desc),{flag:'wx'});
    captured.add(id);
}

globalThis.__sdkCapture8668 = {
    transform: esbuild.transform,
    async build(options) {
        const result=await esbuild.build(options);
        const css=options.entryPoints[0].endsWith('.css');
        const r=recipes.cases[css ? job+'-style' : job];
        const meta=facts(options,result,r);
        if (css) {
            assert(!this.style);
            this.style={meta,bytes:Buffer.from(result.outputFiles[0].contents)};
        } else {
            const js=result.outputFiles.length===1 ? result.outputFiles[0] : result.outputFiles.find(x=>x.path.endsWith('.js'));
            assert(js);
            save(job,Buffer.from(js.contents),meta);
        }
        return result;
    },
    finalStyle(bytes,entry,intermediate) {
        const state=this.style;
        assert(state && state.bytes.equals(Buffer.from(intermediate)));
        assert.equal(within(consumer,entry),state.meta.entry);
        assert(Buffer.from(bytes).subarray(0,intermediate.length).equals(state.bytes));
        assert.equal(bytes.length-intermediate.length,197);
        save(job+'-style',Buffer.from(bytes),{...state.meta,intermediateSha256:hash(intermediate),fixtureTailBytes:197});
        this.style=null;
    },
};

function argsFor(id,r) {
    if (r.fn==='prepareCalendarBrowser') return [consumer,archive,id==='calendar-grid'?'grid':'complete'];
    if (r.fn==='prepareDocumentThumbnailBrowser') return [consumer,id.endsWith('-esm')?'esm':'cjs',id.startsWith('createdTime')?'createdTime':'lastModifiedTime'];
    if (r.fn==='prepareCreatedTimeBrowser') return [consumer,id];
    if (r.fn==='prepareCompleteDateBrowser') return [consumer];
    return [{consumer,evidence:{},output:tmp,format:id.endsWith('CommonJS')||id==='signaturecjs'?'cjs':'esm',control:id.startsWith('addressField')?'natural':'complete',reference:lane==='react18'}];
}
try {
    for (const [id,r] of Object.entries(recipes.cases)) {
        if (id.endsWith('-style')) continue; // Saved by the same field's final-CSS callback.
        job=id;
        const module=await prepareModule(r);
        await module[r.fn](...argsFor(id,r));
        assert(captured.has(id),'Historical builder did not emit '+id);
        const meta=readJson(join(tmp,id+'.json'));
        const path=join(consumer,meta.label);
        assert.equal(dirname(path),consumer);
        assert.equal(basename(path).slice(0,-6),r.prefix);
        rmSync(path,{recursive:true});
    }
    assert.deepEqual([...captured].sort(),Object.keys(recipes.cases).sort());
    assert.equal(readdirSync(tmp).length,30);
    assert.equal(hash(regular(join(consumer,'package-lock.json'))),recipes.lanes[lane].lock);
    console.log(arm,lane,'captured 28 JS and two final CSS outputs');
} finally {
    await esbuild.stop();
}
