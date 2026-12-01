import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { canonicalPath, directory, fingerprint, hash, normalizedBytes, readJson, readerHashes, recipes, regular, root, slash } from './common.mjs';

const arm=process.argv[3];
assert(['baseline','candidate'].includes(arm));
const req=createRequire(import.meta.url), consumer=join(root,'consumers',arm,'react19');
const source=join(root,'source',arm,'scripts'), out=join(root,'results',arm);
mkdirSync(out,{recursive:true});
const browserInfo=readJson(join(root,'browser.json')), reader=join(source,'package-checks.mjs');
const spec=recipes.cases.searchGate, expected=recipes.lanes.react19.outputs.searchGate;
const es=req(join(root,'tools/node_modules/esbuild'));
const pw=req(join(root,'tools/node_modules/playwright-core'));
assert.equal(req(join(root,'tools/node_modules/playwright-core/package.json')).version,'1.64.0');
assert.equal(es.version,'0.25.10');
assert.equal(process.version,'v24.22.3');
assert.equal(hash(regular(join(consumer,'package-lock.json'))),recipes.lanes.react19.lock);
assert.equal(req(join(consumer,'node_modules/react/package.json')).version,'19.2.0');
assert.equal(req(join(consumer,'node_modules/react-dom/package.json')).version,'19.2.0');
assert.equal(hash(regular(reader)),readerHashes[arm]);
assert.equal(hash(regular(browserInfo.path)),browserInfo.sha256);
const archive=(await import(pathToFileURL(reader))).createArchiveMemberReader({
    archivePath:join(consumer,'sdk.tgz'),expectedSha256:recipes.kit
});
const original=regular(join(source,'search-gate-browser-checks.mjs'));
assert.equal(hash(original),spec.scriptHash);
let harness=original.toString();
function replaceOnce(before,after) {
    assert.equal(harness.split(before).length,2,before);
    harness=harness.replace(before,()=>after);
}
replaceOnce("import { join, resolve } from 'node:path';","import { join, resolve, sep } from 'node:path';");
replaceOnce("startsWith(installed + '/')","startsWith(installed + sep)");
replaceOnce('for (const mobile of [false, true])','for (const mobile of [true])');
const shot = name => "            await page.screenshot({\n                path: join(\n                    output,\n                    "+String.fromCharCode(96)+name+String.fromCharCode(96)+"\n                ),\n            });";
replaceOnce(shot("search-gate-retry-focus-"+"$"+"{mobile ? 'mobile' : 'wide'}.png"),'');
replaceOnce(shot("search-gate-"+"$"+"{mobile ? 'mobile' : 'wide'}.png"),
    "            await globalThis.__sdk8668Capture(page,dialog,join(output,'full.png'),join(output,'state.json'));");
const target=join(source,'focused-search-gate.mjs');
writeFileSync(target,harness,{flag:'wx'});
const bridge='data:text/javascript,'+encodeURIComponent('export const build = options => globalThis.__sdk8668Build(options);');
registerHooks({resolve(id,c,next){if(c.parentURL===pathToFileURL(target).href && id==='esbuild')return{url:bridge,shortCircuit:true};return next(id,c);}});
const {captureSettled}=await import('./settled.mjs');
let builds=0,captures=0,label;
globalThis.__sdk8668Capture=(...args)=>{assert.equal(++captures,1);return captureSettled(...args);};
const evidence={}, proof={arm,kit:recipes.kit,reader:readerHashes[arm],originalHarnessSha256:spec.scriptHash,
    harnessSha256:hash(Buffer.from(harness)),observerSha256:hash(regular(join(directory,'settled.mjs'))),
    react:'19.2.0',lock:recipes.lanes.react19.lock,browser:browserInfo,playwright:'1.64.0',esbuild:es.version,
    settings:{headless:true,chromiumSandbox:true,width:375,height:844,dpr:1,serviceWorkers:'block',caret:'initial'},
    cleanup:{},outcome:'incomplete'};
globalThis.__sdk8668Build=async options=>{
    assert.equal(++builds,1);
    assert.equal(resolve(options.absWorkingDir),consumer);
    const entry=slash(relative(consumer,options.entryPoints[0]));label=entry.split('/')[0];
    assert.match(label,/^\.search-gate-browser-[A-Za-z0-9]{6}$/);
    assert.equal(canonicalPath(entry,label),spec.entry);
    assert.deepEqual({...options,absWorkingDir:'.',entryPoints:options.entryPoints.map(x=>canonicalPath(slash(relative(consumer,x)),label))},spec.options);
    const r=await es.build(options), names=new Set(Object.keys(r.metafile.inputs)), graph=[];
    for(const name of names){
        assert(!name.startsWith('/')&&!name.includes('\\')&&!name.split('/').includes('..'));
        const digest=hash(regular(join(consumer,name))), prefix='node_modules/@miniextensions/sdk/';
        if(name.startsWith(prefix))assert.equal(digest,hash(archive('package/'+name.slice(prefix.length))));
        graph.push([canonicalPath(name,label),digest]);
    }
    graph.sort((a,b)=>Buffer.compare(Buffer.from(a[0]),Buffer.from(b[0])));
    assert.equal(names.size,expected.inputCount);assert.equal(fingerprint(graph),expected.inputSet);
    assert.equal(r.outputFiles.length,1);
    const raw=Buffer.from(r.outputFiles[0].contents);
    assert.equal(raw.length,expected.bytes);
    const {result,offsets}=normalizedBytes(raw,{label,entry,nonce:null},names);
    assert.equal(hash(result),expected.normalized);
    proof.build={raw:hash(raw),normalized:hash(result),label,offsets,bytes:raw.length,inputs:names.size,inputSet:fingerprint(graph)};
    return r;
};
let browser;
try {
    const helper=await import(pathToFileURL(target));
    browser=await pw.chromium.launch({executablePath:browserInfo.path,headless:true,chromiumSandbox:true,timeout:20000});
    assert.equal(browser.version(),browserInfo.version);
    await helper.checkSearchGateBrowser({browser,consumer,evidence,output:out});
    assert.equal(builds,1);assert.equal(captures,1);
    assert.equal(evidence.results.length,1);assert.equal(evidence.results[0].mobile,true);
    assert.equal(evidence.results[0].react,'19.2.0');assert.equal(evidence.bundleSha256,proof.build.raw);
    const earlier=readJson(join(root,'admitted',arm+'-react19.json'));
    assert.equal(earlier.package.sha256,recipes.kit);assert.equal(earlier.reactVersion,'19.2.0');
    assert.equal(earlier.chromium,'158.0.8127.36');assert.equal(earlier.fixtureManifestSha256,recipes.fixture);
    assert.equal(evidence.hostSha256,earlier.searchGate.hostSha256);
    assert.equal(evidence.cssSha256,earlier.searchGate.cssSha256);
    assert.equal(evidence.cssSha256,hash(archive('package/dist/esm/react/search-gate.css')));
    const state=readJson(join(out,'state.json'));assert.equal(state.outcome,'passed');
    proof.fullSha256=hash(regular(join(out,'full.png')));
    assert.deepEqual(evidence.unexpectedRequests,[]);assert.deepEqual(evidence.pageErrors,[]);
    assert.deepEqual(evidence.cleanup,{context:'closed',server:'closed',directory:'removed'});
    assert.equal(browser.contexts().length,0);assert(!existsSync(join(consumer,label)));
    proof.outcome='passed';
} finally {
    try {
        if(browser){await browser.close();assert(!browser.isConnected());proof.cleanup.browser='closed';}
    } finally {
        await es.stop();proof.cleanup.fixture=evidence.cleanup;proof.cleanup.entryRemoved=label?!existsSync(join(consumer,label)):null;
        writeFileSync(join(out,'receipt.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
    }
}