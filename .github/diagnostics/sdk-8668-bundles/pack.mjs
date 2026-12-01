import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, mkdirSync, readdirSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createGunzip } from 'node:zlib';
import { arms, hash, lanes, payload, recipes, regular, root } from './common.mjs';

const manifest=regular(join(payload,'manifest.json'));
assert(manifest.length<24*1024*1024);
const m=JSON.parse(manifest),expected=new Map([['manifest.json',[manifest.length,hash(manifest)]]]);
assert(['passed','failed'].includes(m.outcome));
assert.equal(m.producer,recipes.source);
assert.equal(m.kit,recipes.kit);
assert.equal(Object.keys(m.outputs).length,120);
let total=0;
for(const arm of arms) for(const lane of lanes) for(const id of Object.keys(recipes.cases)) {
    const o=m.outputs[arm+'/'+lane+'/'+id];
    assert.match(o.sha256,/^[a-f0-9]{64}$/);
    assert.equal(o.object,'objects/'+o.sha256+(id.endsWith('-style')?'.css':'.js'));
    const bytes=regular(join(payload,o.object));
    assert(bytes.length===o.bytes && bytes.length>0 && bytes.length<=32*1024*1024);
    assert.equal(hash(bytes),o.sha256);
    assert(!expected.has(o.object),'Unexpected duplicate object');
    expected.set(o.object,[bytes.length,o.sha256]);
    total+=o.bytes;
}
assert(total<2*1024**3);
assert.deepEqual(readdirSync(payload).sort(),['manifest.json','objects']);
assert.deepEqual(readdirSync(join(payload,'objects')).sort(),[...expected.keys()].filter(x=>x.startsWith('objects/')).map(x=>x.slice(8)).sort());
const transport=join(root,'transport');
mkdirSync(transport);
const temp=join(transport,'unverified.gz'),dst=join(transport,'sdk-8668-bundles.tar.gz');
execFileSync('tar',['--format=ustar','-czf',temp,'-C',payload,'manifest.json','objects']);
assert(statSync(temp).size<=400*1024**2,'Transport exceeds the reviewed limit');

const stream=createReadStream(temp),gunzip=createGunzip(),zipHash=createHash('sha256');
stream.on('data',b=>zipHash.update(b));
stream.on('error',e=>gunzip.destroy(e));
stream.pipe(gunzip);
const header=Buffer.alloc(512),seen=new Set();
let have=0,left=0,padding=0,member,digest,ended=false;
for await(const chunk of gunzip) {
    let pos=0;
    while(pos<chunk.length) {
        if(left) {
            const count=Math.min(left,chunk.length-pos);
            digest.update(chunk.subarray(pos,pos+count));pos+=count;left-=count;
            if(!left){assert.equal(digest.digest('hex'),expected.get(member)[1]);seen.add(member);}
            continue;
        }
        if(padding) { const n=Math.min(padding,chunk.length-pos);pos+=n;padding-=n;continue; }
        const n=Math.min(512-have,chunk.length-pos);
        chunk.copy(header,have,pos,pos+n);have+=n;pos+=n;
        if(have!==512)continue;
        have=0;
        if(header.every(x=>x===0)){ended=true;continue;}
        assert(!ended);
        const field=(a,b)=>header.subarray(a,b).toString('utf8').replace(/\0.*$/s,'');
        member=field(0,100);
        const size=Number.parseInt(field(124,136).trim(),8);
        if(header[156]===53){assert.equal(member.replace(/\/$/,''),'objects');assert.equal(size,0);continue;}
        assert([0,48].includes(header[156]));
        assert(expected.has(member)&&!seen.has(member));
        assert.equal(size,expected.get(member)[0]);
        digest=createHash('sha256');left=size;padding=(512-size%512)%512;
    }
}
assert(ended&&!have&&!left&&!padding);
assert.deepEqual([...seen].sort(),[...expected.keys()].sort());
renameSync(temp,dst);
console.log(JSON.stringify({outcome:m.outcome,members:seen.size,rawBytes:total,archiveBytes:statSync(dst).size,sha256:zipHash.digest('hex'),manifestSha256:hash(manifest)}));
