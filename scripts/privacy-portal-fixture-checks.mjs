import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Read the published-shape Portal responses from the generated fixture. */
export async function assertGeneratedPortalPrivacyFixture(directory) {
    const { createPrivacyFixture } = await import(
        pathToFileURL(resolve(directory, 'fixture.js')).href
    );
    const fixture = createPrivacyFixture('portal');
    const read = async (route, input) => {
        const url = new URL('https://synthetic-sdk.invalid');
        url.searchParams.set('route', route);
        url.searchParams.set('input', JSON.stringify(input));
        const response = await fixture.fetch(url.href, {
            method: 'GET',
            credentials: 'omit',
        });
        assert.equal(response.status, 200, route);
        return response.json();
    };

    const { payload } = fixture.portalPage();
    const portalFieldId = 'fld_children_synthetic';
    const { airtableField, miniExtConfig } =
        payload.fieldIdsToSchemas[portalFieldId];
    const { linkedTableId } = airtableField.config.options;
    const listRoute = 'fetchRecordsForLinkedTableOnPortal';
    const list = await read(listRoute, {
        extensionAccessToken: payload.extensionAccessToken,
        portalFieldId,
        selectedCustomViewId: miniExtConfig.customViews[0].id,
        airtableOffset: null,
    });
    const fieldId = 'fld_plain_synthetic';
    const { recordIdsToAirtableRecords: records } =
        list.tableIdsToLinkedTableStates[linkedTableId];
    const detail = payload.linkedRecordFieldIdToDetailFields[
        portalFieldId
    ].find((entry) => entry.fieldId === fieldId);
    const recordId = 'rec_private_synthetic';
    const childRoute = 'fetchExtensionForEndUser';
    const child = await read(childRoute, {
        childExtensionInfo: {
            childExtensionId: miniExtConfig.extensionIdForEditing,
            accessType: {
                type: 'edit',
                childExtensionRecordId: recordId,
                childExtensionFieldId: null,
            },
        },
        childExtensionAccessData: {
            fieldIdUsedToAccessExtension: portalFieldId,
            parentExtensionAccessToken: payload.extensionAccessToken,
        },
    });

    assert.deepEqual(
        {
            masked: detail?.miniExtConfig.obscurePassword,
            nativeValue: records.rec_empty_synthetic.fields[fieldId],
            childEditTableId: child.payload.publicFields?.state?.tableId,
        },
        { masked: true, nativeValue: '', childEditTableId: linkedTableId }
    );
    assert.equal(child.extensionScreen, 'form_loaded');
    assert.equal(child.extensionId, miniExtConfig.extensionIdForEditing);
    assert.equal(child.payload.formRecord.tableId, linkedTableId);
    assert.equal(child.payload.formRecord.recordId, recordId);
    assert.deepEqual(
        fixture.state.calls.map(({ method, route }) => [method, route]),
        [
            ['GET', listRoute],
            ['GET', childRoute],
        ]
    );
    assert.deepEqual(fixture.state.unexpected, []);
}
