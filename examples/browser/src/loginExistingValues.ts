import {
    AirtableFieldType,
    type LoginPageResult,
    type RuntimeSession,
} from '@miniextensions/sdk';
import { shouldMaskLoginFieldInput } from '@miniextensions/sdk/auth';
import {
    createSelectionModel,
    type SelectionOption,
    type SelectionRequest,
    type SelectionState,
} from '@miniextensions/sdk/ui';
import { button, element, labeled } from './dom.js';

type LoginField = LoginPageResult['payload']['fieldNamesToSchemas'][string];

const eligible = (schema: LoginField): boolean => {
    const config = schema.miniExtConfig;
    return (
        schema.fieldType === schema.airtableField.config.type &&
        schema.fieldType !== AirtableFieldType.MULTIPLE_RECORD_LINKS &&
        config != null &&
        'allowSearchFromExistingValuesInLogin' in config &&
        config.allowSearchFromExistingValuesInLogin === true &&
        !shouldMaskLoginFieldInput(schema)
    );
};

export function loginExistingValuesField(
    page: LoginPageResult,
    name: string
): string | null {
    const payload = page.payload;
    if (
        payload.publicFields.type !== 'form' ||
        typeof page.extensionId !== 'string' ||
        page.extensionId === '' ||
        !Object.hasOwn(payload.fieldNamesToSchemas, name) ||
        payload.loginFieldNames.filter((fieldName) => fieldName === name)
            .length !== 1
    )
        return null;
    const schema = payload.fieldNamesToSchemas[name];
    const id = schema?.airtableField.id;
    if (
        !schema ||
        typeof id !== 'string' ||
        id === '' ||
        schema.airtableField.name !== name ||
        payload.loginFieldIds.filter((fieldId) => fieldId === id).length !==
            1 ||
        !Object.hasOwn(payload.fieldIdsToSchemas, id) ||
        !eligible(schema)
    )
        return null;
    const byId = payload.fieldIdsToSchemas[id];
    return byId?.airtableField.id === id &&
        byId.airtableField.name === name &&
        byId.fieldType === schema.fieldType &&
        eligible(byId)
        ? id
        : null;
}

type LookupOwner = {
    apiOrigin: string;
    extensionId: string;
    fieldId: string;
    session: RuntimeSession;
    isCurrent(): boolean;
};

async function readValues(
    owner: LookupOwner,
    { searchTerm, offset, signal }: SelectionRequest
): Promise<{ values: string[]; offset: string | null }> {
    signal.throwIfAborted();
    const url = new URL('/api/v1', owner.apiOrigin);
    url.searchParams.set('route', 'fetchRecordsForLoginField');
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        cache: 'no-store',
        signal,
        body: JSON.stringify({
            fieldId: owner.fieldId,
            extensionId: owner.extensionId,
            searchTerm,
            offset: offset ?? undefined,
            viewMode: 'published',
            miniExtStorageV4: owner.session,
        }),
    });
    const body: unknown = await response.json();
    signal.throwIfAborted();
    if (
        !response.ok ||
        body == null ||
        typeof body !== 'object' ||
        ('error' in body && body.error === true) ||
        !('recordsStringValues' in body) ||
        !Array.isArray(body.recordsStringValues) ||
        !body.recordsStringValues.every((value) => typeof value === 'string')
    )
        throw new Error('Could not load values.');
    const cursor = 'offset' in body ? body.offset : null;
    if (cursor != null && typeof cursor !== 'string')
        throw new Error('Could not load values.');
    return { values: body.recordsStringValues, offset: cursor ?? null };
}

let nextPickerId = 0;

// The starter uses the same paged selection model as the React Login picker.
export function loginExistingValuesPicker(
    owner: LookupOwner,
    name: string,
    host: HTMLElement,
    select: (value: string) => void
) {
    let retire: ((returnFocus: boolean) => void) | null = null;
    const isCurrent = () => opener.isConnected && owner.isCurrent();
    const opener = button('Search', () => {
        if (!isCurrent() || retire || host.querySelector('dialog[open]'))
            return;

        const dialog = element('dialog');
        dialog.setAttribute('aria-label', `Existing values for ${name}`);
        const search = element('input');
        search.type = 'search';
        search.setAttribute('role', 'combobox');
        search.setAttribute('aria-autocomplete', 'list');
        search.setAttribute('aria-expanded', 'true');
        const list = element('ul');
        list.id = `login-existing-values-${++nextPickerId}`;
        list.setAttribute('role', 'listbox');
        list.setAttribute('aria-label', 'Matching values');
        search.setAttribute('aria-controls', list.id);
        const feedback = element('p', '', 'hint');
        feedback.setAttribute('role', 'status');
        let occurrence = 0;
        let active: string | undefined;
        let options: readonly SelectionOption[] = [];
        let unsubscribe = () => {};
        const ownsLookup = () =>
            retire === finish && dialog.isConnected && isCurrent();
        const model = createSelectionModel({
            readOnly: true,
            loadOptions: Object.assign(
                async (request: SelectionRequest) => {
                    if (!ownsLookup()) return { options: [], offset: null };
                    const page = await readValues(owner, request);
                    return {
                        options: page.values.map((label) => ({
                            value: String(++occurrence),
                            label,
                        })),
                        offset: page.offset,
                    };
                },
                { isCurrent: ownsLookup }
            ),
        });
        function finish(returnFocus: boolean) {
            if (retire !== finish) return;
            retire = null;
            unsubscribe();
            model.destroy();
            if (returnFocus && isCurrent() && dialog.open) dialog.close();
            dialog.remove();
            if (returnFocus && isCurrent()) opener.focus();
        }
        const choose = (option: SelectionOption) => {
            if (!ownsLookup() || !options.includes(option)) return;
            select(option.label);
            finish(true);
        };
        const more = button('Load more', () => {
            if (ownsLookup()) void model.loadMore();
        });
        const retry = button('Retry', () => {
            if (ownsLookup()) void model.reload();
        });
        const optionId = (id: string) => `${list.id}-${id}`;
        const highlight = () => {
            if (active === undefined)
                search.removeAttribute('aria-activedescendant');
            else search.setAttribute('aria-activedescendant', optionId(active));
            for (const choice of list.querySelectorAll('[role="option"]'))
                choice.setAttribute(
                    'aria-selected',
                    String(
                        active !== undefined && choice.id === optionId(active)
                    )
                );
        };
        const paint = (state: SelectionState) => {
            if (!ownsLookup()) return;
            options = state.options;
            if (!options.some((option) => option.value === active))
                active = undefined;
            list.replaceChildren(
                ...options.map((option) => {
                    const item = element('li');
                    item.setAttribute('role', 'presentation');
                    const choice = button(option.label, () => choose(option));
                    if (option.label.trim() === '')
                        choice.setAttribute('aria-label', 'Blank value');
                    choice.id = optionId(option.value);
                    choice.setAttribute('role', 'option');
                    choice.tabIndex = -1;
                    choice.style.whiteSpace = 'pre-wrap';
                    item.append(choice);
                    return item;
                })
            );
            highlight();
            more.hidden = state.offset === null;
            more.disabled = state.loading;
            retry.hidden = state.error === null;
            feedback.textContent = state.loading
                ? 'Loading values…'
                : state.error !== null
                  ? 'Could not load values.'
                  : options.length === 0
                    ? 'No matching values.'
                    : '';
        };
        search.addEventListener('input', () => {
            if (!ownsLookup()) return;
            active = undefined;
            void model.setSearchTerm(search.value);
        });
        search.addEventListener('keydown', (event) => {
            if (!ownsLookup()) return;
            const index = options.findIndex(
                (option) => option.value === active
            );
            if (event.key === 'Enter') {
                event.preventDefault();
                const option = options[index];
                if (option) choose(option);
            } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                if (options.length === 0) return;
                const next =
                    event.key === 'ArrowDown'
                        ? (index + 1) % options.length
                        : (index <= 0 ? options.length : index) - 1;
                active = options[next]?.value;
                highlight();
                if (active !== undefined)
                    document
                        .getElementById(optionId(active))
                        ?.scrollIntoView({ block: 'nearest' });
            }
        });
        dialog.addEventListener('cancel', (event) => {
            event.preventDefault();
            finish(true);
        });
        dialog.append(
            element('h2', `Existing values for ${name}`),
            labeled('Search existing values', search),
            feedback,
            list,
            more,
            retry,
            button('Close', () => finish(true))
        );
        retire = finish;
        host.append(dialog);
        unsubscribe = model.subscribe(paint);
        opener.focus();
        if (!ownsLookup()) {
            finish(false);
            return;
        }
        dialog.showModal();
        search.focus();
        void model.reload();
    });
    opener.setAttribute('aria-label', `Search ${name}`);
    opener.setAttribute('aria-haspopup', 'dialog');
    opener.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && event.repeat) event.preventDefault();
    });
    return {
        node: opener,
        cancel: () => retire?.(false),
        destroy() {
            opener.remove();
            retire?.(false);
        },
    };
}
