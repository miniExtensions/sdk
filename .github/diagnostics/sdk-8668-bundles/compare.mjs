import assert from 'node:assert/strict';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { arms, hash, readJson, readerHashes, recipes, regular, root } from './common.mjs';

const req=createRequire(import.meta.url);
const {PNG}=req(join(root,'tools/node_modules/playwright-core/lib/utilsBundle.js'));
const transport=join(root,'transport');
mkdirSync(transport);
const report={outcome:'incomplete',scope:'React 19 mobile fresh Search Gate only',previousDiagnostic:46539685522,files:{},regions:{},issues:[]};
function save(name,bytes) {
    assert(bytes.length > 0 && bytes.length < 4*1024*1024);
    writeFileSync(join(transport,name),bytes,{flag:'wx'});
    report.files[name]={bytes:bytes.length,sha256:hash(bytes)};
}
const prior=recipes.lanes.react19.outputs.searchGate;
const values={};
function compareRect(a,b,margin) {
    const x=Math.max(0,Math.floor(Math.min(a.x,b.x)-margin)),y=Math.max(0,Math.floor(Math.min(a.y,b.y)-margin));
    const right=Math.min(375,Math.ceil(Math.max(a.x+a.width,b.x+b.width)+margin));
    const bottom=Math.min(844,Math.ceil(Math.max(a.y+a.height,b.y+b.height)+margin));
    assert(right>x && bottom>y);
    return {x,y,width:right-x,height:bottom-y};
}
function crop(src,r) {
    const out=new PNG({width:r.width,height:r.height});
    PNG.bitblt(src,out,r.x,r.y,r.width,r.height,0,0);
    return out;
}
function diff(a,b,highlight) {
    assert.deepEqual([a.width,a.height],[b.width,b.height]);
    let different=0,left=a.width,right=-1,top=a.height,bottom=-1;
    for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
        const offset=4*(a.width*y+x);
        if(a.data.readUInt32BE(offset)===b.data.readUInt32BE(offset))continue;
        different++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
        if(highlight)highlight.data.writeUInt32BE(0xff007fff,offset);
    }
    return {pixels:a.width*a.height,different,bounds:different?{left,top,right,bottom}:null};
}
function requireState(state) {
    assert.equal(state.outcome,'passed');
    const s=state.before;
    for(const f of ['first','after','last'])assert.deepEqual(state[f],s);
    assert.deepEqual(s.viewport,[375,844,1]);
    assert.equal(s.text,'No records found matching your search. Please try a different value.');
    assert(s.describedBy.split(/\s+/).includes(s.errorId)&&s.errorId);
    assert.equal(s.label,'Other');assert.equal(s.value,'');assert.equal(s.invalid,'true');
    for(const key of ['focus','documentFocus','inputVisible','errorVisible','sameDialog','uniqueError'])assert.equal(s[key],true);
    return s;
}
try {
    for(const name of ['execution.json','browser.json'])save(name,regular(join(root,name)));
    for(const arm of arms){
        const dir=join(root,'results',arm);
        for(const file of ['full.png','state.json','search-gate.json','receipt.json']){
            const path=join(dir,file);
            if(existsSync(path)){
                assert(statSync(path).size < 4*1024*1024);
                save(arm+'-'+file,regular(path));
            }
        }
    }
    for(const arm of arms){
        const read=name=>readJson(join(transport,arm+'-'+name));
        const bytes=regular(join(transport,arm+'-full.png')),receipt=read('receipt.json');
        const img=PNG.sync.read(bytes),e=read('search-gate.json');
        assert.deepEqual([img.width,img.height],[375,844]);
        assert.equal(e.status,'passed');assert.deepEqual(e.pageErrors,[]);assert.deepEqual(e.unexpectedRequests,[]);
        assert.deepEqual(e.cleanup,{context:'closed',server:'closed',directory:'removed'});assert.deepEqual(receipt.cleanup.fixture,e.cleanup);
        assert.equal(receipt.cleanup.browser,'closed');assert.equal(receipt.cleanup.entryRemoved,true);
        assert.equal(receipt.outcome,'passed');assert.equal(receipt.arm,arm);assert.equal(receipt.kit,recipes.kit);
        assert.equal(receipt.originalHarnessSha256,recipes.cases.searchGate.scriptHash);
        assert.equal(receipt.reader,readerHashes[arm]);assert.equal(receipt.lock,recipes.lanes.react19.lock);
        assert.equal(receipt.build.inputSet,prior.inputSet);assert.equal(receipt.build.normalized,prior.normalized);
        assert.equal(receipt.fullSha256,hash(bytes));assert.deepEqual(receipt.browser,readJson(join(transport,'browser.json')));
        assert.equal(e.results.length,1);assert.equal(e.results[0].mobile,true);assert.equal(e.results[0].react,'19.2.0');
        values[arm]={img,state:requireState(read('state.json')),receipt};
    }
    const {baseline:a,candidate:b}=values;
    for(const field of ['harnessSha256','observerSha256','settings','browser','react','esbuild','playwright'])assert.deepEqual(a.receipt[field],b.receipt[field]);
    report.equalState=isDeepStrictEqual(a.state,b.state);
    const full={x:0,y:0,width:375,height:844};
    const regions={full,textbox:compareRect(a.state.textboxRect,b.state.textboxRect,4),error:compareRect(a.state.errorRect,b.state.errorRect,0)};
    for(const [name,r] of Object.entries(regions)){
        const x=crop(a.img,r),y=crop(b.img,r);
        const delta=name==='full'?new PNG({width:375,height:844,fill:true}):null;
        if(delta)delta.data.fill(0);
        report.regions[name]={rect:r,...diff(x,y,delta)};
        if(delta)save('pixel-diff.png',PNG.sync.write(delta));
        else {save('baseline-'+name+'.png',PNG.sync.write(x));save('candidate-'+name+'.png',PNG.sync.write(y));}
    }
    if(!report.equalState)report.issues.push('Settled state or geometry differs between arms');
    if(report.regions.full.different)report.issues.push('Full captures have unequal RGBA pixels');
    report.outcome=report.issues.length?'different':'matched';
} catch(error){report.issues.push(String(error.message).slice(0,300));}
finally{writeFileSync(join(transport,'comparison.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});}
console.log(report.outcome,JSON.stringify(report.regions),report.issues);
if(report.outcome!=='matched')process.exitCode=1;