import {
    FormDraftStore,
    type FormDraftHandle,
    type FormDraftScope,
} from '@miniextensions/sdk/forms';
import { samePortalDuplicateValue } from './portalDuplicate.js';

export { FormDraftStore };
export type {
    ParentFormDraftScope,
    FormDraftScope,
    FormDraftHandle,
    FormDraftSnapshot,
    DraftSelectChoice,
} from '@miniextensions/sdk/forms';

type DuplicateDraftOpening<Value> = {
    sourceRecordId: string;
    loadVersion: number;
    retainedFieldIds: readonly string[];
    open(store: FormDraftStore<Value>): FormDraftHandle;
    eligibleEdits(
        fresh: Readonly<Record<string, Value>>,
        edits: ReadonlyArray<readonly [fieldId: string, value: Value]>
    ): readonly string[];
};

type DuplicateDrafts<Value> = {
    store: FormDraftStore<Value>;
    openings: WeakMap<
        FormDraftHandle,
        { loadVersion: number; seed: ReadonlyMap<string, Value | undefined> }
    >;
};

/** Reopen an accepted Edit with outstanding dirty fields and any later writes. */
class OrdinaryFormDraftStore<Value> extends FormDraftStore<Value> {
    private readonly writes = new WeakMap<
        FormDraftHandle,
        Map<string, number>
    >();

    override write(
        handle: FormDraftHandle,
        fieldId: string,
        value: Value
    ): boolean {
        if (!super.write(handle, fieldId, value)) return false;
        let fields = this.writes.get(handle);
        if (!fields) this.writes.set(handle, (fields = new Map()));
        fields.set(fieldId, this.revision(handle)!);
        return true;
    }

    fieldEditRevisions(handle: FormDraftHandle): ReadonlyMap<string, number> {
        return new Map(this.writes.get(handle));
    }

    reopenSavedEdit(
        handle: FormDraftHandle,
        submittedRevision: number,
        scope: FormDraftScope,
        accepted: Readonly<Record<string, Value>>,
        fieldIds: readonly string[],
        dirtyFieldIds: readonly string[] = []
    ): FormDraftHandle | null {
        const draft = this.snapshot(handle);
        if (draft === null) return null;
        const revisions = this.writes.get(handle);
        const choices = fieldIds.map(
            (id) => [id, this.choices(handle, id)] as const
        );
        this.discard(handle);
        const next = this.open(scope, accepted, dirtyFieldIds);
        for (const [id, options] of choices)
            for (const option of options) this.addChoice(next, id, option);
        // A repeated or reverted value is still a later edit.
        for (const id of draft.dirtyFieldIds)
            if (
                (revisions?.get(id) ?? 0) > submittedRevision &&
                Object.hasOwn(draft.data, id)
            )
                this.write(next, id, draft.data[id]!);
        return next;
    }
}

/** Keep presentation purposes separate without changing the Form's wire scope. */
export function createBrowserFormDraftStores<Value>() {
    const ordinary = new OrdinaryFormDraftStore<Value>();
    const duplicates = new Map<string, DuplicateDrafts<Value>>();
    return {
        ordinary,
        openDuplicate(options: DuplicateDraftOpening<Value>) {
            let duplicate = duplicates.get(options.sourceRecordId);
            if (!duplicate) {
                duplicate = {
                    store: new FormDraftStore<Value>(),
                    openings: new WeakMap(),
                };
                duplicates.set(options.sourceRecordId, duplicate);
            }
            const { store, openings } = duplicate;
            let handle = options.open(store);
            const previous = openings.get(handle);
            if (previous?.loadVersion === options.loadVersion)
                return { store, handle };
            const edited: Array<readonly [string, Value]> = [];
            if (previous) {
                const snapshot = store.snapshot(handle);
                const allowed = new Set(options.retainedFieldIds);
                for (const fieldId of snapshot?.dirtyFieldIds ?? []) {
                    if (
                        !allowed.has(fieldId) ||
                        !previous.seed.has(fieldId) ||
                        !snapshot ||
                        !Object.hasOwn(snapshot.data, fieldId)
                    )
                        continue;
                    const value = snapshot.data[fieldId];
                    // Values seeded by the previous response must not override
                    // a fresh response, even when snapshots clone the array.
                    if (
                        !samePortalDuplicateValue(
                            value,
                            previous.seed.get(fieldId)
                        )
                    )
                        edited.push([fieldId, value]);
                }
                store.discard(handle);
                handle = options.open(store);
            }
            const fresh: Readonly<Record<string, Value>> =
                store.snapshot(handle)?.data ?? {};
            const seed = new Map(
                options.retainedFieldIds.map((fieldId) => [
                    fieldId,
                    Object.hasOwn(fresh, fieldId) ? fresh[fieldId] : undefined,
                ])
            );
            openings.set(handle, { loadVersion: options.loadVersion, seed });
            if (edited.length !== 0) {
                const eligible = new Set(options.eligibleEdits(fresh, edited));
                for (const [fieldId, value] of edited)
                    if (
                        eligible.has(fieldId) &&
                        !samePortalDuplicateValue(value, seed.get(fieldId))
                    )
                        store.write(handle, fieldId, value);
            }
            return { store, handle };
        },
        clear() {
            ordinary.clear();
            for (const { store } of duplicates.values()) store.clear();
            duplicates.clear();
        },
    };
}
