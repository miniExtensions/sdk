import { runAgeQualifiedConsumerInstall } from './age-qualified-consumer-install.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import {
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

export const csvExportTypedConsumer = String.raw`
import {createElement} from 'react';
import {createCSVExportController,projectCSVExport,serializeCSVExportDocument,type CSVExportInput,type CSVExportDocument} from '@miniextensions/sdk/portals';
import {CSVExportButton,type CSVExportLabels} from '@miniextensions/sdk/react';
const input:CSVExportInput={admission:{cohort:'portal-grid',allowed:true,borrowedRecords:false},columns:[{key:'Name',title:'Name'}],rows:[{status:'loaded',viewType:'list',fields:[{field:{id:'name',name:'Name',config:{type:'singleLineText'}},value:'Owned synthetic value'}]}]};
const labels:CSVExportLabels={download:'Download',warning:'Displayed records only',continue:'Continue',cancel:'Cancel',help:'Help',pending:'Preparing',errors:{denied:'Denied',failed:'Failed',loading:'Loading',schema:'Schema',unexpected:'Unexpected'}};
createElement(CSVExportButton,{request:{input,filename:'Exact filename'},labels});
const controller=createCSVExportController({readCurrent:()=>({input,filename:'Exact filename'})});void controller;
const projected=projectCSVExport(input);if(projected.status==='ready'){const document:CSVExportDocument=projected.document;const text:Promise<string>=serializeCSVExportDocument(document);void text;}
// @ts-expect-error synchronous formatting only
const asyncInput:CSVExportInput={...input,formatField:async()=>''};void asyncInput;
// @ts-expect-error admission is explicit, not an SDK client or fetch capability
const implicitInput:CSVExportInput={columns:[],rows:[]};void implicitInput;
// @ts-expect-error a native renderer/whole serializer cannot replace the complete SDK control
createElement(CSVExportButton,{request:{input,filename:'Exact'},labels,serializeNative:async()=>''});
`;

export const csvExportRuntimeConsumer = String.raw`
import assert from 'node:assert/strict';import{createRequire}from'node:module';import React,{createElement as h,act}from'react';import{renderToString}from'react-dom/server';
const require=createRequire(import.meta.url),format=process.argv[2];
assert.equal(typeof globalThis.document,'undefined');
const api=format==='esm'?await import('@miniextensions/sdk/portals'):require('@miniextensions/sdk/portals');
const ui=format==='esm'?await import('@miniextensions/sdk/react'):require('@miniextensions/sdk/react');
const formulas=format==='esm'?await import('@miniextensions/sdk/formulas'):require('@miniextensions/sdk/formulas');
const labels={download:'Download',warning:'Current displayed records',continue:'Continue',cancel:'Cancel',help:'Help',pending:'Preparing',errors:{denied:'Denied',failed:'Failed',loading:'Loading',schema:'Schema',unexpected:'Unexpected'}};
const makeInput=(count,text='Original')=>({admission:{cohort:'portal-grid',allowed:true,borrowedRecords:false},columns:[{key:'__proto__',title:'=Header'}],rows:Array.from({length:count},()=>({status:'loaded',viewType:'list',fields:[{field:{id:'name',name:'__proto__',config:{type:'singleLineText'}},value:text}]}))});
const projected=api.projectCSVExport(makeInput(1,'-42'));assert.equal(projected.status,'ready');assert.equal(await api.serializeCSVExportDocument(projected.document),"'=Header\n'-42\n");
assert.equal(await api.serializeCSVExportDocument({columns:[{key:'number',title:'Number'}],rows:[[{readableValue:'-42',rawWasNumber:true}]]}),'Number\n-42\n');
assert.equal(
    await api.serializeCSVExportDocument({
        columns: [{ key: 'zone', title: 'Zone\rLabel' }],
        rows: [[{ readableValue: 'North\rWest', rawWasNumber: false }]],
    }),
    '"Zone\rLabel"\n"North\rWest"\n'
);
let resources=0,resolveClick;const clicked=new Promise(resolve=>{resolveClick=resolve;});const texts=[],filenames=[],revoked=[];
const platform={createBlob(text){resources++;texts.push(text);return{};},createObjectURL(){return'blob:synthetic';},revokeObjectURL(url){revoked.push(url);},createAnchor(){let filename;return{setAttribute(key,value){if(key==='download')filename=value;},click(){filenames.push(filename);resolveClick();}};}};
let props={request:{input:makeInput(100),filename:'Old filename',platform},labels};const element=()=>h(React.StrictMode,null,h(ui.CSVExportButton,props));
const markup=renderToString(element());assert(markup.includes('Download'));assert(!markup.includes('<dialog'));assert.equal(resources,0);
const {Window}=require(process.argv[3]);const window=new Window({settings:{disableCSSFileLoading:true,disableJavaScriptFileLoading:true,disableIframePageLoading:true}});
const globals={window,document:window.document,navigator:window.navigator,HTMLElement:window.HTMLElement,HTMLDialogElement:window.HTMLDialogElement,IS_REACT_ACT_ENVIRONMENT:true};const originals=Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);for(const[key,value]of Object.entries(globals))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
const errors=[],recoverable=[];const oldError=console.error;console.error=(...args)=>errors.push(args.map(String).join(' '));
let root, confirmationResources, rollupDownload, peopleRollupDownload, formulaLinksDownload, formulaCollectionsDownload, richTextDownload;

const Papa = createRequire(require.resolve('@miniextensions/sdk/portals'))('papaparse');
const parseRows = (text) => {
    const parsed = Papa.parse(text, { delimiter: ',', skipEmptyLines: true });
    assert.deepEqual(parsed.errors, []);
    return parsed.data;
};

async function clickMountedCSV(container, trigger, input, filename) {
    const before = { resources, texts: texts.length, filenames: filenames.length, revoked: revoked.length };
    const createdUrls = [];
    let settle, timer, outcome;
    const settled = new Promise((resolve) => { settle = resolve; });
    props = {
        ...props,
        request: {
            input,
            filename,
            platform: {
                ...platform,
                createObjectURL(blob) {
                    const url = platform.createObjectURL(blob);
                    createdUrls.push(url);
                    return url;
                },
                revokeObjectURL(url) {
                    platform.revokeObjectURL(url);
                    settle({ status: 'delivered' });
                },
            },
        },
        onFailure: ({ reason }) => settle({ status: 'blocked', reason }),
    };
    await act(async () => root.render(element()));
    try {
        await act(async () => {
            const timeout = new Promise((_, reject) => {
                timer = setTimeout(() => reject(Error('Mounted CSV did not settle')), 5000);
            });
            trigger.click();
            outcome = await Promise.race([settled, timeout]);
        });
    } finally {
        clearTimeout(timer);
    }
    return {
        outcome,
        blobs: resources - before.resources,
        createdUrls,
        filenames: filenames.slice(before.filenames),
        revoked: revoked.slice(before.revoked),
        csv: texts.slice(before.texts),
        alert: container.querySelector('[role="alert"]')?.textContent ?? null,
    };
}

async function checkMountedRollup(container, trigger) {
    let hiddenReads = 0;
    const hidden = {
        field: { id: 'fldHidden', name: 'Private column', config: { type: 'singleLineText' } },
        get value() {
            hiddenReads++;
            return 'Hidden synthetic value';
        },
    };
    const company = {
        field: { id: 'fldCompany', name: 'Company', config: { type: 'singleLineText' } },
        value: 'Acme',
    };
    const selectResult = {
        type: 'multipleSelects',
        options: { choices: [{ id: 'blue', name: 'Blue' }, { id: 'red', name: 'Red' }] },
    };
    const tags = Object.freeze(['Blue', 'Red', 'Blue']);
    const rollupInput = (value, result = selectResult, name = 'Tags') => ({
        admission: { cohort: 'portal-grid', allowed: true, borrowedRecords: false },
        columns: [
            { key: 'Company', title: 'Company' },
            { key: name, title: name },
            { key: 'Private column', title: 'Private column', isHidden: true },
        ],
        rows: [{
            status: 'loaded',
            viewType: 'list',
            fields: [company, {
                field: {
                    id: 'fldRollup',
                    name,
                    config: { type: 'rollup', options: {
                        isValid: true,
                        recordLinkFieldId: 'fldLinked',
                        fieldIdInLinkedTable: 'fldTags',
                        referencedFieldIds: [],
                        result,
                    } },
                },
                value,
            }, hidden],
        }],
    });
    const readControl = async (input) => {
        const projection = api.projectCSVExport(input);
        assert.equal(projection.status, 'ready');
        return parseRows(await api.serializeCSVExportDocument(projection.document));
    };
    const defaultInput = rollupInput(tags);
    const formatCalls = [];
    const controls = {
        empty: await readControl(rollupInput([])),
        numeric: await readControl(rollupInput(-7.25, { type: 'number', options: { precision: 2 } })),
        custom: await readControl({
            ...defaultInput,
            formatField({ field, value }) {
                formatCalls.push({ name: field.name, value });
                return field.name === 'Tags' ? 'Host-formatted tags' : value;
            },
        }),
    };

    const downloaded = await clickMountedCSV(container, trigger, defaultInput, 'Synthetic Rollup.csv');
    const actual = {
        ...downloaded,
        controls,
        formatCalls,
        hiddenReads,
        rows: downloaded.csv.map(parseRows),
    };
    assert.deepEqual(actual, {
        outcome: { status: 'delivered' },
        controls: {
            empty: [['Company', 'Tags'], ['Acme', '']],
            numeric: [['Company', 'Tags'], ['Acme', '-7.25']],
            custom: [['Company', 'Tags'], ['Acme', 'Host-formatted tags']],
        },
        formatCalls: [{ name: 'Company', value: 'Acme' }, { name: 'Tags', value: tags }],
        hiddenReads: 0,
        blobs: 1,
        createdUrls: ['blob:synthetic'],
        filenames: ['Synthetic Rollup.csv'],
        revoked: ['blob:synthetic'],
        csv: ['Company,Tags\nAcme,"Blue, Red, Blue"\n'],
        rows: [[['Company', 'Tags'], ['Acme', 'Blue, Red, Blue']]],
        alert: null,
    }, 'Default mounted CSV must preserve the visible Rollup choice values');
    const linkedResult = {
        type: 'multipleRecordLinks',
        options: { linkedTableId: 'tblLinked' },
    };
    const links = Object.freeze(['rec12345678901234', 'Supplied label']);
    const checkLinkedRollup = async (cohort, filename) => {
        const linkedInput = (value) => {
            const input = rollupInput(value, linkedResult, 'Related');
            return {
                ...input,
                admission: { ...input.admission, cohort },
                unavailableLinkedRecordPlaceholder: 'Unavailable',
            };
        };
        const linked = linkedInput(links);
        const projectedRows = await readControl(linked);
        const linkedDescriptor = linked.rows[0].fields[1];
        let linkedFormatterCalls = 0;
        const empty = await readControl(linkedInput([]));
        const custom = await readControl({
            ...linked,
            formatField({ field, value }) {
                if (field.name !== 'Related') return value;
                linkedFormatterCalls++;
                assert.equal(field, linkedDescriptor.field);
                assert.equal(value, linkedDescriptor.value);
                return 'Host-formatted links';
            },
        });
        const linkDownload = await clickMountedCSV(container, trigger, linked, filename);
        const receipt = {
            ...linkDownload,
            projectedRows,
            rows: linkDownload.csv.map(parseRows),
            empty,
            custom,
            linkedFormatterCalls,
            hiddenReads,
        };
        assert.deepEqual(receipt, {
            outcome: { status: 'delivered' },
            blobs: 1,
            createdUrls: ['blob:synthetic'],
            filenames: [filename],
            revoked: ['blob:synthetic'],
            csv: ['Company,Related\nAcme,"Unavailable, Supplied label"\n'],
            projectedRows: [['Company', 'Related'], ['Acme', 'Unavailable, Supplied label']],
            rows: [[['Company', 'Related'], ['Acme', 'Unavailable, Supplied label']]],
            empty: [['Company', 'Related'], ['Acme', '']],
            custom: [['Company', 'Related'], ['Acme', 'Host-formatted links']],
            linkedFormatterCalls: 1,
            hiddenReads: 0,
            alert: null,
        }, cohort + ' must export the linked Rollup without exposing opaque IDs');
        return receipt;
    };
    const linkedRecords = await checkLinkedRollup('portal-grid', 'Synthetic Rollup links.csv');
    let networkRequests = 0;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
        networkRequests++;
        throw new Error('Unexpected linked Rollup lookup');
    };
    try {
        const formLinkedRecords = await checkLinkedRollup(
            'form-linked-grid', 'Synthetic Form-linked Rollup.csv'
        );
        assert.equal(networkRequests, 0);
        return { ...actual, linkedRecords, formLinkedRecords: { ...formLinkedRecords, networkRequests } };
    } finally {
        globalThis.fetch = originalFetch;
    }
}

async function checkMountedPeopleRollup(container, trigger) {
    const project = { id: 'fldProject', name: 'Project', config: { type: 'singleLineText' } };
    const roster = { id: 'fldRoster', name: 'People', config: { type: 'rollup', options: {
        isValid: true,
        recordLinkFieldId: 'fldProjects',
        fieldIdInLinkedTable: 'fldStaff',
        referencedFieldIds: [],
        result: { type: 'multipleCollaborators', options: { choices: [] } },
    } } };
    const ada = { id: 'usrA', name: 'Ada', email: 'ada@example.invalid' };
    const bo = { id: 'usrB', name: 'Bo', email: 'bo@example.invalid' };
    const people = [ada, bo, ada];
    const empty = [];
    const original = structuredClone({ people, empty });
    let hiddenReads = 0;
    let networkRequests = 0;
    const hidden = {
        field: { id: 'fldHidden', name: 'Private', config: { type: 'singleLineText' } },
        get value() {
            hiddenReads++;
            throw Error('Unexpected People Rollup hidden read');
        },
    };
    const row = (name, value) => ({
        status: 'loaded', viewType: 'list',
        fields: [{ field: project, value: name }, { field: roster, value }, hidden],
    });
    const input = {
        admission: { cohort: 'portal-grid', allowed: true, borrowedRecords: false },
        columns: [
            { key: 'Project', title: 'Project' },
            { key: 'People', title: 'People' },
            { key: 'Private', title: 'Private', isHidden: true },
        ],
        rows: [row('Atlas', people), row('Boreal', empty)],
    };
    const withAtlas = (value) => ({ ...input, rows: [row('Atlas', value), input.rows[1]] });
    const originalFetch = globalThis.fetch;
    const originalWindowFetch = window.fetch;
    const rejectNetwork = async () => {
        networkRequests++;
        throw Error('Unexpected People Rollup network request');
    };
    globalThis.fetch = window.fetch = rejectNetwork;
    try {
        const filename = 'Synthetic People Rollup.csv';
        const downloaded = await clickMountedCSV(container, trigger, input, filename);
        assert.deepEqual(downloaded, {
            outcome: { status: 'delivered' },
            blobs: 1,
            createdUrls: ['blob:synthetic'],
            filenames: [filename],
            revoked: ['blob:synthetic'],
            csv: ['Project,People\nAtlas,"Ada, Bo, Ada"\nBoreal,\n'],
            alert: null,
        });
        const rows = parseRows(downloaded.csv[0]);
        assert.deepEqual(rows, [['Project', 'People'], ['Atlas', 'Ada, Bo, Ada'], ['Boreal', '']]);
        const blankName = api.projectCSVExport(withAtlas([{ ...ada, name: '' }]));
        assert.equal(blankName.status, 'ready');
        assert.equal(blankName.document.rows[0][1].readableValue, '');
        const overrides = [];
        const hostFormatted = api.projectCSVExport({
            ...input,
            formatField({ field, value }) {
                if (field === project) return value;
                assert.equal(field, roster);
                overrides.push(value);
                return 'Host text';
            },
        });
        assert.equal(hostFormatted.status, 'ready');
        assert.equal(overrides.length, 2);
        assert.equal(overrides[0], people);
        assert.equal(overrides[1], empty);
        const formLinked = api.projectCSVExport({
            ...input, admission: { ...input.admission, cohort: 'form-linked-grid' },
        });
        assert.equal(formLinked.status, 'blocked');
        assert.equal(formLinked.failure.reason, 'unexpected');
        const malformedDownloads = [];
        for (const [kind, member] of [
            ['numeric name', { ...ada, name: 42 }],
            ['missing name', { id: ada.id, email: ada.email }],
        ]) {
            const badInput = withAtlas([member]);
            const projection = api.projectCSVExport(badInput);
            assert.equal(projection.status, 'blocked');
            assert.equal(projection.failure.reason, 'unexpected');
            const blocked = await clickMountedCSV(container, trigger, badInput, filename);
            assert.deepEqual(blocked, {
                outcome: { status: 'blocked', reason: 'unexpected' },
                blobs: 0, createdUrls: [], filenames: [], revoked: [], csv: [],
                alert: 'Unexpected',
            }, kind);
            malformedDownloads.push({ kind, ...blocked });
        }
        assert.deepEqual({ people, empty }, original);
        assert.equal(hiddenReads, 0);
        assert.equal(networkRequests, 0);
        return { ...downloaded, rows, malformedDownloads, hiddenReads, networkRequests };
    } finally {
        globalThis.fetch = originalFetch;
        window.fetch = originalWindowFetch;
    }
}

async function checkMountedFormulaLinks(container, trigger) {
    let hiddenReads = 0;
    const result = { type: 'multipleRecordLinks', options: { linkedTableId: 'tbl_linked', isReversed: false, prefersSingleRecordLink: false } };
    const formula = { type: 'formula', options: { isValid: true, formula: '{fldLinked}', referencedFieldIds: ['fldLinked'], result } };
    const company = { field: { id: 'fldCompany', name: 'Company', config: { type: 'singleLineText' } }, value: 'Acme' };
    const hidden = { field: { id: 'fldHidden', name: 'Private column', config: { type: 'singleLineText' } }, get value() { hiddenReads++; return 'Hidden synthetic value'; } };
    const related = Object.freeze(['rec12345678901234', 'Supplied label']);
    const formulaInput = (value) => ({
        admission: { cohort: 'portal-grid', allowed: true, borrowedRecords: false },
        unavailableLinkedRecordPlaceholder: 'Unavailable',
        columns: [
            { key: 'Company', title: 'Company' },
            { key: 'Related', title: 'Related' },
            { key: 'Private column', title: 'Private column', isHidden: true },
        ],
        rows: [{ status: 'loaded', viewType: 'list', fields: [company, {
            field: { id: 'fldFormula', name: 'Related', config: formula }, value,
        }, hidden] }],
    });
    const readControl = async (input) => {
        const projection = api.projectCSVExport(input);
        assert.equal(projection.status, 'ready');
        return parseRows(await api.serializeCSVExportDocument(projection.document));
    };
    const input = formulaInput(related);
    const downloaded = await clickMountedCSV(container, trigger, input, 'Synthetic Formula.csv');
    const override = [];
    const controls = {
        empty: await readControl(formulaInput([])),
        scalarLabel: await readControl(formulaInput('Supplied label')),
        scalarId: await readControl(formulaInput('rec12345678901234')),
        custom: await readControl({ ...input, formatField({ field, value }) {
            if (field.name !== 'Related') return value;
            override.push({ config: field.config, value });
            return 'Host-formatted links';
        } }),
    };
    const actual = { ...downloaded, rows: downloaded.csv.map(parseRows), controls, hiddenReads };
    assert.deepEqual(override, [{ config: formula, value: related }]);
    assert.deepEqual(actual, {
        outcome: { status: 'delivered' },
        blobs: 1,
        createdUrls: ['blob:synthetic'],
        filenames: ['Synthetic Formula.csv'],
        revoked: ['blob:synthetic'],
        csv: ['Company,Related\nAcme,"Unavailable, Supplied label"\n'],
        rows: [[['Company', 'Related'], ['Acme', 'Unavailable, Supplied label']]],
        controls: {
            empty: [['Company', 'Related'], ['Acme', '']],
            scalarLabel: [['Company', 'Related'], ['Acme', 'Supplied label']],
            scalarId: [['Company', 'Related'], ['Acme', 'Unavailable']],
            custom: [['Company', 'Related'], ['Acme', 'Host-formatted links']],
        },
        hiddenReads: 0,
        alert: null,
    });
    return actual;
}

async function checkMountedFormulaCollections(container, trigger) {
    const samples = [
        [{ type: 'multipleSelects', options: { choices: [] } }, ['a', 'b', 'a'], 'a, b, a'],
        [{ type: 'multipleCollaborators', options: { choices: [] } }, [
            { id: 'usrA', name: 'Ada', email: 'ada@example.invalid' },
            { id: 'usrB', name: 'Bo', email: 'bo@example.invalid' },
        ], 'Ada, Bo', { id: 'usrA', email: 'ada@example.invalid', name: 42 }],
        [{ type: 'multipleAttachments', options: { isReversed: false } }, [
            { filename: 'file.txt', url: 'https://example.invalid/file' },
        ], 'file.txt (https://example.invalid/file)', { url: 'https://example.invalid/file', filename: 42 }],
    ];
    const company = { id: 'fldCompany', name: 'Company', config: { type: 'singleLineText' } };
    const columns = [
        { key: 'Company', title: 'Company' },
        { key: 'Result', title: 'Result' },
        { key: 'Private column', title: 'Private column', isHidden: true },
    ];
    const originalFetch = globalThis.fetch;
    const originalWindowFetch = window.fetch;
    let networkRequests = 0;
    let hiddenReads = 0;
    const rejectNetwork = async () => {
        networkRequests++;
        throw Error('Unexpected Formula CSV network request');
    };
    globalThis.fetch = window.fetch = rejectNetwork;
    const downloads = [];
    const malformedDownloads = [];
    try {
        for (const [result, value, expected, malformedMember] of samples) {
            const empty = [];
            const formula = { type: 'formula', options: { isValid: true, result } };
            const field = { id: 'fldFormula', name: 'Result', config: formula };
            const row = (title, answer) => ({
                status: 'loaded',
                viewType: 'list',
                fields: [
                    { field: company, value: title },
                    { field, value: answer },
                    {
                        field: { id: 'fldHidden', name: 'Private column', config: { type: 'singleLineText' } },
                        get value() {
                            hiddenReads++;
                            throw Error('Unexpected hidden Formula CSV field read');
                        },
                    },
                ],
            });
            const input = {
                admission: { cohort: 'portal-grid', allowed: true, borrowedRecords: false },
                columns,
                rows: [row('Acme', value), row('Beta', empty)],
            };
            const original = structuredClone({ formula, value, empty });
            const filename = 'Synthetic Formula ' + result.type + '.csv';
            const { csv, ...effects } = await clickMountedCSV(container, trigger, input, filename);
            assert.deepEqual(effects, {
                outcome: { status: 'delivered' },
                blobs: 1,
                createdUrls: ['blob:synthetic'],
                filenames: [filename],
                revoked: ['blob:synthetic'],
                alert: null,
            }, result.type);
            const rows = csv.map(parseRows);
            assert.deepEqual(rows, [[['Company', 'Result'], ['Acme', expected], ['Beta', '']]]);
            const overrides = [];
            const custom = api.projectCSVExport({ ...input, formatField({ field: current, value: answer }) {
                if (current.id !== field.id) return answer;
                assert.equal(current.config, formula);
                overrides.push(answer);
                return 'Host formatted';
            } });
            assert.equal(custom.status, 'ready');
            assert.equal(overrides.length, 2);
            assert.equal(overrides[0], value);
            assert.equal(overrides[1], empty);
            for (const blocked of [
                api.projectCSVExport({ ...input, rows: [row('Acme', [...value, {}]), input.rows[1]] }),
                api.projectCSVExport({ ...input, admission: { ...input.admission, cohort: 'form-linked-grid' } }),
            ]) {
                assert.equal(blocked.status, 'blocked');
                assert.equal(blocked.failure.reason, 'unexpected');
            }
            assert.deepEqual({ formula, value, empty }, original);
            downloads.push({ result: result.type, rows: rows[0], ...effects });
            if (malformedMember) {
                const malformed = { ...input, rows: [row('Acme', [malformedMember]), input.rows[1]] };
                const projection = api.projectCSVExport(malformed);
                assert.equal(projection.status, 'blocked');
                assert.equal(projection.failure.reason, 'unexpected');
                const blocked = await clickMountedCSV(container, trigger, malformed, filename);
                assert.deepEqual(blocked, {
                    outcome: { status: 'blocked', reason: 'unexpected' },
                    blobs: 0,
                    createdUrls: [],
                    filenames: [],
                    revoked: [],
                    csv: [],
                    alert: 'Unexpected',
                }, result.type);
                malformedDownloads.push({ result: result.type, ...blocked });
            }
        }
        assert.equal(networkRequests, 0);
        assert.equal(hiddenReads, 0);
        return { downloads, malformedDownloads, networkRequests, hiddenReads };
    } finally {
        globalThis.fetch = originalFetch;
        window.fetch = originalWindowFetch;
    }
}

async function checkMountedRichText(container, trigger) {
    const field = Object.freeze({
        id: 'fldNotes',
        name: 'Notes',
        config: Object.freeze({ type: 'richText' }),
    });
    const labelField = Object.freeze({
        id: 'fldCase',
        name: 'Case',
        config: Object.freeze({ type: 'singleLineText' }),
    });
    const comparison = 'Alert if stock < 10 or orders > 20';
    const compact = 'qty<limit && orders>target';
    const timeComparison = 'elapsed<time or errors>limit';
    const backtick = '\u0060';
    const quoted = 'Orders < 10, status "low" > 5';
    const fixture = [
        ['Comparison', comparison, comparison],
        ['Markup', '<strong>Restock</strong> **today**', 'Restock today'],
        ['Quoted attribute', '<strong title="a > b">Ready</strong>', 'Ready'],
        ['Compact', compact, compact],
        ['Compact or', 'qty<limit or orders>target', 'qty<limit or orders>target'],
        ['Time comparison', timeComparison, timeComparison],
        ['Inline comparison', backtick + timeComparison + backtick, timeComparison],
        ['Inline tag', 'Use ' + backtick + '<strong>' + backtick + ' here', 'Use <strong> here'],
        ['Spans with quoted backticks', '<span title="' + backtick + '">Open</span> and <span title="' + backtick + '">Close</span>', 'Open and Close'],
        ['Enclosed time comparison', "<time datetime='2026-11-30'>" + timeComparison + '</time>', timeComparison],
        ['Nested time tags', '<time>Start<time hidden>Middle</time>End</time>', 'StartMiddleEnd'],
        ['Quoted tag in code', 'Use ' + backtick + '<span title="a > b">Keep</span>' + backtick + ' here', 'Use <span title="a > b">Keep</span> here'],
        ['Time tag', "<time datetime='2026-11-30'>Release</time>", 'Release'],
        ['Input tag', 'A<input disabled>B', 'AB'],
        ['Implicit list item end', '<ul><li>One<li hidden>Two</li></ul>', 'OneTwo'],
        ['Implicit paragraph end', '<p>First<p hidden>Second</p>', 'FirstSecond'],
        ['Entities', 'Stock &lt; 10 &amp; orders &gt; 20', 'Stock &lt; 10 &amp; orders &gt; 20'],
        ['URL autolink', 'Alpha <https://example.com/path>Beta', 'Alpha Beta'],
        ['Email autolink', 'Mail <alerts@example.com>.', 'Mail .'],
        ['Line break tag', 'North<br>South', 'NorthSouth'],
        ['Custom tag', '<x-note data-id="stock">Restock</x-note>', 'Restock'],
        ['SVG tags', '<svg><title>Stock</title></svg>', 'Stock'],
        ['SVG path', '<svg><title>Stock</title><path d="M0 0L1 1"/></svg>', 'Stock'],
        ['Unmatched tag', 'Memo <x-note> pending', 'Memo <x-note> pending'],
        ['Less than', 'Stock < 10', 'Stock < 10'],
        ['Greater than', 'Orders > 20', 'Orders > 20'],
        ['Blank', null, ''],
        ['CSV quoting', quoted, quoted],
    ];
    const input = Object.freeze({
        admission: Object.freeze({ cohort: 'portal-grid', allowed: true, borrowedRecords: false }),
        columns: Object.freeze([
            Object.freeze({ key: 'Case', title: 'Case' }),
            Object.freeze({ key: 'Notes', title: 'Notes' }),
        ]),
        rows: Object.freeze(fixture.map(([label, value]) => Object.freeze({
            status: 'loaded',
            viewType: 'list',
            fields: Object.freeze([
                Object.freeze({ field: labelField, value: label }),
                Object.freeze({ field, value }),
            ]),
        }))),
    });
    const ready = (request) => {
        const result = api.projectCSVExport(request);
        assert.equal(result.status, 'ready', 'Rich Text CSV projection');
        return result.document;
    };
    const projectedNotes = (request) =>
        ready(request).rows.map((row) => row[1].readableValue);
    const comparisonOnly = { ...input, rows: input.rows.slice(0, 1) };
    const linked = {
        ...comparisonOnly,
        admission: { ...input.admission, cohort: 'form-linked-grid' },
    };
    const generic = () => formulas.getReadableStringFromAirtableValue({
        value: comparison,
        airtableFieldConfig: field.config,
        fieldName: field.name,
        source: { type: 'airtableMock', linkedTableStates: {} },
    });
    const legacyComparison = 'Alert if stock  20';
    assert.equal(generic(), legacyComparison);
    assert.deepEqual(projectedNotes(linked), [legacyComparison]);
    const document = ready(input);
    const rows = document.rows.map((row) => row.map((cell) => cell.readableValue));
    assert.deepEqual(rows, fixture.map(([label, , readable]) => [label, readable]));
    const expectedCSV = [
        'Case,Notes',
        'Comparison,Alert if stock < 10 or orders > 20',
        'Markup,Restock today',
        'Quoted attribute,Ready',
        'Compact,qty<limit && orders>target',
        'Compact or,qty<limit or orders>target',
        'Time comparison,elapsed<time or errors>limit',
        'Inline comparison,elapsed<time or errors>limit',
        'Inline tag,Use <strong> here',
        'Spans with quoted backticks,Open and Close',
        'Enclosed time comparison,elapsed<time or errors>limit',
        'Nested time tags,StartMiddleEnd',
        'Quoted tag in code,"Use <span title=""a > b"">Keep</span> here"',
        'Time tag,Release',
        'Input tag,AB',
        'Implicit list item end,OneTwo',
        'Implicit paragraph end,FirstSecond',
        'Entities,Stock &lt; 10 &amp; orders &gt; 20',
        'URL autolink,Alpha Beta',
        'Email autolink,Mail .',
        'Line break tag,NorthSouth',
        'Custom tag,Restock',
        'SVG tags,Stock',
        'SVG path,Stock',
        'Unmatched tag,Memo <x-note> pending',
        'Less than,Stock < 10',
        'Greater than,Orders > 20',
        'Blank,',
        'CSV quoting,"Orders < 10, status ""low"" > 5"',
        '',
    ].join('\n');
    assert.equal(await api.serializeCSVExportDocument(document), expectedCSV);
    const filename = 'Synthetic Rich Text.csv';
    const downloaded = await clickMountedCSV(container, trigger, input, filename);
    assert.deepEqual(downloaded, {
        outcome: { status: 'delivered' },
        blobs: 1,
        createdUrls: ['blob:synthetic'],
        filenames: [filename],
        revoked: ['blob:synthetic'],
        csv: [expectedCSV],
        alert: null,
    });

    const formulaField = { ...field, config: { type: 'formula', options: {
        isValid: true, formula: '{fldNotes}', referencedFieldIds: ['fldNotes'], result: field.config,
    } } };
    const [row] = comparisonOnly.rows;
    const computed = {
        ...comparisonOnly,
        rows: [{ ...row, fields: [row.fields[0], { field: formulaField, value: comparison }] }],
    };
    const hostFormat = ({ field: current, value }) =>
        current === field ? 'Host < ' + value + ' >' : value;
    const custom = { ...comparisonOnly, formatField: hostFormat };
    const borrowed = api.projectCSVExport({
        ...custom,
        admission: { ...input.admission, borrowedRecords: true },
        formatField() { assert.fail('Borrowed CSV must be denied before formatting'); },
    });
    const controls = {
        generic: generic(),
        linked: projectedNotes(linked),
        computed: projectedNotes(computed),
        custom: projectedNotes(custom),
        borrowed: borrowed.status === 'blocked' ? borrowed.failure.reason : borrowed.status,
    };
    assert.deepEqual(controls, {
        generic: legacyComparison,
        linked: [legacyComparison],
        computed: [legacyComparison],
        custom: ['Host < Alert if stock < 10 or orders > 20 >'],
        borrowed: 'denied',
    });
    return { ...downloaded, rows, controls };
}

try{const container=window.document.createElement('div');window.document.body.append(container);container.innerHTML=markup;const{hydrateRoot}=await import('react-dom/client');await act(async()=>{root=hydrateRoot(container,element(),{onRecoverableError:error=>recoverable.push(error.name)});});const trigger=container.querySelector('button');assert.equal(trigger.type,'button');await act(async()=>trigger.click());const dialog=container.querySelector('dialog');assert(dialog.open);const cancel=[...dialog.querySelectorAll('button')].find(button=>button.textContent==='Cancel');assert.equal(window.document.activeElement,cancel);await act(async()=>cancel.click());assert.equal(resources,0);await act(async()=>trigger.click());props={...props,request:{...props.request,input:makeInput(1,'Current'),filename:'Current filename'}};await act(async()=>root.render(element()));const confirm=[...container.querySelectorAll('dialog button')].find(button=>button.textContent==='Continue');await act(async()=>{confirm.click();await clicked;});assert.deepEqual(texts,["'=Header\nCurrent\n"]);assert.deepEqual(filenames,['Current filename']);assert.deepEqual(revoked,['blob:synthetic']);assert.equal(container.querySelector('dialog'),null);
    confirmationResources = resources;
    rollupDownload = await checkMountedRollup(container, trigger);
    peopleRollupDownload = await checkMountedPeopleRollup(container, trigger);
    formulaLinksDownload = await checkMountedFormulaLinks(container, trigger);
    formulaCollectionsDownload = await checkMountedFormulaCollections(container, trigger);
    richTextDownload = await checkMountedRichText(container, trigger);
    assert.deepEqual(recoverable,[]);
    assert.deepEqual(errors,[]);
}finally{if(root)await act(async()=>root.unmount());console.error=oldError;for(const[key,value]of originals){if(value)Object.defineProperty(globalThis,key,value);else Reflect.deleteProperty(globalThis,key);}await window.happyDOM.close();}
console.log(JSON.stringify({format,react:React.version,hydrationErrors:recoverable.length,resources:confirmationResources,rollupDownload,peopleRollupDownload,formulaLinksDownload,formulaCollectionsDownload,richTextDownload,cleanup:'completed'}));
`;

export function assertCSVBrowserInputs(metafile) {
    const inputs = Object.keys(metafile.inputs);
    assert(
        inputs.some((path) =>
            path
                .replaceAll('\\', '/')
                .endsWith('/csv-stringify/dist/esm/index.js')
        ),
        'Explicit asynchronous CSV browser entry was not selected'
    );
    assert(
        !inputs.some((path) =>
            path.replaceAll('\\', '/').endsWith('/csv-stringify/lib/index.js')
        ),
        'Node stream CSV entry entered the browser bundle'
    );
    for (const output of Object.values(metafile.outputs))
        for (const imported of output.imports)
            assert(
                !imported.external,
                'Unresolved external in CSV browser bundle'
            );
}

export async function observeCSVCalendarDates(
    api,
    zone,
    adaptInput = (input) => input
) {
    assert.equal(process.env.TZ, zone);
    assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, zone);
    const project = {
        id: 'fldProject',
        name: 'Project',
        config: { type: 'singleLineText' },
    };
    const isoDate = { name: 'iso', format: 'YYYY-MM-DD' };
    const date = { type: 'date', options: { dateFormat: isoDate } };
    const dateTime = {
        type: 'dateTime',
        options: {
            dateFormat: isoDate,
            timeFormat: { name: '24hour', format: 'HH:mm' },
            timeZone: 'America/Los_Angeles',
        },
    };
    const rows = {};
    let hiddenReads = 0;
    let unloadedReads = 0;
    let networkRequests = 0;
    let downloads = 0;
    let revocations = 0;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
        networkRequests++;
        throw new Error('Unexpected CSV network request');
    };
    const input = (config, value, cohort = 'portal-grid') => {
        const evidence = { id: 'fldEvidence', name: 'Evidence', config };
        const row = (name, answer) => ({
            status: 'loaded',
            viewType: 'list',
            fields: [
                { field: project, value: name },
                { field: evidence, value: answer },
                {
                    field: {
                        id: 'fldPrivate',
                        name: 'Private',
                        config: project.config,
                    },
                    get value() {
                        hiddenReads++;
                        throw new Error('Hidden CSV value read');
                    },
                },
            ],
        });
        return {
            admission: { cohort, allowed: true, borrowedRecords: false },
            columns: [
                { key: 'Project', title: 'Project' },
                { key: 'Evidence', title: 'Evidence' },
                { key: 'Private', title: 'Private', isHidden: true },
            ],
            rows: [row('Atlas', value), row('Boreal', null)],
        };
    };
    const exportCSV = async (name, current) => {
        const projected = api.projectCSVExport(current);
        assert.equal(projected.status, 'ready', name);
        const csv = await api.serializeCSVExportDocument(projected.document);
        const events = [];
        const url = 'blob:synthetic-date';
        const filename = name + '.csv';
        const controller = api.createCSVExportController({
            readCurrent: () => ({
                input: current,
                filename,
                platform: {
                    createBlob(text) {
                        events.push('blob');
                        return { text };
                    },
                    createObjectURL(blob) {
                        assert.equal(blob.text, csv);
                        events.push('url');
                        return url;
                    },
                    revokeObjectURL(value) {
                        assert.equal(value, url);
                        events.push('revoke');
                        revocations++;
                    },
                    createAnchor() {
                        const attrs = {};
                        return {
                            setAttribute(key, value) {
                                attrs[key] = value;
                            },
                            click() {
                                assert.deepEqual(attrs, {
                                    href: url,
                                    download: filename,
                                });
                                events.push('click');
                                downloads++;
                            },
                        };
                    },
                },
            }),
        });
        assert.deepEqual(
            await controller.request(),
            { status: 'delivered' },
            name
        );
        assert.deepEqual(events, ['blob', 'url', 'click', 'revoke'], name);
        assert.equal(controller.getSnapshot().pendingCount, 0, name);
        rows[name] = csv;
    };
    try {
        for (const [name, config, value] of [
            ['december', date, '2026-12-01'],
            ['dst', date, '2026-03-08'],
            [
                'configured',
                {
                    type: 'date',
                    options: {
                        dateFormat: { name: 'european', format: 'D/M/YYYY' },
                    },
                },
                '2026-03-08',
            ],
            ['dateTime', dateTime, '2026-12-01T01:30:00.000Z'],
        ])
            await exportCSV(name, adaptInput(input(config, value)));
        await exportCSV(
            'linked',
            input(date, '2026-12-01', 'form-linked-grid')
        );
        await exportCSV(
            'computed',
            input(
                {
                    type: 'formula',
                    options: {
                        isValid: true,
                        formula: '{fldDate}',
                        referencedFieldIds: ['fldDate'],
                        result: date,
                    },
                },
                '2026-12-01'
            )
        );
        const custom = input(date, '2026-12-01');
        await exportCSV('override', {
            ...custom,
            formatField({ field, value }) {
                if (field.id === project.id) return value;
                assert.equal(field.config, date);
                return value == null ? '' : 'Host ' + value;
            },
        });
        const unloaded = {
            ...input(date, '2026-12-01'),
            rows: [
                {
                    status: 'loading',
                    get fields() {
                        unloadedReads++;
                        throw new Error('Unloaded CSV row read');
                    },
                },
            ],
        };
        const loading = api.projectCSVExport(unloaded);
        assert.equal(loading.status, 'blocked');
        assert.equal(loading.failure.reason, 'loading');
        const unexpectedResource = () =>
            assert.fail('Unloaded export allocated a resource');
        const blockedDownload = await api
            .createCSVExportController({
                readCurrent: () => ({
                    input: unloaded,
                    filename: 'Unloaded.csv',
                    platform: {
                        createBlob: unexpectedResource,
                        createObjectURL: unexpectedResource,
                        revokeObjectURL: unexpectedResource,
                        createAnchor: unexpectedResource,
                    },
                }),
            })
            .request();
        assert.equal(blockedDownload.status, 'blocked');
        assert.equal(blockedDownload.failure.reason, 'loading');
        assert.deepEqual(
            [hiddenReads, unloadedReads, networkRequests],
            [0, 0, 0]
        );
        assert.equal(downloads, 7);
        assert.equal(revocations, 7);
        return {
            zone,
            rows,
            downloads,
            revocations,
            hiddenReads,
            unloadedReads,
            networkRequests,
        };
    } finally {
        globalThis.fetch = originalFetch;
    }
}

function assertCSVCalendarDates({ zone, rows }) {
    const csv = (value) => 'Project,Evidence\nAtlas,' + value + '\nBoreal,\n';
    const untouched = zone === 'UTC' ? '2026-12-01' : '2026-11-30';
    assert.deepEqual(rows, {
        december: csv('2026-12-01'),
        dst: csv('2026-03-08'),
        configured: csv('8/3/2026'),
        dateTime: csv('2026-11-30 17:30'),
        linked: csv(untouched),
        computed: csv(untouched),
        override: csv('Host 2026-12-01'),
    });
}

export const csvCalendarDateRuntime = `import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
${observeCSVCalendarDates.toString()}
${assertCSVCalendarDates.toString()}
const [format, zone] = process.argv.slice(2);
const api = format === 'esm'
    ? await import('@miniextensions/sdk/portals')
    : createRequire(import.meta.url)('@miniextensions/sdk/portals');
const receipt = await observeCSVCalendarDates(api, zone);
assertCSVCalendarDates(receipt);
console.log(JSON.stringify({ format, ...receipt }));
`;

export function checkCSVExportReactMatrix({
    archivePath,
    typescriptBin,
    happyDomModulePath,
    esbuildModulePath,
}) {
    const directory = mkdtempSync(join(tmpdir(), 'sdk-csv-export-'));
    const run = (command, args, options = {}) =>
        execFileSync(command, args, {
            cwd: directory,
            stdio: 'inherit',
            ...options,
        });
    const versions = [];
    try {
        writeFileSync(
            join(directory, 'package.json'),
            JSON.stringify({
                private: true,
                type: 'module',
                dependencies: {
                    '@miniextensions/sdk': 'file:' + resolve(archivePath),
                },
            })
        );
        writeFileSync(
            join(directory, 'calendar-date-runtime.mjs'),
            csvCalendarDateRuntime
        );
        writeFileSync(join(directory, 'runtime.mjs'), csvExportRuntimeConsumer);
        for (const version of [
            { react: '18.3.1', types: '18.3.12', domTypes: '18.3.1' },
            { react: '19.2.0', types: '19.2.2', domTypes: '19.2.2' },
        ]) {
            runAgeQualifiedConsumerInstall(run, [
                'install',
                '--ignore-scripts',
                '--strict-peer-deps',
                '--no-audit',
                '--no-fund',
                '--package-lock=false',
                'react@' + version.react,
                'react-dom@' + version.react,
                '@types/react@' + version.types,
                '@types/react-dom@' + version.domTypes,
            ]);
            for (const extension of ['mts', 'cts']) {
                const file = 'consumer.' + extension;
                writeFileSync(join(directory, file), csvExportTypedConsumer);
                run(process.execPath, [
                    typescriptBin,
                    '--noEmit',
                    '--strict',
                    '--skipLibCheck',
                    'false',
                    '--target',
                    'ES2022',
                    '--module',
                    'NodeNext',
                    '--moduleResolution',
                    'NodeNext',
                    file,
                ]);
            }
            const formats = [];
            for (const format of ['esm', 'cjs'])
                formats.push(
                    JSON.parse(
                        run(
                            process.execPath,
                            ['runtime.mjs', format, happyDomModulePath],
                            {
                                encoding: 'utf8',
                                stdio: ['ignore', 'pipe', 'inherit'],
                            }
                        )
                    )
                );
            const calendarDates = [];
            for (const format of ['esm', 'cjs']) {
                for (const zone of ['America/Los_Angeles', 'UTC']) {
                    const result = JSON.parse(
                        run(
                            process.execPath,
                            ['calendar-date-runtime.mjs', format, zone],
                            {
                                env: { ...process.env, TZ: zone },
                                encoding: 'utf8',
                                stdio: ['ignore', 'pipe', 'inherit'],
                            }
                        )
                    );
                    assert.equal(result.format, format);
                    assert.equal(result.zone, zone);
                    calendarDates.push(result);
                }
            }
            console.log(
                'Installed Portal CSV calendar dates passed.',
                JSON.stringify({ react: version.react, calendarDates })
            );
            run(process.execPath, [
                '--input-type=module',
                '-e',
                String.raw`
import{createRequire}from'node:module';import assert from'node:assert/strict';const require=createRequire(import.meta.url),{buildSync}=require(process.argv[1]);
for(const format of ['esm','cjs']){const api=format==='esm'?"import{serializeCSVExportDocument}from'@miniextensions/sdk/portals';import{CSVExportButton}from'@miniextensions/sdk/react';console.log(serializeCSVExportDocument({columns:[],rows:[]}),CSVExportButton);":"const api=require('@miniextensions/sdk/portals');console.log(api.serializeCSVExportDocument({columns:[],rows:[]}),require('@miniextensions/sdk/react').CSVExportButton);";const result=buildSync({stdin:{contents:api,resolveDir:process.cwd()},bundle:true,platform:'browser',format:'iife',write:false,metafile:true,logLevel:'silent'});const inputs=Object.keys(result.metafile.inputs);assert(inputs.some(p=>p.endsWith('/csv-stringify/dist/esm/index.js')));assert(!inputs.some(p=>p.endsWith('/csv-stringify/lib/index.js')));for(const out of Object.values(result.metafile.outputs))assert(out.imports.every(p=>!p.external));}
`,
                esbuildModulePath,
            ]);
            const require = createRequire(join(directory, 'package.json'));
            assert(
                readFileSync(
                    require.resolve('@miniextensions/sdk/react/csv-export.css')
                ).length > 0
            );
            assert(
                formats.every(
                    (result) =>
                        result.react === version.react &&
                        result.hydrationErrors === 0 &&
                        result.resources === 1 &&
                        result.cleanup === 'completed'
                )
            );
            versions.push({ react: version.react, formats, calendarDates });
        }
        return { versions, cleanup: 'completed' };
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
}

export const csvExportBrowserEntry = String.raw`
import React from'react';import{createRoot}from'react-dom/client';import{flushSync}from'react-dom';import{CSVExportButton}from'@miniextensions/sdk/react';
const labels={download:'Download CSV',warning:'Only currently displayed records are included.',continue:'Continue',cancel:'Cancel',help:'Help',pending:'Preparing',errors:{denied:'Export denied',failed:'Rows failed',loading:'Rows loading',schema:'Schema changed',unexpected:'CSV creation failed'}};
const model={count:100,text:'Original',filename:'Original filename',borrowed:false,reloading:false,mounted:true,unmountAfterClick:false,clickFails:false};
const calls={texts:[],urls:[],revoked:[],filenames:[],errors:[],requests:0,submits:0};const originalCreate=URL.createObjectURL.bind(URL),originalRevoke=URL.revokeObjectURL.bind(URL),createElement=document.createElement.bind(document);
URL.createObjectURL=blob=>{const url=originalCreate(blob);calls.urls.push(url);blob.text().then(text=>calls.texts.push(text));return url;};URL.revokeObjectURL=url=>{calls.revoked.push(url);originalRevoke(url);};
document.createElement=function(name,...rest){const node=createElement(name,...rest);if(name==='a'){const click=node.click.bind(node);node.click=()=>{if(model.clickFails&&node.hasAttribute('download'))throw new TypeError('Synthetic click failure');click();};node.addEventListener('click',event=>{if(node.hasAttribute('download')){event.preventDefault();calls.filenames.push(node.getAttribute('download'));}});}return node;};
window.addEventListener('error',event=>calls.errors.push(event.message));window.addEventListener('unhandledrejection',()=>calls.errors.push('unhandledrejection'));window.fetch=async()=>{calls.requests++;throw new Error('Unexpected CSV fixture network');};XMLHttpRequest.prototype.open=function(){calls.requests++;throw new Error('Unexpected CSV fixture XHR');};
const mount=document.querySelector('main'),root=createRoot(mount);
function input(){return{admission:{cohort:'portal-grid',allowed:true,borrowedRecords:model.borrowed},columns:[{key:'__proto__',title:'=Header'}],rows:Array.from({length:model.count},()=>({status:'loaded',viewType:'list',isReloading:model.reloading,fields:[{field:{id:'name',name:'__proto__',config:{type:'singleLineText'}},value:model.text}]}))};}
function render(){root.render(React.createElement('form',{onSubmit:event=>{event.preventDefault();calls.submits++;},onClick:event=>{if(model.unmountAfterClick&&event.target.closest('.mx-sdk-csv-export__trigger')){model.mounted=false;flushSync(render);}}},React.createElement('label',null,'Adjacent draft',React.createElement('input',{defaultValue:'Keep adjacent draft'})),model.mounted?React.createElement(CSVExportButton,{request:{input:input(),filename:model.filename},labels}):null));}
flushSync(render);
window.__csvExportProbe={react:React.version,replace(patch){Object.assign(model,patch);flushSync(render);},snapshot(){return{model:{...model},calls:JSON.parse(JSON.stringify(calls)),storage:{local:localStorage.length,session:sessionStorage.length}};},unmount(){flushSync(()=>root.unmount());}};
window.__nativeProbe={snapshot(){return{...window.__csvExportProbe.snapshot(),errors:[...calls.errors]};}};
`;

export async function prepareCSVExportBrowserFixtures({
    temporary,
    archive,
    readArchiveMember = (member) =>
        execFileSync('tar', ['-xOf', archive, member]),
    installed,
    allowed,
    report,
    build,
    assertBrowserInputs,
    regular,
    hash,
}) {
    const entry = join(temporary, 'csv-export.mjs');
    writeFileSync(entry, csvExportBrowserEntry);
    const bundle = await build({
        absWorkingDir: temporary,
        entryPoints: [entry],
        bundle: true,
        platform: 'browser',
        format: 'esm',
        target: 'es2022',
        outfile: join(temporary, 'csv-export.js'),
        write: false,
        metafile: true,
        legalComments: 'none',
        define: { 'process.env.NODE_ENV': '"production"' },
    });
    await assertBrowserInputs(bundle.metafile, temporary);
    assertCSVBrowserInputs(bundle.metafile);
    const inputs = Object.keys(bundle.metafile.inputs).map((name) => {
        const path = realpathSync(resolve(temporary, name)),
            bytes = regular(path),
            item = {
                path: relative(temporary, path),
                bytes: bytes.length,
                sha256: hash(bytes),
            };
        if (path.startsWith(installed + '/')) {
            const member =
                'package/' + relative(installed, path).replaceAll('\\', '/');
            assert.deepEqual(bytes, readArchiveMember(member));
            item.archiveMember = member;
        }
        return item;
    });
    const require = createRequire(join(temporary, 'package.json')),
        cssPath = realpathSync(
            require.resolve('@miniextensions/sdk/react/csv-export.css')
        ),
        css = regular(cssPath),
        member =
            'package/' + relative(installed, cssPath).replaceAll('\\', '/');
    assert(cssPath.startsWith(installed + '/'));
    assert.deepEqual(css, readArchiveMember(member));
    report.csvExport = {
        sourceSha256: hash(csvExportBrowserEntry),
        packagedCss: { member, sha256: hash(css) },
        bundleSha256: hash(bundle.outputFiles[0].contents),
        bundleInputs: inputs,
    };
    allowed.set('/csv-export.js', bundle.outputFiles[0].contents);
    allowed.set('/csv-export.css', css);
    allowed.set(
        '/csv-export-fixture.css',
        Buffer.from(
            'body{margin:2rem;font:16px/1.5 system-ui} main{max-width:50rem;margin:auto}.mx-sdk-csv-export{--theme-100:204 251 241;--theme-500:20 184 166}'
        )
    );
    allowed.set(
        '/csv-export.html',
        Buffer.from(
            `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'self';style-src 'self';connect-src 'none';base-uri 'none';form-action 'none'"><link rel="stylesheet" href="/csv-export.css"><link rel="stylesheet" href="/csv-export-fixture.css"><title>CSV export</title></head><body><main></main><script type="module" src="/csv-export.js"></script></body></html>`
        )
    );
    return { path: '/csv-export.html' };
}

export async function checkCSVExportBrowser({ page, evidence }) {
    await page.waitForFunction(() => Boolean(window.__csvExportProbe));
    const state = () => page.evaluate(() => window.__csvExportProbe.snapshot()),
        replace = (patch) =>
            page.evaluate(
                (patch) => window.__csvExportProbe.replace(patch),
                patch
            ),
        groups = [];
    const verify = async (name) => {
        const snapshot = await state();
        assert.deepEqual(snapshot.calls.errors, []);
        assert.equal(snapshot.calls.requests, 0);
        assert.equal(snapshot.calls.submits, 0);
        assert.deepEqual(snapshot.storage, { local: 0, session: 0 });
        assert.deepEqual(snapshot.calls.revoked, snapshot.calls.urls);
        assert.equal(
            await page
                .getByRole('textbox', { name: 'Adjacent draft' })
                .inputValue(),
            'Preserve this local draft'
        );
        groups.push(name);
    };
    const trigger = () =>
        page.getByRole('button', { name: 'Download CSV', exact: true });
    await page
        .getByRole('textbox', { name: 'Adjacent draft' })
        .fill('Preserve this local draft');
    await trigger().focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog', { name: 'Download CSV' }).waitFor();
    assert(
        await page
            .getByRole('button', { name: 'Cancel', exact: true })
            .evaluate((node) => node === document.activeElement)
    );
    const help = page.getByRole('link', { name: 'Help', exact: true });
    assert.equal(await help.getAttribute('rel'), 'noopener noreferrer');
    await page.keyboard.press('Tab');
    assert(
        await page
            .getByRole('button', { name: 'Continue', exact: true })
            .evaluate((node) => node === document.activeElement)
    );
    await page.keyboard.press('Shift+Tab');
    assert(
        await page
            .getByRole('button', { name: 'Cancel', exact: true })
            .evaluate((node) => node === document.activeElement)
    );
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(), 0);
    assert(await trigger().evaluate((node) => node === document.activeElement));
    assert.equal((await state()).calls.urls.length, 0);
    await verify(
        'trusted-keyboard-open-cancel-tab-shift-tab-escape-restored-focus-no-allocation'
    );
    await trigger().click();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal((await state()).calls.urls.length, 0);
    await verify('pointer-cancel-no-allocation');
    await trigger().click();
    await replace({ count: 1, text: 'Current', filename: 'Current filename' });
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.waitForFunction(
        () => window.__csvExportProbe.snapshot().calls.texts.length === 1
    );
    assert.equal((await state()).calls.texts[0], "'=Header\nCurrent\n");
    assert.deepEqual((await state()).calls.filenames, ['Current filename']);
    await verify(
        'current-confirmation-data-exact-neutralization-and-lazy-url-cleanup'
    );
    await replace({ reloading: true });
    await trigger().click();
    await page.getByRole('alert').waitFor();
    assert.equal(await page.getByRole('alert').textContent(), 'Rows loading');
    assert.equal((await state()).calls.urls.length, 1);
    await verify('reload-preflight-no-url');
    await replace({ reloading: false, count: 0 });
    await trigger().click();
    assert.equal((await state()).calls.urls.length, 1);
    await verify('zero-row-no-op');
    await replace({ count: 99, text: 'Ninety nine' });
    await trigger().click();
    await page.waitForFunction(
        () => window.__csvExportProbe.snapshot().calls.texts.length === 2
    );
    assert.equal((await state()).calls.texts[1].split('\n').length, 101);
    await verify('ninety-nine-row-direct-attempt');
    await replace({ borrowed: true });
    assert.equal(await trigger().count(), 0);
    await verify('borrowed-grid-default-denial');
    await replace({ borrowed: false, count: 1, text: 'Explicit repeat' });
    await trigger().dblclick();
    await page.waitForFunction(
        () => window.__csvExportProbe.snapshot().calls.texts.length === 4
    );
    await verify('separate-explicit-attempts-without-singleflight');
    await replace({
        unmountAfterClick: true,
        text: 'Captured at allocation',
        filename: 'Captured filename',
    });
    await trigger().click();
    await page.waitForFunction(
        () => window.__csvExportProbe.snapshot().calls.texts.length === 5
    );
    assert.equal((await state()).calls.filenames.at(-1), 'Captured filename');
    assert.equal(
        (await state()).calls.texts.at(-1),
        "'=Header\nCaptured at allocation\n"
    );
    assert.equal(await trigger().count(), 0);
    await verify('allocated-attempt-completes-through-unmount');
    await replace({
        mounted: true,
        unmountAfterClick: false,
        clickFails: true,
    });
    await trigger().click();
    await page.getByRole('alert').waitFor();
    assert.equal(
        await page.getByRole('alert').textContent(),
        'CSV creation failed'
    );
    await page.waitForFunction(
        () =>
            window.__csvExportProbe.snapshot().calls.urls.length === 6 &&
            window.__csvExportProbe.snapshot().calls.revoked.length === 6
    );
    await verify('click-failure-exact-url-revocation-no-automatic-retry');
    const viewport = page.viewportSize();
    await replace({ count: 100, clickFails: false });
    await page.setViewportSize({ width: 390, height: 844 });
    await trigger().click();
    const box = await page.getByRole('dialog').boundingBox();
    assert(box && box.x >= 0 && box.x + box.width <= 390);
    assert(
        await page
            .getByRole('button', { name: 'Cancel', exact: true })
            .evaluate((node) => node === document.activeElement)
    );
    await page.keyboard.press('Escape');
    if (viewport) await page.setViewportSize(viewport);
    await verify('narrow-dialog-geometry-and-focus');
    const before = await state();
    await page.evaluate(() => window.__csvExportProbe.unmount());
    evidence.result = {
        groups,
        react: await page.evaluate(() => window.__csvExportProbe.react),
        urlCount: before.calls.urls.length,
        revokedCount: before.calls.revoked.length,
        networkRequests: before.calls.requests,
        cleanup: 'completed',
    };
    return evidence.result;
}
