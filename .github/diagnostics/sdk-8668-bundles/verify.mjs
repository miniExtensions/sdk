import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { arms, canonicalPath, directory, fingerprint, hash, lanes, normalizedBytes, payload, readJson, readerHashes, recipes, regular, root } from './common.mjs';

const execution=readJson(join(root,'execution.json'));
const manifest={schema:1,diagnostic:'browser-free emitted bundles',execution,
    producer:recipes.source,kit:recipes.kit,proofManifest:recipes.fixture,
    recipesSha256:hash(regular(join(directory,'recipes.json'))),
    locks:Object.fromEntries(lanes.map(l=>[l,recipes.lanes[l].lock])),
    inputs:{},inputSets:{},outputs:{},comparisons:[],outcome:'incomplete',
    visual:'Original Ubuntu mobile comparison remains open',originalParity:'failed'};
const ids=Object.keys(recipes.cases).sort();
assert.equal(ids.length,30);
assert.equal(ids.filter(id=>id.endsWith('-style')).length,2);
const objects=new Set();
const previous={};
for (const lane of lanes) {
    previous[lane]={};
    for (const arm of ['reference',...arms]) {
        const bytes=regular(join(root,'admitted',arm+'-'+lane+'.json')),receipt=JSON.parse(bytes);
        assert.equal(receipt.package.sha256,recipes.kit);
        assert.equal(receipt.fixtureManifestSha256,recipes.fixture);
        assert.equal(receipt.reactVersion,lane==='react18'?'18.3.1':'19.2.0');
        previous[lane][arm]=receipt;
        (manifest.previousReceipts??={})[arm+'/'+lane]=hash(bytes);
    }
}
function readSlot(arm,lane,id) {
    const data=readJson(join(root,'captures',arm,lane,id+'.json')),r=recipes.cases[id];
    assert.deepEqual([data.arm,data.lane,data.id],[arm,lane,id]);
    assert.deepEqual([data.script,data.sourceBlob,data.sourceSha256,data.fn],[r.script,r.blob,r.scriptHash,r.fn]);
    assert.equal(data.react,lane==='react18'?'18.3.1':'19.2.0');
    assert.equal(data.reader,readerHashes[arm]);
    assert.deepEqual(data.options,r.options);
    assert.equal(data.consumerRoot,join(root,'consumers',arm,lane));
    assert.match(data.label,/^\.[a-z0-9-]+-[A-Za-z0-9]{6}$/);
    assert.equal(data.label.slice(0,-6),r.prefix);
    assert.equal(canonicalPath(data.entry,data.label),r.entry);
    assert.equal(data.nonce,null);
    assert.match(data.sha256,/^[a-f0-9]{64}$/);
    const ext=id.endsWith('-style')?'css':'js';
    assert.equal(data.object,'objects/'+data.sha256+'.'+ext);
    const raw=regular(join(payload,data.object));
    assert.equal(hash(raw),data.sha256);
    assert.equal(raw.length,data.bytes);
    assert(raw.length>0 && raw.length<32*1024*1024);
    const expected=recipes.lanes[lane].outputs[id];
    const names=new Set(),canonical=[];
    const inputKeys=[];
    for (const [name,sha] of data.inputs) {
        assert.match(sha,/^[0-9a-f]{64}$/);
        assert(!name.startsWith('/') && !name.includes('\\') && !name.split('/').includes('..'));
        assert(!names.has(name));
        names.add(name);
        const path=canonicalPath(name,data.label);
        let stable=sha;
        if(path==='@fixture/styles.css') {
            const ordered=['datetime','text','complete-readonly-text','button','html-description','field-presentation'];
            const css=ordered.map(n=>"@import '"+data.consumerRoot.replaceAll('\\','/')+'/node_modules/@miniextensions/sdk/dist/esm/react/'+n+".css';").join('\n');
            assert.equal(hash(css),sha);
            stable='six-verified-sdk-css-imports';
        }
        canonical.push([path,stable]);
        const key=fingerprint([name,sha]);
        manifest.inputs[key]=[name,sha];
        inputKeys.push(key);
    }
    canonical.sort((a,b)=>Buffer.compare(Buffer.from(a[0]),Buffer.from(b[0])));
    assert.equal(fingerprint(canonical),data.inputSet);
    assert(names.has(data.entry));
    inputKeys.sort();
    const inputList=fingerprint(inputKeys);
    manifest.inputSets[inputList]=inputKeys;
    const {inputs,...rest}=data;
    manifest.outputs[arm+'/'+lane+'/'+id]={...rest,inputList};
    objects.add(data.object);
    return {raw,data,names,expected};
}
function compare(a,b) {
    assert.notEqual(a.data.label,b.data.label,'Expected distinct generated directories');
    const x=normalizedBytes(a.raw,a.data,a.names),y=normalizedBytes(b.raw,b.data,b.names);
    assert.deepEqual(x.offsets,y.offsets);
    assert(x.result.equals(y.result),'Content differs outside the permitted labels');
    return {normalizedSha256:hash(x.result),offsets:x.offsets};
}
function verifyCase(lane,id,a,b) {
    const {expected}=a;
    for (const item of [a,b]) {
        assert.equal(item.data.inputSet,expected.inputSet,'Input graph differs: '+id);
        assert.equal(item.names.size,expected.inputCount);
        assert.equal(item.raw.length,expected.bytes);
        if(id.endsWith('-style')) {
            assert.equal(item.data.fixtureTailBytes,197);
            assert.equal(hash(item.raw.subarray(0,-197)),item.data.intermediateSha256);
        }
    }
    const checked=compare(a,b);
    assert.equal(checked.normalizedSha256,expected.normalized,'Unexpected normalized Windows reference: '+id);
    const css=id.endsWith('-style'), token=css?'font:16px system-ui':'= 0;';
    const start=b.raw.indexOf(token);
    assert(start>=0);
    const offset=start+(css?6:2);
    const mutation=Buffer.from(b.raw);
    mutation[offset]++;
    const changedHash=hash(mutation);
    assert.notEqual(changedHash,b.data.sha256);
    // Recompute the raw checksum deliberately: the actual byte comparison must still reject the change.
    assert.throws(()=>compare(a,{...b,raw:mutation,data:{...b.data,sha256:changedHash}}),/Content differs outside the permitted labels/);
    const earlier=Object.fromEntries(['reference',...arms].map(arm=>[arm,
        recipes.cases[id].receiptPath.reduce((obj,k)=>obj[k],previous[lane][arm])]));
    assert(Object.values(earlier).every(d=>/^[a-f0-9]{64}$/.test(d)));
    assert.equal(new Set(Object.values(earlier)).size,3);
    return {lane,id,...checked,earlierRaw:earlier,negative:{offset,changedHash,rejected:true}};
}

// Admit physical objects before testing cross-platform equivalence; retain an honest failing
// manifest on unexplained byte drift. Never turn a failure into a passed diagnostic.
let failure;
try {
    for(const lane of lanes) {
        for(const arm of arms) assert.deepEqual(readdirSync(join(root,'captures',arm,lane)).sort(),ids.map(x=>x+'.json').sort());
        for(const id of ids) {
            const a=readSlot('baseline',lane,id),b=readSlot('candidate',lane,id);
            try {manifest.comparisons.push(verifyCase(lane,id,a,b));}
            catch(error) {failure??=error;manifest.comparisons.push({lane,id,failed:true,reason:String(error.message).slice(0,240)});}
        }
    }
    assert.equal(Object.keys(manifest.outputs).length,120);
    assert.equal(objects.size,120);
    assert.deepEqual(readdirSync(join(payload,'objects')).sort(),[...objects].map(x=>x.slice(8)).sort());
    if (failure) throw failure;
    assert.equal(manifest.comparisons.length,60);
    manifest.outcome='passed';
} catch(error) {failure??=error;manifest.outcome='failed';}
mkdirSync(payload,{recursive:true});
writeFileSync(join(payload,'manifest.json'),JSON.stringify(manifest)+'\n',{flag:'wx'});
console.log(manifest.outcome,Object.keys(manifest.outputs).length,'emissions;',manifest.comparisons.length,'comparisons');
if(failure) throw failure;
