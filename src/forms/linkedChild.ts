import type {
    AirtableValue,
    FormLoadedResult,
    MiniExtensionsClient,
    LoadExtensionInput,
} from '../runtime/types.js';
import type { FormFieldBindings } from './bindings.js';
import { FormDraftStore, type FormDraftHandle } from './drafts.js';
import type { FormOwnerScope, FormSaveLifecycle } from './controller.js';
import { captureFormControllerDraftRevision } from './controller.js';
import type { NormalizedFormSaveResult, FormSaveOptions } from './helpers.js';
import {
    createFormPageOwner,
    FormPageError,
    type FormPageOwner,
    type FormPageOwnerOptions,
} from './pages.js';
import { withFormSaveAdmission } from './saveAdmission.js';
import {
    RecoveryJournal,
    type RecoveryAttempt,
    type RecoveryScope,
} from './recovery.js';
import { normalizeFormLeaseLoaded } from '../ui/formLease.js';
import {
    resolveLinkedChildCreatePolicy,
    reconcileLinkedChildCreate,
    resolveLinkedChildEditPolicy,
    reconcileLinkedChildEdit,
    type LinkedChildEditPolicy,
    type LinkedChildCreatePolicy,
} from './linkedChildPolicy.js';

export type FormLinkedChildRecovery = {
    journal: RecoveryJournal;
    loadVersion: number;
    /** Optional final Review presentation; omission preserves configured-Review refusal. */
    review?: FormPageOwnerOptions['review'];
};
export type FormLinkedChildSnapshot = {
    revision: number;
    phase:
        | 'idle'
        | 'loading'
        | 'ready'
        | 'saving'
        | 'saved'
        | 'error'
        | 'unknown'
        | 'closed'
        | 'retired'
        | 'unavailable';
    canCreate: boolean;
    /** Ordered unique displayed native IDs; this is UI eligibility, not server authorization. */
    editableRecordIds: readonly string[];
    intent: { type: 'create' } | { type: 'edit'; recordId: string } | null;
    /** Borrowed by rendering; unmount must not destroy these owned resources. */
    child: FormFieldBindings | null;
    pages: FormPageOwner | null;
    completion: 'none' | 'reconciled' | 'saved-not-reconciled';
    error: string | null;
};
export type FormLinkedChildOwner = {
    getSnapshot(): FormLinkedChildSnapshot;
    subscribe(
        listener: (snapshot: FormLinkedChildSnapshot) => void
    ): () => void;
    /** Explicit configured child load; never reads because a renderer mounted. */
    openCreate(options?: {
        signal?: AbortSignal;
        clientTimeZone?: string;
    }): Promise<boolean>;
    openEdit(
        recordId: string,
        renderedRevision: number,
        options?: { signal?: AbortSignal; clientTimeZone?: string }
    ): Promise<boolean>;
    /** Call only after the admitted Edit child content is presented. Abort when its presenter retires. */
    acknowledgeEditPresentation(
        renderedRevision: number,
        child: FormFieldBindings,
        signal: AbortSignal
    ): boolean;
    /** Captured rendered revision; existing page validation and Form Save remain authoritative. */
    save(
        renderedRevision: number,
        options?: { signal?: AbortSignal }
    ): Promise<NormalizedFormSaveResult>;
    /**
     * Close a ready Edit after the caller's confirmation. A dirty draft can
     * resume only through an explicit Edit of the same selected record.
     */
    closeEdit(renderedRevision: number): boolean;
    /** Close cancels this intent only. A dispatched outcome is never replayed. */
    close(): void;
};

type InternalOptions = FormLinkedChildRecovery & {
    form: FormFieldBindings;
    fieldId: string;
    parentHandle: FormDraftHandle;
    client: MiniExtensionsClient;
    getClient(): MiniExtensionsClient;
    getScope(): FormOwnerScope;
    configurationRevision(): string | number;
    parentCurrent(): boolean;
    portalEditCurrent: (() => boolean) | null;
    canAccept(): boolean;
    /** Observation lease permits readonly child Edit; native writes keep their own admission. */
    canObserve(): boolean;
    createChild(options: {
        loaded: FormLoadedResult;
        saveOptions: FormSaveOptions;
        store: FormDraftStore<AirtableValue>;
        isCurrent(): boolean;
        canWrite?: () => boolean;
    }): FormFieldBindings;
    /** Guarded native write and private receipt bookkeeping before publication. */
    commit(
        value: AirtableValue,
        expectedDraftRevision: number,
        afterCommit: () => void,
        isCurrent: () => boolean,
        unchanged?: boolean,
        readonlyNoop?: boolean
    ): boolean;
    prepareCreated(
        result: Extract<NormalizedFormSaveResult, { type: 'saved' }>
    ): (() => void) | null;
    prepareEdited(
        result: Extract<NormalizedFormSaveResult, { type: 'saved' }>
    ): (() => void) | null;
    creditEditPresentation(
        recordId: string,
        configuration: string | number,
        presentationCurrent: () => boolean
    ): boolean;
    changed(): void;
};
const parentIds = new WeakMap<FormDraftHandle, number>();
let parentSequence = 0;
const parentIdentity = (handle: FormDraftHandle) => {
    let id = parentIds.get(handle);
    if (id === undefined) parentIds.set(handle, (id = ++parentSequence));
    return id;
};
const sameSession = (
    a: ReturnType<MiniExtensionsClient['getSession']>,
    b: ReturnType<MiniExtensionsClient['getSession']>
) =>
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((key) => Object.hasOwn(b, key) && a[key] === b[key]);

// This coordinator has no child cascade owner. Never submit an invented empty
// filtering map for configured child dependencies, including hidden/read-only fields.
const hasUnsupportedChildLinkedFilters = (loaded: FormLoadedResult) =>
    Object.values(loaded.payload.fieldIdsToSchemas).some((schema) => {
        if (schema.fieldType !== 'multipleRecordLinks') return false;
        const config = schema.miniExtConfig;
        if (config == null) return false;
        if (typeof config !== 'object' || Array.isArray(config)) return true;
        const toggle =
            'dynamicFilteringToggle' in config
                ? config.dynamicFilteringToggle
                : undefined;
        const filters =
            'conditionalLinkedRecordFilterFields' in config
                ? config.conditionalLinkedRecordFilterFields
                : undefined;
        return (
            toggle === true ||
            (toggle != null && typeof toggle !== 'boolean') ||
            (filters != null &&
                (!Array.isArray(filters) || filters.length !== 0))
        );
    });

/** Internal configured child coordinator. There is no caller receipt or exemption channel. */
export function createFormLinkedChildOwner(
    options: InternalOptions
): FormLinkedChildOwner & {
    blocksForm(): boolean;
    dispose(): void;
} {
    if (!Number.isSafeInteger(options.loadVersion) || options.loadVersion < 0)
        throw new TypeError('A nonnegative accepted load version is required.');
    const parent = options.form.getLoaded();
    const canEditParent =
        !parent.payload.hasParentExtension ||
        options.portalEditCurrent !== null;
    const initial = options.form.controller.getState();
    const config = options.configurationRevision();
    const parentKey = JSON.stringify(normalizeFormLeaseLoaded(parent));
    const session = { ...options.client.getSession() };
    const physical =
        parent.payload.fieldIdsToSchemas[options.fieldId]?.airtableField.config;
    const scope: RecoveryScope = {
        owner: JSON.stringify([
            'form-child',
            parentIdentity(options.parentHandle),
            initial.ownerScope.ownerId,
        ]),
        parentFieldId: options.fieldId,
        tableId:
            physical?.type === 'multipleRecordLinks'
                ? physical.options.linkedTableId
                : null,
        childExtensionId: '',
        context: 'modal',
    };
    let disposed = false,
        parentRetired = false,
        generation = 0,
        revision = 0;
    let phase: FormLinkedChildSnapshot['phase'] = 'idle';
    let completion: FormLinkedChildSnapshot['completion'] = 'none';
    let error: string | null = null;
    let activeLoad: AbortController | null = null;
    let observePendingNestedSelection: (() => void) | null = null;
    let saving = false;
    const ownedAttempts = new Set<RecoveryAttempt>();
    type Intent = {
        generation: number;
        plan: LinkedChildCreatePolicy | LinkedChildEditPolicy;
        recordId: string | null;
        loaded: FormLoadedResult;
        fields: FormFieldBindings;
        pages: FormPageOwner | null;
        current: boolean;
        attempt: RecoveryAttempt | null;
        receipt: Extract<NormalizedFormSaveResult, { type: 'saved' }> | null;
        reconciled: boolean;
        saveOptions: FormSaveOptions;
        store: FormDraftStore<AirtableValue>;
        stops: (() => void)[];
        released: boolean;
        reviewSignal: AbortSignal | null;
    };
    let intent: Intent | null = null;
    let retainedEdit:
        | (Pick<Intent, 'loaded' | 'saveOptions' | 'store'> & {
              recordId: string;
          })
        | null = null;
    let lastRecordId: string | null = null;
    const listeners = new Set<(snapshot: FormLinkedChildSnapshot) => void>();
    let notifying = false,
        notifyPending = false;
    const retirePresentation = () => {
        parentRetired = true;
        retainedEdit = null;
        // Cancel presentation promptly, but retain a dispatched Save's receipt lease.
        if (intent?.reviewSignal) intent.pages?.dispose();
        if (options.portalEditCurrent !== null && intent && !saving)
            release(intent);
    };
    const parentCurrent = () => {
        if (disposed || parentRetired) return false;
        try {
            const before = options.form.controller.getState();
            const live =
                options.parentCurrent() &&
                (options.portalEditCurrent?.() ?? true);
            const after = options.form.controller.getState();
            if (
                !live ||
                before.epoch !== initial.epoch ||
                after.epoch !== initial.epoch ||
                before.contextRevision !== initial.contextRevision ||
                after.contextRevision !== initial.contextRevision ||
                !after.draft ||
                ['stale', 'disposed'].includes(after.status) ||
                options.configurationRevision() !== config ||
                options.getClient() !== options.client ||
                !sameSession(session, options.client.getSession()) ||
                JSON.stringify(
                    normalizeFormLeaseLoaded(options.form.getLoaded())
                ) !== parentKey ||
                disposed ||
                parentRetired
            )
                retirePresentation();
        } catch {
            retirePresentation();
        }
        return !parentRetired && !disposed;
    };
    const ownsIntent = (candidate: Intent) =>
        candidate.current &&
        candidate === intent &&
        candidate.generation === generation;
    const childCurrent = (candidate: Intent) =>
        ownsIntent(candidate) &&
        options.getClient() === options.client &&
        sameSession(session, options.client.getSession()) &&
        ownsIntent(candidate);
    const nestedPresentationCurrent = () =>
        options.portalEditCurrent === null || saving || parentCurrent();
    const policy = () => {
        try {
            const data = options.form.controller.getState().draft?.data;
            if (!data) return null;
            return resolveLinkedChildCreatePolicy({
                loaded: parent,
                fieldId: options.fieldId,
                data,
                linkedRecords: options.form
                    .linkedRecords(options.fieldId)
                    .getSnapshot(),
            });
        } catch {
            return null;
        }
    };
    const blocking = (
        recordId: string | null = intent?.recordId ?? lastRecordId
    ) => options.journal.blocking(scope, recordId) !== undefined;
    const canCreate = () => {
        try {
            const admissionGeneration = generation;
            if (
                parent.payload.hasParentExtension ||
                !parentCurrent() ||
                activeLoad ||
                saving ||
                blocking(null) ||
                (intent && !['saved', 'closed', 'error'].includes(phase)) ||
                completion === 'saved-not-reconciled' ||
                !options.canAccept()
            )
                return false;
            const p = policy();
            return (
                p?.type === 'available' &&
                parentCurrent() &&
                admissionGeneration === generation &&
                !activeLoad &&
                !saving &&
                !disposed &&
                !parentRetired &&
                (!intent || ['saved', 'closed', 'error'].includes(phase))
            );
        } catch {
            // Eligibility callbacks are application code. A refusal must not leak
            // the constructor's subscription or launch a load.
            return false;
        }
    };
    const editPolicy = (recordId: string) => {
        const data = options.form.controller.getState().draft?.data;
        if (!data) return null;
        return resolveLinkedChildEditPolicy({
            loaded: parent,
            fieldId: options.fieldId,
            recordId,
            data,
            linkedRecords: options.form
                .linkedRecords(options.fieldId)
                .getSnapshot(),
        });
    };
    const isSelected = (recordId: string) => {
        const value =
            options.form.controller.getState().draft?.data[options.fieldId];
        return Array.isArray(value) && value.includes(recordId);
    };
    const editableIds = (): string[] => {
        try {
            const ticket = generation;
            if (
                !canEditParent ||
                !parentCurrent() ||
                activeLoad ||
                saving ||
                (intent && !['saved', 'closed', 'error'].includes(phase)) ||
                completion === 'saved-not-reconciled' ||
                !options.canObserve()
            )
                return [];
            const state = options.form
                .linkedRecords(options.fieldId)
                .getSnapshot();
            const ids = [
                ...new Set(state.selectedRecords.map((record) => record.id)),
            ];
            const allowed = ids.filter(
                (id) => editPolicy(id)?.type === 'available' && !blocking(id)
            );
            return parentCurrent() &&
                ticket === generation &&
                !activeLoad &&
                !saving &&
                !disposed &&
                !parentRetired
                ? allowed
                : [];
        } catch {
            return [];
        }
    };
    const snapshot = (): FormLinkedChildSnapshot => {
        const live = parentCurrent();
        if (retainedEdit && (!live || !isSelected(retainedEdit.recordId)))
            retainedEdit = null;
        const p = live ? policy() : null;
        const unavailable =
            live &&
            !intent &&
            !activeLoad &&
            !saving &&
            (!canEditParent || p?.type === 'unavailable' || !p) &&
            editableIds().length === 0;
        return {
            revision,
            phase: !live ? 'retired' : unavailable ? 'unavailable' : phase,
            canCreate: canCreate(),
            editableRecordIds: editableIds(),
            intent:
                live && intent?.current
                    ? intent.recordId === null
                        ? { type: 'create' }
                        : { type: 'edit', recordId: intent.recordId }
                    : null,
            child: live && intent?.current ? intent.fields : null,
            pages: live && intent?.current ? intent.pages : null,
            completion,
            error: unavailable
                ? 'This configured child flow is unsupported or unavailable.'
                : error,
        };
    };
    const emit = () => {
        revision++;
        notifyPending = true;
        if (notifying) return;
        notifying = true;
        try {
            // Bound application reentry; mutation owners are independent of delivery.
            for (let rounds = 0; notifyPending && rounds < 8; rounds++) {
                notifyPending = false;
                const value = snapshot();
                for (const listener of [...listeners]) {
                    if (!listeners.has(listener)) continue;
                    try {
                        listener({ ...value });
                    } catch {
                        /* Rendering does not own the operation. */
                    }
                }
            }
        } finally {
            notifying = false;
        }
    };
    const release = (old: Intent) => {
        if (old.released) return;
        old.released = true;
        old.current = false;
        try {
            for (const stop of old.stops.splice(0)) stop();
        } finally {
            try {
                old.pages?.dispose();
            } finally {
                old.fields.destroy();
            }
        }
    };
    const requireParent = (candidate: Intent) => {
        const edit = candidate.recordId !== null;
        if (
            !parentCurrent() ||
            !(edit ? options.canObserve() : options.canAccept())
        )
            throw Error('This parent Form is no longer available.');
        // Accepted edit authority binds the child token/record. Current selection
        // and CREATE capacity are not Save authority; reconciliation is separate.
        if (!edit) {
            const fresh = policy();
            if (
                !fresh ||
                fresh.type !== 'available' ||
                fresh.childExtensionId !== candidate.plan.childExtensionId ||
                fresh.linkedTableId !== candidate.plan.linkedTableId
            )
                throw Error(
                    'This configured child creation is no longer available.'
                );
        }
        if (!parentCurrent() || !ownsIntent(candidate))
            throw Error('This child intent is stale.');
    };
    let stopParent = () => {};
    let stopField = () => {};
    let stopRich = () => {};
    let observedFacet: ReturnType<FormFieldBindings['linkedRecords']> | null =
        null;
    const open = async (
        plan: LinkedChildCreatePolicy | LinkedChildEditPolicy,
        recordId: string | null,
        request: { signal?: AbortSignal; clientTimeZone?: string }
    ): Promise<boolean> => {
        const retainedAtOpen = retainedEdit;
        const resume =
            retainedAtOpen &&
            recordId === retainedAtOpen.recordId &&
            retainedAtOpen.loaded.extensionId === plan.childExtensionId &&
            retainedAtOpen.loaded.payload.publicFields.state.tableId ===
                plan.linkedTableId
                ? retainedAtOpen
                : null;
        const ticket = ++generation;
        lastRecordId = recordId;
        const abort = new AbortController();
        const forward = () => abort.abort(request.signal?.reason);
        request.signal?.addEventListener('abort', forward, { once: true });
        if (request.signal?.aborted) forward();
        const old = intent;
        intent = null;
        activeLoad = abort;
        if (old) release(old);
        if (activeLoad !== abort || generation !== ticket) return false;
        let nestedSelectionLost = false;
        const observeNestedSelection = () => {
            if (recordId !== null && !isSelected(recordId))
                nestedSelectionLost = true;
        };
        if (options.portalEditCurrent !== null && recordId !== null) {
            observePendingNestedSelection = observeNestedSelection;
            observeNestedSelection();
        }
        phase = 'loading';
        completion = 'none';
        error = null;
        scope.tableId = plan.linkedTableId;
        scope.childExtensionId = plan.childExtensionId;
        emit();
        const resumeCurrent = () => {
            if (!resume) return true;
            if (retainedEdit !== resume || !isSelected(resume.recordId))
                return false;
            const fresh = editPolicy(resume.recordId);
            return (
                fresh?.type === 'available' &&
                fresh.childExtensionId === plan.childExtensionId &&
                fresh.linkedTableId === plan.linkedTableId &&
                retainedEdit === resume
            );
        };
        const nestedSelectionCurrent = () => {
            if (options.portalEditCurrent === null || recordId === null)
                return true;
            const fresh = editPolicy(recordId);
            return (
                !nestedSelectionLost &&
                fresh?.type === 'available' &&
                fresh.childExtensionId === plan.childExtensionId &&
                fresh.linkedTableId === plan.linkedTableId
            );
        };
        const ownsLoad = () =>
            activeLoad === abort &&
            generation === ticket &&
            !abort.signal.aborted &&
            parentCurrent() &&
            resumeCurrent() &&
            nestedSelectionCurrent() &&
            activeLoad === abort &&
            generation === ticket &&
            !abort.signal.aborted &&
            !parentRetired &&
            !disposed;
        try {
            if (!ownsLoad()) return false;
            const childQuery = plan.prefill.prefillQueryForChildExtension;
            const input: LoadExtensionInput = {
                childExtensionAccessData: {
                    parentExtensionAccessToken:
                        parent.payload.extensionAccessToken,
                    fieldIdUsedToAccessExtension: options.fieldId,
                },
                childExtensionInfo: {
                    childExtensionId: plan.childExtensionId,
                    accessType:
                        recordId === null
                            ? { type: 'create' }
                            : {
                                  type: 'edit',
                                  childExtensionRecordId: recordId,
                                  childExtensionFieldId: null,
                              },
                },
                context: {
                    type: 'modal',
                    linkedTableIdOfLinkedRecordField: plan.linkedTableId,
                    prefillDataForLinkedRecordsForm: structuredClone(
                        plan.prefill
                    ),
                },
                query:
                    recordId !== null || childQuery == null
                        ? {}
                        : typeof childQuery === 'string'
                          ? Object.fromEntries(new URLSearchParams(childQuery))
                          : structuredClone(childQuery),
                ...(request.clientTimeZone !== undefined
                    ? { clientTimeZone: request.clientTimeZone }
                    : {}),
            };
            const response =
                resume?.loaded ??
                (await options.client.loadExtension(input, {
                    signal: abort.signal,
                    session: { ...session },
                }));
            if (!ownsLoad()) return false;
            if (
                response.extensionScreen !== 'form_loaded' ||
                response.extensionId !== plan.childExtensionId ||
                response.workspaceId !== parent.workspaceId ||
                response.payload.baseId !== parent.payload.baseId ||
                response.payload.hasParentExtension !== true ||
                (recordId === null
                    ? response.payload.formRecord.type !== 'create'
                    : response.payload.formRecord.type !== 'edit' ||
                      response.payload.formRecord.recordId !== recordId ||
                      response.payload.formRecord.tableId !==
                          plan.linkedTableId) ||
                response.payload.publicFields.state.tableId !==
                    plan.linkedTableId ||
                response.payload.publicFields.state.enableFormComputeMode ===
                    true ||
                (response.payload.publicFields.state.multiPageFormMode !=
                    null &&
                    response.payload.publicFields.state.multiPageFormMode !==
                        'one-page' &&
                    response.payload.publicFields.state.multiPageFormMode !==
                        'multi-page') ||
                (response.payload.publicFields.state
                    .promptUserBeforeSubmission === true &&
                    typeof options.review !== 'function') ||
                response.payload.publicFields.state.enableCaptcha === true ||
                hasUnsupportedChildLinkedFilters(response)
            )
                throw Error(
                    'The configured child Form is unavailable in this flow.'
                );
            const loaded = structuredClone(response);
            const saveOptions: FormSaveOptions = resume?.saveOptions ?? {
                captchaVal: null,
                isComputeMode: false,
                searchQuery: structuredClone(input.query ?? {}),
                context: {
                    type: 'modal',
                    prefillData: structuredClone(plan.prefill),
                },
                conditionalLinkedRecordFieldIdsToFilteringValues: {},
            };
            const store = resume?.store ?? new FormDraftStore<AirtableValue>();
            let candidate: Intent | null = null;
            let initializing = true;
            const fields = options.createChild({
                loaded,
                saveOptions,
                store,
                isCurrent: () =>
                    initializing
                        ? ownsLoad()
                        : candidate !== null &&
                          childCurrent(candidate) &&
                          nestedPresentationCurrent(),
                ...(options.portalEditCurrent === null
                    ? {}
                    : { canWrite: parentCurrent }),
            });
            if (!ownsLoad()) {
                initializing = false;
                fields.destroy();
                return false;
            }
            let pages: FormPageOwner | null = null;
            try {
                candidate = {
                    generation: ticket,
                    plan,
                    recordId,
                    loaded,
                    fields,
                    pages: null,
                    current: true,
                    attempt: null,
                    receipt: null,
                    reconciled: false,
                    saveOptions,
                    store,
                    stops: [],
                    released: false,
                    reviewSignal: null,
                };
                intent = candidate;
                initializing = false;
                pages = createFormPageOwner({
                    fields,
                    isCurrent: () =>
                        childCurrent(candidate!) && nestedPresentationCurrent(),
                    configurationRevision: () => 0,
                    review: options.review
                        ? async (request) => {
                              const held = candidate!;
                              requireParent(held);
                              held.reviewSignal = request.signal;
                              try {
                                  return await options.review!(request);
                              } finally {
                                  // A cancelled adapter may settle after another Review opens.
                                  if (held.reviewSignal === request.signal)
                                      held.reviewSignal = null;
                              }
                          }
                        : undefined,
                });
                candidate.pages = pages;
                if (pages.getSnapshot().status === 'blocked' || !ownsLoad())
                    throw Error(
                        'This child Form configuration is unsupported.'
                    );
                if (!resume) activeLoad = null;
                // Next/Back change only the page owner. Include those local
                // transitions in the coordinator's rendered Save revision,
                // including navigation away and back without native edits.
                // Page subscription is passive; own it before the controller's
                // synchronous initial callback can close or replace this intent.
                candidate.stops.push(
                    pages.subscribe(() => {
                        if (ownsIntent(candidate!) && !saving) emit();
                    })
                );
                const stop = fields.controller.subscribe(() => {
                    if (ownsIntent(candidate!) && !saving) emit();
                });
                if (
                    !ownsIntent(candidate) ||
                    !parentCurrent() ||
                    (resume && (!ownsLoad() || !ownsIntent(candidate)))
                ) {
                    stop();
                    if (
                        resume &&
                        activeLoad === abort &&
                        generation === ticket &&
                        intent === candidate
                    ) {
                        intent = null;
                        phase = 'closed';
                    }
                    release(candidate);
                    return false;
                }
                candidate.stops.push(stop);
                activeLoad = null;
                if (retainedEdit === retainedAtOpen) retainedEdit = null;
                phase = 'ready';
                emit();
                return (
                    intent === candidate && candidate.current && parentCurrent()
                );
            } catch (failure) {
                if (candidate) {
                    candidate.current = false;
                    for (const stop of candidate.stops) stop();
                }
                pages?.dispose();
                fields.destroy();
                if (intent === candidate) intent = null;
                throw failure;
            }
        } catch {
            if (activeLoad === abort && generation === ticket) {
                phase = 'error';
                error =
                    'Child Form could not be loaded. Retry its explicit Create or Edit action.';
            }
            return false;
        } finally {
            request.signal?.removeEventListener('abort', forward);
            if (observePendingNestedSelection === observeNestedSelection)
                observePendingNestedSelection = null;
            if (activeLoad === abort) {
                activeLoad = null;
                if (options.portalEditCurrent !== null && phase === 'loading')
                    phase = 'closed';
                emit();
            }
        }
    };
    const closeIntent = () => {
        const old = intent;
        const ticket = ++generation;
        const load = activeLoad;
        activeLoad = null;
        intent = null;
        phase = blocking() ? 'unknown' : 'closed';
        if (old) {
            old.current = false;
            old.fields.controller.cancel();
            release(old);
        }
        load?.abort();
        if (generation === ticket && intent === null && activeLoad === null) {
            phase = blocking() ? 'unknown' : 'closed';
            emit();
            options.changed();
        }
    };
    const owner: ReturnType<typeof createFormLinkedChildOwner> = {
        getSnapshot: snapshot,
        subscribe(listener) {
            listeners.add(listener);
            try {
                listener(snapshot());
            } catch (failure) {
                listeners.delete(listener);
                throw failure;
            }
            return () => listeners.delete(listener);
        },
        async openCreate(request = {}) {
            const ticket = generation;
            if (!canCreate()) return false;
            const plan = policy();
            if (
                !plan ||
                plan.type !== 'available' ||
                !parentCurrent() ||
                ticket !== generation ||
                activeLoad ||
                saving
            )
                return false;
            return open(plan, null, request);
        },
        async openEdit(recordId, renderedRevision, request = {}) {
            const ticket = generation;
            if (
                renderedRevision !== revision ||
                !editableIds().includes(recordId)
            )
                return false;
            const plan = editPolicy(recordId);
            if (
                !plan ||
                plan.type !== 'available' ||
                renderedRevision !== revision ||
                !parentCurrent() ||
                ticket !== generation ||
                activeLoad ||
                saving
            )
                return false;
            return open(plan, recordId, request);
        },
        acknowledgeEditPresentation(renderedRevision, child, signal) {
            const candidate = intent;
            if (
                !candidate ||
                candidate.recordId === null ||
                candidate.fields !== child ||
                !candidate.pages
            )
                return false;
            const livePresentation = () =>
                !signal.aborted &&
                !disposed &&
                !parentRetired &&
                phase === 'ready' &&
                revision === renderedRevision &&
                ownsIntent(candidate);
            if (!livePresentation()) return false;
            try {
                const controller = options.form.controller;
                const draftCurrent = captureFormControllerDraftRevision(
                    controller,
                    controller.getState().draftRevision
                );
                if (
                    !draftCurrent ||
                    !options.canObserve() ||
                    editPolicy(candidate.recordId)?.type !== 'available' ||
                    !parentCurrent() ||
                    options.configurationRevision() !== config ||
                    !livePresentation() ||
                    !draftCurrent()
                )
                    return false;
                return options.creditEditPresentation(
                    candidate.recordId,
                    config,
                    () => livePresentation() && draftCurrent()
                );
            } catch {
                return false;
            }
        },
        async save(renderedRevision, request = {}) {
            const candidate = intent;
            if (
                !candidate ||
                !candidate.current ||
                !candidate.pages ||
                revision !== renderedRevision ||
                saving ||
                !['ready', 'error'].includes(phase) ||
                blocking()
            )
                throw Error('This child submission is unavailable.');
            requireParent(candidate);
            const page = candidate.pages.getSnapshot();
            const reviewRequired =
                candidate.loaded.payload.publicFields.state
                    .promptUserBeforeSubmission === true;
            if (!(reviewRequired ? page.canReview : page.canSubmit))
                throw Error('Complete the child Form before submitting.');
            if (revision !== renderedRevision || !childCurrent(candidate))
                throw Error('This child submission is stale.');
            const attemptScope = { ...scope };
            const lifecycle: FormSaveLifecycle = withFormSaveAdmission(
                {
                    dispatch(input, draftRevision) {
                        if (
                            !childCurrent(candidate) ||
                            input.extensionAccessToken !==
                                candidate.loaded.payload.extensionAccessToken ||
                            (candidate.recordId === null
                                ? input.formRecord.type !== 'create'
                                : input.formRecord.type !== 'edit' ||
                                  input.formRecord.recordId !==
                                      candidate.recordId ||
                                  input.formRecord.tableId !==
                                      candidate.plan.linkedTableId) ||
                            input.context.type !== 'modal' ||
                            input.isComputeMode
                        )
                            throw Error('The child intent is stale.');
                        const attempt = options.journal.begin(
                            attemptScope,
                            candidate.recordId,
                            'save',
                            options.loadVersion,
                            options.fieldId
                        );
                        candidate.attempt = attempt;
                        ownedAttempts.add(attempt);
                        return {
                            accepted(result) {
                                if (result.type === 'saved') {
                                    if (
                                        result.raw.tableId !==
                                            candidate.plan.linkedTableId ||
                                        result.raw.context.type !== 'modal' ||
                                        (candidate.recordId !== null &&
                                            result.raw.record.id !==
                                                candidate.recordId)
                                    )
                                        throw Error(
                                            'The child response does not match its intent.'
                                        );
                                    candidate.receipt = structuredClone(result);
                                }
                                options.journal.accepted(
                                    attempt,
                                    result.type === 'saved'
                                        ? 'saved'
                                        : 'validation-error'
                                );
                            },
                            finish(disposition) {
                                if (disposition === 'not-dispatched')
                                    options.journal.notDispatched(attempt);
                                else options.journal.finishFlight(attempt);
                            },
                        };
                    },
                },
                () => {
                    requireParent(candidate);
                },
                options.portalEditCurrent === null
                    ? undefined
                    : (requireScope) => {
                          requireScope();
                          requireParent(candidate);
                          return true;
                      }
            );
            saving = true;
            phase = 'saving';
            error = null;
            emit();
            let result: NormalizedFormSaveResult | null = null;
            let failure: unknown;
            try {
                if (intent !== candidate || !candidate.current)
                    throw Error('This child submission was closed.');
                result = await candidate.pages.submit(page.revision, {
                    signal: request.signal,
                    lifecycle,
                    isCurrent: () => childCurrent(candidate),
                });
            } catch (caught) {
                failure = caught;
            } finally {
                saving = false;
            }
            try {
                const accepted = candidate.receipt;
                if (accepted) {
                    completion = 'saved-not-reconciled';
                    if (
                        candidate.current &&
                        intent === candidate &&
                        candidate.generation === generation &&
                        !candidate.reconciled &&
                        parentCurrent() &&
                        (candidate.recordId === null
                            ? options.canAccept()
                            : options.canObserve())
                    ) {
                        const state = options.form.controller.getState();
                        const reconciliation =
                            state.draft &&
                            (candidate.recordId === null
                                ? reconcileLinkedChildCreate
                                : reconcileLinkedChildEdit)({
                                parent,
                                fieldId: options.fieldId,
                                data: state.draft.data,
                                child: candidate.loaded,
                                savedRecord: accepted.raw.record,
                                recordId:
                                    candidate.recordId ??
                                    accepted.raw.record.id,
                                maximum: candidate.plan.maximum,
                                selectedCount:
                                    state.draft.data[options.fieldId] instanceof
                                    Array
                                        ? (
                                              state.draft.data[
                                                  options.fieldId
                                              ] as unknown[]
                                          ).length
                                        : 0,
                            });
                        if (
                            reconciliation &&
                            reconciliation.type === 'available'
                        ) {
                            const fresh = policy();
                            // Capacity changes cannot overwrite newer parent edits. A no-op/remove needs no spare slot.
                            const adding =
                                reconciliation.nativeIds.length >
                                (Array.isArray(
                                    state.draft!.data[options.fieldId]
                                )
                                    ? (
                                          state.draft!.data[
                                              options.fieldId
                                          ] as unknown[]
                                      ).length
                                    : 0);
                            if (
                                candidate.recordId !== null ||
                                !adding ||
                                (fresh?.type === 'available' &&
                                    fresh.childExtensionId ===
                                        candidate.plan.childExtensionId &&
                                    fresh.linkedTableId ===
                                        candidate.plan.linkedTableId)
                            ) {
                                const install =
                                    candidate.recordId !== null
                                        ? options.prepareEdited(accepted)
                                        : adding
                                          ? options.prepareCreated(accepted)
                                          : () => {};
                                const afterCommit = () => {
                                    install?.();
                                    candidate.reconciled = true;
                                    completion = 'reconciled';
                                };
                                if (!reconciliation.changed) {
                                    if (
                                        ownsIntent(candidate) &&
                                        parentCurrent() &&
                                        (candidate.recordId === null
                                            ? options.canAccept()
                                            : options.canObserve()) &&
                                        ownsIntent(candidate)
                                    ) {
                                        // No-op reconciliation still requires the final
                                        // native lease: callbacks may have edited it.
                                        try {
                                            options.commit(
                                                reconciliation.nativeIds,
                                                state.draftRevision!,
                                                afterCommit,
                                                () =>
                                                    ownsIntent(candidate) &&
                                                    parentCurrent() &&
                                                    ownsIntent(candidate),
                                                true,
                                                candidate.recordId !== null
                                            );
                                        } catch {
                                            /* The accepted receipt stays known when admission fails. */
                                        }
                                    }
                                } else if (
                                    parentCurrent() &&
                                    options.canAccept()
                                ) {
                                    try {
                                        options.commit(
                                            reconciliation.nativeIds,
                                            state.draftRevision!,
                                            afterCommit,
                                            () =>
                                                ownsIntent(candidate) &&
                                                parentCurrent() &&
                                                ownsIntent(candidate)
                                        );
                                    } catch {
                                        /* A committed native write must never be replayed after observer failure. */
                                    }
                                }
                            }
                        }
                    }
                    if (intent === candidate && candidate.current) {
                        phase = 'saved';
                        emit();
                    }
                    options.changed();
                    return structuredClone(accepted);
                }
                if (intent === candidate) {
                    if (candidate.attempt?.outcome === 'unknown') {
                        phase = 'unknown';
                        error =
                            'The child Save outcome is unknown. Inspect it before another submission.';
                    } else {
                        const cancelledReview =
                            failure instanceof FormPageError &&
                            failure.reason === 'review-cancelled';
                        phase =
                            result?.type === 'error' || cancelledReview
                                ? 'ready'
                                : 'error';
                        error = cancelledReview
                            ? null
                            : result?.type === 'error'
                              ? 'Review the returned child validation errors.'
                              : 'Child Save was not accepted. Retry only after checking its state.';
                    }
                    emit();
                }
                options.changed();
                if (result) return structuredClone(result);
                throw failure ?? Error('Child Save was not accepted.');
            } finally {
                // A parent-only retirement keeps the receipt lease until settlement,
                // then releases its child subscriptions and native owner exactly once.
                if (disposed || parentRetired) release(candidate);
            }
        },
        closeEdit(renderedRevision) {
            const candidate = intent;
            if (
                !candidate ||
                candidate.recordId === null ||
                revision !== renderedRevision ||
                saving ||
                !['ready', 'error'].includes(phase) ||
                !parentCurrent() ||
                !childCurrent(candidate) ||
                blocking(candidate.recordId)
            )
                return false;
            const draft = candidate.fields.controller.getState().draft;
            const keep =
                draft?.dirtyFieldIds.length && isSelected(candidate.recordId);
            if (
                !parentCurrent() ||
                !childCurrent(candidate) ||
                blocking(candidate.recordId) ||
                revision !== renderedRevision ||
                saving ||
                !ownsIntent(candidate) ||
                !['ready', 'error'].includes(phase)
            )
                return false;
            retainedEdit = keep
                ? {
                      loaded: candidate.loaded,
                      saveOptions: candidate.saveOptions,
                      store: candidate.store,
                      recordId: candidate.recordId,
                  }
                : null;
            closeIntent();
            return true;
        },
        close() {
            if (disposed) return;
            // Cancelling an unaccepted load leaves the previous selected draft
            // available. A hard close of the accepted or closed owner clears it.
            if (!activeLoad || intent) retainedEdit = null;
            closeIntent();
        },
        blocksForm: () =>
            activeLoad !== null ||
            saving ||
            (!disposed &&
                intent !== null &&
                intent.current &&
                ['ready', 'error'].includes(phase)) ||
            [...ownedAttempts].some(
                (attempt) =>
                    attempt.outcome === 'unknown' &&
                    attempt.acknowledgment === 'none'
            ) ||
            (!disposed && completion === 'saved-not-reconciled'),
        dispose() {
            if (disposed) return;
            disposed = true;
            parentRetired = true;
            retainedEdit = null;
            stopParent();
            stopField();
            stopRich();
            const load = activeLoad;
            activeLoad = null;
            load?.abort();
            // Parent-only retirement must not erase an in-flight child receipt.
            if (intent && (!saving || intent.reviewSignal)) release(intent);
            emit();
            listeners.clear();
        },
    };
    const reconnectRich = () => {
        if (disposed || parentRetired) return;
        const next = options.form.linkedRecords(options.fieldId);
        if (next === observedFacet) return;
        const old = stopRich;
        observedFacet = next;
        stopRich = () => {};
        old();
        if (disposed || parentRetired || observedFacet !== next) return;
        const stop = next.subscribe(() => emit());
        if (disposed || parentRetired || observedFacet !== next) stop();
        else stopRich = stop;
    };
    try {
        stopParent = options.form.controller.subscribe(() => {
            observePendingNestedSelection?.();
            emit();
        });
        stopField = options.form.field(options.fieldId).subscribe(() => {
            reconnectRich();
            emit();
        });
        reconnectRich();
    } catch (failure) {
        stopParent();
        stopField();
        stopRich();
        throw failure;
    }
    return owner;
}
