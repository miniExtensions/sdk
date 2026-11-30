import assert from 'node:assert/strict';

// Same synthetic people and order as the retained read-only Grid fixture.
const zeta = { id: 'usrZeta', name: 'Zeta Person', email: 'z@example.invalid' };
const alpha = {
    id: 'usrAlpha',
    name: 'Alpha Person',
    email: 'a@example.invalid',
};
const fallback = {
    id: 'usrEmail',
    name: '',
    email: 'fallback@example.invalid',
};
const rows = [
    ['recTeam', 'Keep Team', [zeta, fallback, alpha, zeta]],
    ['recEmpty', 'Keep Empty', []],
    ['recNull', 'Keep Null', null],
    ['recOmitted', 'Keep Omitted', undefined],
    [
        'recNameless',
        'Keep Nameless',
        [{ id: 'usrNameless', name: '', email: '' }],
    ],
    ['recEmail', 'Keep Email', [fallback]],
    [
        'recNameOnly',
        'Keep name-only team',
        [
            { id: 'usrZeta', name: 'Zeta Person' },
            { id: 'usrAlpha', name: 'Alpha Person' },
        ],
    ],
    [
        'recMixedNames',
        'Keep mixed team',
        [
            { id: 'usrAlpha', name: 'Alpha Person' },
            fallback,
            zeta,
            { id: 'usrZeta', name: 'Zeta Person' },
        ],
    ],
];

export async function observePortalCollaboratorSummaries(
    mount,
    { makePortal, page, record }
) {
    const observations = [];
    for (const mode of ['plain', 'masked', 'retired']) {
        const portal = makePortal();
        const config =
            portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
        Object.assign(config, {
            allowEditingRecords: false,
            allowCreatingRecords: false,
            allowUsersToUnlinkRecords: false,
        });
        const selectedRows = mode === 'plain' ? rows : rows.slice(0, 1);
        const fields = [
            ['fldTeam', 'Collaborators', 'multipleCollaborators'],
            ['fldSingle', 'Single collaborator', 'singleCollaborator'],
        ].map(([id, name, type]) => ({
            id,
            name,
            isComputed: false,
            config: { type, options: { choices: [] } },
        }));
        const [title] =
            portal.payload.linkedRecordFieldIdToDetailFields.fld_children;
        const details = [
            { ...title, miniExtConfig: { readOnly: true } },
            ...fields.map(({ id, name }) => ({
                fieldId: id,
                fieldName: name,
                isHidden: false,
                fieldIsInEditingChildForm: false,
                childFormField: null,
                miniExtConfig: {
                    readOnly: true,
                    ...(id === 'fldTeam' && mode === 'masked'
                        ? { obscurePassword: true }
                        : {}),
                },
            })),
        ];
        const loaded = page(
            selectedRows.map(([id, name, team]) => ({
                ...record(id, name),
                fields: {
                    fld_title: name,
                    ...(team === undefined ? {} : { fldTeam: team }),
                    ...(id === 'recTeam' ? { fldSingle: zeta } : {}),
                },
            })),
            null,
            { customViewDetailFields: { fld_children: details } }
        );
        const tableData = loaded.tableIdsToLinkedTableStates.tbl_children;
        tableData.airtableFields = [tableData.airtableFields[0], ...fields];
        const original = structuredClone({ portal, loaded });
        const h = await mount({ portal, handlers: { list: () => loaded } });
        const document = h.window.document;
        const createElement = document.createElement;
        const clone = globalThis.structuredClone;
        let accepted;
        let reads = 0;
        let submits = 0;
        const cells = [];
        let restoreTeam;
        const root = h.view.node;
        const onSubmit = (event) => {
            submits++;
            event.preventDefault();
        };
        root.addEventListener('submit', onSubmit);
        globalThis.structuredClone = (value, options) => {
            const copy = clone(value, options);
            if (
                value?.detailFields?.some(
                    ({ fieldId }) => fieldId === 'fldTeam'
                )
            )
                accepted =
                    copy.tableIdsToLinkedTableStates.tbl_children
                        .recordIdsToAirtableRecords;
            return copy;
        };
        document.createElement = function (tag, ...args) {
            const node = createElement.call(this, tag, ...args);
            if (tag === 'tbody') {
                assert(
                    accepted?.recTeam,
                    'The starter accepted the returned physical team detail.'
                );
                if (mode !== 'plain') {
                    const fields = accepted.recTeam.fields;
                    const team = Object.getOwnPropertyDescriptor(
                        fields,
                        'fldTeam'
                    );
                    assert(team);
                    restoreTeam = () =>
                        Object.defineProperty(fields, 'fldTeam', team);
                    Object.defineProperty(fields, 'fldTeam', {
                        get() {
                            reads++;
                            return team.value;
                        },
                    });
                }
            } else if (tag === 'td') {
                // Retire after the title is formatted, before the team's value is read.
                if (mode === 'retired' && cells.length === 0)
                    h.switchOwner('visitor_B');
                cells.push(node);
                // The filter/sort setup may clone again after display. Observe cell reads only.
                if (cells.length === selectedRows.length * 4) {
                    restoreTeam?.();
                    restoreTeam = undefined;
                }
            }
            return node;
        };
        try {
            assert.deepEqual(h.calls, []);
            await h.click('Load records');
            const calls = h.calls.map(({ operation, input }) => [
                operation,
                input.portalFieldId,
            ]);
            assert.deepEqual(calls, [['list', 'fld_children']], mode);
            assert.deepEqual(h.failures, [], mode);
            assert.deepEqual(h.networkAttempts, [], mode);
            assert.deepEqual(h.handoffs, [], mode);
            assert.equal(submits, 0, mode);
            assert.equal(root.querySelector('form'), null, mode);
            assert(
                ![...root.querySelectorAll('button')].some((button) =>
                    ['Edit cell', 'Open Form'].includes(
                        button.textContent.trim()
                    )
                ),
                mode
            );
            assert.deepEqual({ portal, loaded }, original, mode);

            const table = root.querySelector('table');
            let observedRows;
            if (mode === 'retired') {
                assert.equal(table, null);
                assert.equal(cells[0].textContent, 'Keep Team');
                assert.equal(cells[1].textContent, 'Value unavailable');
                assert.equal(cells[1].isConnected, false);
                assert.doesNotMatch(
                    root.textContent,
                    /Zeta Person|fallback@example\.invalid/
                );
                observedRows = [];
            } else {
                assert.deepEqual(
                    [...table.querySelectorAll('th')].map(
                        (cell) => cell.textContent
                    ),
                    ['Title', 'Collaborators', 'Single collaborator', 'Actions']
                );
                observedRows = [...table.querySelectorAll('tbody tr')].map(
                    (row) => {
                        const [title, team, single] = row.cells;
                        assert.equal(team.title, '');
                        return [
                            row.dataset.recordId,
                            title.textContent,
                            team.textContent,
                            single.textContent,
                        ];
                    }
                );
                assert.deepEqual(
                    observedRows.map(([id, title]) => [id, title]),
                    selectedRows.map(([id, title]) => [id, title])
                );
                assert.equal(observedRows[0][3], 'Zeta Person');
            }
            if (mode !== 'plain') assert.equal(reads, 0, mode);
            if (mode === 'masked') {
                assert.equal(observedRows[0][2], '••••••••');
                assert.doesNotMatch(
                    table.rows[1].cells[1].outerHTML,
                    /Zeta Person|usrZeta|example\.invalid/
                );
            }
            observations.push({
                mode,
                rows: observedRows,
                retiredCell: mode === 'retired' ? cells[1].textContent : null,
                calls,
                teamReads: mode === 'plain' ? null : reads,
                network: h.networkAttempts.length,
                editorOpens: h.handoffs.length,
                writes: calls.filter(
                    ([operation]) =>
                        operation === 'grid' || operation === 'unlink'
                ).length,
                submits,
                sourceUnchanged: true,
            });
        } finally {
            globalThis.structuredClone = clone;
            delete document.createElement;
            restoreTeam?.();
            root.removeEventListener('submit', onSubmit);
            await h.dispose();
            root.remove();
        }
        assert.equal(root.isConnected, false);
        observations.at(-1).disposed = true;
    }
    return observations;
}
