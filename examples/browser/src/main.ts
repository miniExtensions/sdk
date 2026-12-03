import type { ChildQuerySnapshots } from './childQueries.js';
import {
    createMiniExtensionsClient,
    DEFAULT_API_ORIGIN,
    AirtableFieldType,
    SDKError,
    withExtensionPassword,
    withLoginToken,
    type FormLoadedResult,
    type LoadExtensionInput,
    type LoadExtensionResult,
    type LoginPageResult,
    type MiniExtensionsClient,
    type PortalLoadedResult,
    type RuntimeSession,
    type RuntimeLanguage,
    type SaveFormInput,
    type AirtableValue,
    type RuntimeQuery,
    type RuntimeTableStates,
    type ListLinkedRecordOptionsResult,
} from '@miniextensions/sdk';
import {
    shouldMaskLoginFieldInput,
    getLoginVerificationDestination,
    type SessionRestoration,
    type AuthVerificationChallenge,
    type AuthCredentialGrant,
} from '@miniextensions/sdk/auth';
import {
    composeFormFieldVisibility,
    sanitizeQuillHTML,
    createFormFieldBindings,
    createFormPageOwner,
    FormPageError,
    createFormSaveInput,
    createFormCompletionCountdown,
    projectFormCompletion,
    createScalarFormRecordProjection,
    makeDefaultSuccessMessage,
    normalizeFormSaveResult,
    openLoadedFormDraft,
    reconcileFormComputeResult,
    getEffectiveFormTracking,
    isFormTrackingDisclosureVisible,
    type FormCompletionConfiguration,
    type FormFieldVisibility,
    type FormAttachmentController,
    type FormPageOwner,
    type FormPageSnapshot,
    type FormControllerSaveOptions,
    type LoadedFormFieldDescriptor,
} from '@miniextensions/sdk/forms';
import {
    createOuterFormPanel,
    createDOMPortalSidePanelNavigation,
    type DOMPortalSidePanelNavigation,
    type PortalSidePanelNavigationHost,
    type PortalSidePanelNavigationRequest,
    getSelectFieldPolicy,
    type SelectionLoader,
    resolveSelectFieldAvailability,
} from '@miniextensions/sdk/ui';
import {
    button,
    describeControl,
    element,
    inputById,
    labeled,
    nodeById,
    settings,
} from './dom.js';
import {
    displayValue,
    formFieldControl,
    mountBoundFormField,
    canPresentFieldValidation,
    type FieldControl,
} from './fields.js';
import { createFormDescription } from './formDescription.js';
import { flatChoiceConditionRecord } from './choiceAvailability.js';
import { hasMaskedValuePolicy } from './privacy.js';
import {
    loginExistingValuesField,
    loginExistingValuesPicker,
} from './loginExistingValues.js';
import {
    createPortalView,
    type PortalFormOpener,
    type PortalView,
} from './portal.js';
import { canRetainPortalDuplicateValue } from './portalDuplicate.js';
import {
    createLinkedChildPanel,
    createLinkedChildReview,
} from './linkedChildPanel.js';
import {
    createConditionalLinkedFilters,
    type ConditionalLinkedFilters,
} from './linkedFilters.js';
import {
    createBrowserFormDraftStores,
    type FormDraftStore,
    type FormDraftSnapshot,
    type ParentFormDraftScope,
} from './drafts.js';
import { prepareFormReviewRows, captureReviewDateContext } from './review.js';
import { createPendingFiles } from './pendingFiles.js';
import { formAttachmentControl } from './attachmentPresentation.js';
import { admittedAttachmentValues } from './attachmentUpload.js';
import { createLinkedReviewPresentation } from './linkedReview.js';
import { createLinkedPickerPresentation } from './linkedPickerPresentation.js';
import {
    RecoveryJournal,
    recoveryOwner,
    sameRecoveryRelationship,
    type RecoveryScope,
    type RecoveryAttempt,
} from './recovery.js';
import {
    cancelConfirmation,
    requestConfirmation,
    type ConfirmationOptions,
} from './confirmation.js';
import { missingLoginRecordCopy } from './loginSignupCopy.js';

import { createRememberedSession } from './rememberedSession.js';
import {
    createBrowserCreateProgress,
    forgetBrowserCreateProgress,
    retireBrowserCreateProgress,
    type BrowserCreateProgress,
} from './progress.js';

type OuterFormOpening = PortalFormOpener & {
    recordId: string | null;
    page: FormLoadedResult;
    root: PortalLoadedResult;
    portal: PortalView;
    loadVersion: number;
    revision: number;
};
type Visitor = {
    client: MiniExtensionsClient | null;
    remembered: ReturnType<typeof createRememberedSession> | null;
    pendingSessionCleanup: Set<ReturnType<typeof createRememberedSession>>;
    authentication: SessionRestoration | null;
    restorationError: {
        page: Extract<
            LoadExtensionResult,
            { extensionScreen: 'password' | 'login_page' }
        >;
        message: string;
    } | null;
    screen: LoadExtensionResult | null;
    root: PortalLoadedResult | null;
    portal: PortalView | null;
    outerFormOpening: OuterFormOpening | null;
    revision: number;
    formLoadVersion: number;
    recoveryCandidate: RecoveryAttempt | null;
    preparedAttempt: RecoveryAttempt | null;
    formAuthority: (() => boolean) | null;
    formContext: SaveFormInput['context'];
    formParentScope: ParentFormDraftScope | null;
    formQueries:
        | (ChildQuerySnapshots & {
              page: FormLoadedResult;
              loadVersion: number;
          })
        | null;
    drafts: ReturnType<typeof createBrowserFormDraftStores<AirtableValue>>;
    uncertainFormDraftScopes: Set<string>;
    verification: {
        loginPage: LoginPageResult;
        verificationId: string;
        challenge?: AuthVerificationChallenge;
    } | null;
};
const newVisitor = (): Visitor => ({
    client: null,
    remembered: null,
    pendingSessionCleanup: new Set(),
    authentication: null,
    restorationError: null,
    screen: null,
    root: null,
    portal: null,
    outerFormOpening: null,
    revision: 0,
    formLoadVersion: 0,
    recoveryCandidate: null,
    preparedAttempt: null,
    formAuthority: null,
    formContext: { type: 'direct-url' },
    formParentScope: null,
    formQueries: null,
    drafts: createBrowserFormDraftStores<AirtableValue>(),
    uncertainFormDraftScopes: new Set(),
    verification: null,
});
const visitors = { A: newVisitor(), B: newVisitor() };
let activeVisitor: keyof typeof visitors = 'A';
const recovery = new RecoveryJournal();
// Presentation identity stays local to the example, outside the native journal.
// A null identity denotes only the fixed, non-sensitive attachment notice.
const retainedInputFields = new WeakMap<
    RecoveryAttempt['retainedInput'][number],
    string | null
>();
let formLoadSequence = 0;
let connection: {
    apiOrigin: string;
    remember: boolean;
    input: Extract<LoadExtensionInput, { shareId: string }>;
} | null = null;
let firstConnection = true;
let request: AbortController | null = null;
const pendingChildDeleteCancels = new WeakMap<AbortSignal, () => boolean>();
let disposeFormControls = (): void => {};
let closeDocumentGeneration = 0;
let disposeCloseCompletion: (() => void) | null = null;
const clearCloseCompletion = (): void => {
    const dispose = disposeCloseCompletion;
    disposeCloseCompletion = null;
    dispose?.();
};

const showCloseCompletion = (
    ownerWindow: Window,
    language: RuntimeLanguage,
    configuration: FormCompletionConfiguration,
    isCurrent: () => boolean
): void => {
    if (!isCurrent()) return;
    // Only published static success copy is resolved on this surface.
    const { labels, message, duration } = projectFormCompletion({
        configuration,
        language,
        filteredValues: {},
        unfilteredValues: {},
        fields: {},
        linkedTableStates: {},
    });
    if (!Number.isFinite(duration) || duration * 1_000 > 2_147_483_647) return;

    const card = element('section', undefined, 'card');
    card.setAttribute('role', 'alert');
    const notice = element('p', labels.closing);
    const body = element('div');
    if (configuration.successAction) card.append(body);
    card.append(notice);
    screenNode.replaceChildren(card);

    let active = true;
    const ownsCompletion = () => active && card.isConnected && isCurrent();
    const revealMessage = () => {
        if (!ownsCompletion()) return;
        if (message.format === 'html')
            body.innerHTML = sanitizeQuillHTML(message.text);
        else body.textContent = message.text;
    };
    let messageTimer: number | undefined;
    if (configuration.successAction) {
        const delay = configuration.successMessageDelay;
        if (delay == null) revealMessage();
        else {
            const loadingLabel = message.loadingLabel ?? 'Loading';
            const loading = element('span', loadingLabel);
            loading.setAttribute('role', 'status');
            loading.setAttribute('aria-label', loadingLabel);
            body.append(loading);
            messageTimer = ownerWindow.setTimeout(
                revealMessage,
                Math.ceil(Math.max(0, delay) * 1_000)
            );
        }
    }
    const countdown = createFormCompletionCountdown({
        start: duration,
        clock: {
            now: () => ownerWindow.performance.now(),
            setTimeout: (callback, milliseconds) =>
                ownerWindow.setTimeout(callback, Math.ceil(milliseconds)),
            clearTimeout: (handle) =>
                ownerWindow.clearTimeout(handle as number),
        },
        onComplete: () => {
            if (!ownsCompletion()) return;
            try {
                ownerWindow.close();
            } catch {
                // Some browsers reject self-close. The owning card can still guide the visitor.
            }
            if (ownsCompletion()) notice.textContent = labels.canClose;
        },
    });
    disposeCloseCompletion = () => {
        active = false;
        if (messageTimer != null) ownerWindow.clearTimeout(messageTimer);
        countdown.retire();
    };
    countdown.start();
};

let stayConfirmation: { isCurrent(): boolean; dispose(): void } | null = null;
const clearStayConfirmation = (): void => {
    const previous = stayConfirmation;
    stayConfirmation = null;
    previous?.dispose();
};

const showStayConfirmation = (
    text: string,
    delayMs: number,
    isCurrent: () => boolean
): void => {
    const ownerWindow = document.defaultView;
    if (ownerWindow == null || !isCurrent()) return;
    const alert = element('p', undefined, 'card');
    alert.setAttribute('role', 'alert');
    alert.style.whiteSpace = 'pre-wrap';
    alert.hidden = true;
    screenNode.append(alert);
    const show = ownerWindow.setTimeout(() => {
        if (stayConfirmation !== confirmation) return;
        if (isCurrent()) {
            alert.textContent = text;
            alert.hidden = false;
        } else clearStayConfirmation();
    }, delayMs);
    // The native Stay toast ends five seconds after its configured delay.
    const hide = ownerWindow.setTimeout(() => {
        if (stayConfirmation === confirmation) clearStayConfirmation();
    }, delayMs + 5_000);
    const confirmation = {
        isCurrent,
        dispose() {
            ownerWindow.clearTimeout(show);
            ownerWindow.clearTimeout(hide);
            alert.textContent = '';
            alert.remove();
        },
    };
    stayConfirmation = confirmation;
};
const adjacentEditLabels = {
    en: ['Previous record', 'Next record'],
    es: ['Anterior', 'Siguiente'],
    fr: ['Précédent', 'Suivant'],
    vi: ['Trước', 'Kế tiếp'],
    nl: ['Vorige', 'Volgende'],
    de: ['Vorherige', 'Nächster'],
    ja: ['前', '次へ'],
    ko: ['이전', '다음'],
    pt: ['Anterior', 'Próximo'],
    cs: ['Předchozí', 'Další'],
    he: ['קודם', 'הבא'],
    it: ['Precedente', 'Avanti'],
    ka: ['წინა', 'შემდეგი'],
    'zh-Hans': ['上一个', '下一步'],
    ca: ['Anterior', 'Següent'],
} satisfies Record<RuntimeLanguage, readonly [string, string]>;
const nextValidationCopy = {
    en: ['Please correct the following fields:', 'Field is required'],
    es: ['Por favor corrija los siguientes campos:', 'El campo es obligatorio'],
    fr: ['Veuillez corriger les champs suivants:', 'Le champ est obligatoire'],
    vi: ['Vui lòng sửa các trường sau:', 'Trường bắt buộc'],
    nl: ['Corrigeer de volgende velden:', 'Veld is verplicht'],
    de: [
        'Bitte korrigieren Sie die folgenden Felder:',
        'Feld ist erforderlich',
    ],
    ja: ['次のフィールドを修正してください:', 'フィールドは必須です'],
    ko: ['다음 필드를 수정하십시오:', '필드가 필요합니다'],
    pt: ['Por favor, corrija os seguintes campos:', 'Campo é obrigatório'],
    cs: ['Opravte následující pole:', 'Pole je povinné'],
    he: ['אנא תקן את השדות הבאים:', 'שדה חובה'],
    it: ['Si prega di correggere i seguenti campi:', 'Il campo è obbligatorio'],
    ka: ['გთხოვთ, გაასწოროთ შემდეგი ველები:', 'ველი აუცილებელია'],
    'zh-Hans': ['请更正以下字段：', '字段是必需的'],
    ca: ['Si us plau, corregiu els següents camps:', 'El camp és obligatori'],
} satisfies Record<RuntimeLanguage, readonly [string, string]>;

const pageValidationControl = (node: HTMLElement, fieldId: string) =>
    Array.from(
        node.querySelectorAll<
            | HTMLInputElement
            | HTMLTextAreaElement
            | HTMLSelectElement
            | HTMLButtonElement
        >(
            'input[data-field-id]:not([type="hidden"]),textarea[data-field-id],select[data-field-id],button[data-form-checkbox-button][data-field-id]'
        )
    ).find((control) => control.dataset.fieldId === fieldId);

let nextConditionalErrorId = 0;

let outerEditNavigation: {
    language: RuntimeLanguage;
    controls: DOMPortalSidePanelNavigation;
} | null = null;
let refreshOuterEditFrame = (): void => {};
let updateFormActivity = (): void => {};
const sessionKey = (client: MiniExtensionsClient): string =>
    JSON.stringify(
        Object.entries(client.getSession()).sort(([a], [b]) =>
            a.localeCompare(b)
        )
    );
// Only direct/root Form prefills enter this example's connection query.
const currentConditionalPrefills = (): RuntimeQuery => {
    const query: RuntimeQuery = {};
    for (const [key, value] of new URLSearchParams(location.search)) {
        if (!key.startsWith('prefill_')) continue;
        const previous = query[key];
        if (typeof previous === 'string') query[key] = [previous, value];
        else if (Array.isArray(previous)) previous.push(value);
        else query[key] = value;
    }
    for (const value of Object.values(query))
        if (Array.isArray(value)) Object.freeze(value);
    return Object.freeze(query);
};
const screenNode = nodeById('screen');
const statusNode = nodeById('status');
const connectionForm = nodeById('connection-form');
const visitorSelect = nodeById('visitor');
if (!(visitorSelect instanceof HTMLSelectElement))
    throw new Error('Missing visitor selector.');

const formRecoveryScope = (
    visitor: Visitor,
    page: FormLoadedResult
): RecoveryScope => {
    const parentFieldId = visitor.formParentScope?.portalFieldId ?? null;
    const parentField =
        parentFieldId == null
            ? undefined
            : visitor.root?.payload.fieldIdsToSchemas[parentFieldId]
                  ?.airtableField;
    return {
        owner:
            visitor.root != null && connection != null
                ? recoveryOwner(
                      connection.apiOrigin,
                      connection.input.shareId,
                      visitor.root
                  )
                : JSON.stringify([
                      'standalone',
                      activeVisitor,
                      connection == null
                          ? null
                          : new URL(connection.apiOrigin).origin,
                      connection?.input.shareId,
                  ]),
        parentFieldId,
        tableId:
            parentField?.config.type === AirtableFieldType.MULTIPLE_RECORD_LINKS
                ? parentField.config.options.linkedTableId
                : page.payload.formRecord.type === 'edit'
                  ? page.payload.formRecord.tableId
                  : null,
        childExtensionId: page.extensionId,
        context: visitor.formContext.type,
    };
};
const status = (message: string, error = false): void => {
    statusNode.textContent = message;
    statusNode.classList.toggle('error', error);
};
const setBusy = (busy: boolean): void => {
    screenNode.inert = busy;
    connectionForm.inert = busy;
    updateFormActivity();
    screenNode.setAttribute('aria-busy', String(busy));
    for (const id of ['reload', 'logout', 'cancel']) {
        const node = nodeById(id);
        if (node instanceof HTMLButtonElement) {
            node.disabled =
                id === 'cancel' ? !busy : busy || connection == null;
        }
    }
};
const sessionSummary = (): void => {
    const visitor = visitors[activeVisitor];
    const count = Object.keys(visitor.client?.getSession() ?? {}).length;
    nodeById('session-summary').textContent =
        connection == null
            ? 'Not connected'
            : `Visitor ${activeVisitor} · ${count === 0 ? 'Anonymous' : 'Authenticated session'} · ${visitor.remembered ? 'remembering opted in for this tab' : 'memory only'}${visitor.pendingSessionCleanup.size > 0 ? ' · storage cleanup pending' : ''}`;
};

type RequestContext = {
    visitor: Visitor;
    client: MiniExtensionsClient;
    signal: AbortSignal;
    current(): boolean;
};

/** Every response must still belong to its visitor, session and connection. */
const run = async (
    description: string,
    action: (context: RequestContext) => Promise<void>,
    ownsUI: () => boolean = () => true,
    ownsBusyLease: () => boolean = ownsUI
): Promise<void> => {
    cancelConfirmation();
    if (request != null) return;
    const visitor = visitors[activeVisitor];
    const client = visitor.client;
    if (client == null) {
        status('Connect an extension first.', true);
        return;
    }
    const identity = activeVisitor;
    const revision = visitor.revision;
    const controller = new AbortController();
    request = controller;
    const current = () =>
        !controller.signal.aborted &&
        visitors[identity] === visitor &&
        activeVisitor === identity &&
        visitor.revision === revision &&
        visitor.client === client;
    setBusy(true);
    status(description);
    try {
        await action({ visitor, client, signal: controller.signal, current });
    } catch (error) {
        if (current() && ownsUI()) {
            const statusCode = error instanceof SDKError ? error.status : null;
            const httpStatus =
                typeof statusCode === 'number' &&
                Number.isInteger(statusCode) &&
                statusCode >= 100 &&
                statusCode <= 599
                    ? ` · HTTP ${statusCode}`
                    : '';
            status(
                `The request failed. Reload and inspect the current state before deciding whether to retry.${httpStatus}`,
                true
            );
        }
    } finally {
        if (request === controller) {
            request = null;
            if (ownsBusyLease()) {
                setBusy(false);
                sessionSummary();
            }
        }
    }
};
const confirmCurrent = async (
    options: ConfirmationOptions
): Promise<boolean> => {
    if (request != null) return false;
    const identity = activeVisitor;
    const visitor = visitors[identity];
    const client = visitor.client;
    const revision = visitor.revision;
    const screen = visitor.screen;
    const current = () =>
        request == null &&
        activeVisitor === identity &&
        visitors[identity] === visitor &&
        visitor.client === client &&
        visitor.revision === revision &&
        visitor.screen === screen;
    try {
        return (await requestConfirmation(options)) && current();
    } catch {
        if (current())
            status(
                'The confirmation could not be displayed. No action was taken.',
                true
            );
        return false;
    }
};
const invalidate = (visitor: Visitor): void => {
    for (const [identity, owned] of Object.entries(visitors))
        if (owned === visitor) retireBrowserCreateProgress(identity);
    cancelConfirmation();
    visitor.portal?.destroy();
    visitor.remembered?.destroy();
    visitor.authentication = null;
    visitor.restorationError = null;
    visitor.revision += 1;
    visitor.screen = null;
    visitor.root = null;
    visitor.portal = null;
    visitor.outerFormOpening = null;
    visitor.verification = null;
    visitor.formContext = { type: 'direct-url' };
    visitor.formParentScope = null;
    visitor.formQueries = null;
    visitor.recoveryCandidate = null;
    visitor.preparedAttempt = null;
    visitor.formAuthority = null;
    visitor.drafts.clear();
    visitor.uncertainFormDraftScopes.clear();
    request?.abort();
    request = null;
    setBusy(false);
};
const replaceSession = (visitor: Visitor, next: RuntimeSession): void => {
    const replacementRevision = visitor.revision + 1;
    const replacementClient = visitor.client;
    for (const [identity, owned] of Object.entries(visitors))
        if (owned === visitor)
            void forgetBrowserCreateProgress(identity).then((complete) => {
                if (
                    !complete &&
                    visitors[activeVisitor] === visitor &&
                    visitor.revision === replacementRevision &&
                    visitor.client === replacementClient
                )
                    status(
                        'Remembered answers could not be fully cleared. Clear this tab’s session storage before sharing it.',
                        true
                    );
            });
    cancelConfirmation();
    visitor.portal?.destroy();
    visitor.client?.setSession(next);
    // A successful explicit login becomes a new owner for future responses.
    visitor.revision += 1;
    visitor.portal = null;
    visitor.root = null;
    visitor.outerFormOpening = null;
    visitor.verification = null;
    visitor.formParentScope = null;
    visitor.formQueries = null;
    visitor.recoveryCandidate = null;
    visitor.preparedAttempt = null;
    visitor.formAuthority = null;
    visitor.drafts.clear();
    visitor.uncertainFormDraftScopes.clear();
};

const acceptRootLoad = (
    visitor: Visitor,
    result: LoadExtensionResult,
    query: RuntimeQuery
): void => {
    // A fresh accepted read replaces this visitor's memory draft, never an old response.
    visitor.drafts.clear();
    visitor.uncertainFormDraftScopes.clear();
    visitor.portal?.destroy();
    visitor.screen = result;
    visitor.formLoadVersion = ++formLoadSequence;
    visitor.recoveryCandidate = null;
    visitor.preparedAttempt = null;
    visitor.formAuthority = null;
    visitor.root = result.extensionScreen === 'portal_loaded' ? result : null;
    visitor.portal = null;
    visitor.outerFormOpening = null;
    visitor.formContext = { type: 'direct-url' };
    visitor.formParentScope = null;
    visitor.formQueries = null;
    visitor.verification = null;
    if (result.extensionScreen === 'form_loaded') {
        visitor.formQueries = {
            page: result,
            loadVersion: visitor.formLoadVersion,
            cascade: query,
            save: structuredClone(query),
            diagnostic: null,
        };
    }
};
const load = (sessionNotice?: string, portalRecordLink?: string): void => {
    cancelConfirmation();
    clearStayConfirmation();
    clearCloseCompletion();
    void run(
        'Loading the published extension…',
        async ({ visitor, client, signal, current }) => {
            if (connection == null) return;
            const query = structuredClone(connection.input.query ?? {});
            let result = await client.loadExtension(connection.input, {
                signal,
            });
            if (!current()) return;
            if (
                visitor.remembered &&
                (result.extensionScreen === 'password' ||
                    result.extensionScreen === 'login_page')
            ) {
                const provisional = result;
                const adapter = visitor.remembered.prepare(provisional);
                visitor.authentication = adapter;
                visitor.restorationError = null;
                status('Checking this visitor’s remembered session…');
                const cancel = () => {
                    adapter.destroy();
                    if (visitor.authentication === adapter) {
                        visitor.authentication = null;
                        visitor.restorationError = {
                            page: provisional,
                            message:
                                'Session restoration was cancelled. Retry or continue with login explicitly.',
                        };
                    }
                };
                signal.addEventListener('abort', cancel, { once: true });
                let restored: LoadExtensionResult | null;
                try {
                    restored = await adapter.restore();
                } finally {
                    signal.removeEventListener('abort', cancel);
                }
                if (!current()) return;
                const state = adapter.getSnapshot();
                if (restored && state.phase === 'restored') result = restored;
                else if (state.phase !== 'login-required') {
                    visitor.restorationError = {
                        page: provisional,
                        message:
                            state.message ??
                            'The remembered session could not be checked.',
                    };
                    render();
                    status(
                        'Session not restored. Retry or explicitly continue with login.',
                        true
                    );
                    return;
                }
            }
            visitor.remembered?.accept(result, current);
            if (!current()) return;
            visitor.restorationError = null;
            acceptRootLoad(visitor, result, query);
            render(portalRecordLink);
            const loadedMessage =
                result.extensionScreen == null
                    ? 'The extension requested a redirect.'
                    : `Loaded ${result.extensionScreen.replaceAll('_', ' ')}.`;
            status(
                sessionNotice == null
                    ? loadedMessage
                    : `${sessionNotice} ${loadedMessage}`
            );
        }
    );
};

/** A successful user submission may continue with one read after its busy lease ends. */
const continueAfterSessionApplied = (
    visitor: Visitor,
    notice: string,
    signal: AbortSignal
): (() => void) => {
    const identity = activeVisitor;
    const client = visitor.client;
    const revision = visitor.revision;
    return () => {
        if (
            connection != null &&
            !signal.aborted &&
            request == null &&
            activeVisitor === identity &&
            visitors[identity] === visitor &&
            visitor.client === client &&
            visitor.revision === revision
        )
            load(notice);
    };
};

const applyLogin = (
    visitor: Visitor,
    page: LoginPageResult,
    token: string,
    signal: AbortSignal,
    grant?: AuthCredentialGrant
): (() => void) | undefined => {
    if (visitor.client == null) return;
    if (grant && visitor.authentication)
        visitor.authentication.applySession(grant);
    const rememberedMessage = grant
        ? visitor.authentication?.getSnapshot().message
        : null;
    replaceSession(
        visitor,
        grant
            ? visitor.client.getSession()
            : withLoginToken(visitor.client.getSession(), {
                  extensionId: page.extensionId,
                  tableId: page.payload.tableId,
                  loginFieldNames: page.payload.loginFieldNames,
                  encryptedLoginToken: token,
              })
    );
    visitor.screen = null;
    render();
    const notice = rememberedMessage ?? 'Login applied to this visitor.';
    status(notice);
    return continueAfterSessionApplied(visitor, notice, signal);
};

const renderPassword = (
    page: Extract<LoadExtensionResult, { extensionScreen: 'password' }>
): void => {
    const card = element('form', undefined, 'card');
    card.append(element('h2', 'Extension password'));
    const password = element('input');
    password.type = 'password';
    password.autocomplete = 'current-password';
    password.required = true;
    card.append(labeled('Password', password));
    const submit = element('button', 'Verify and use password');
    submit.type = 'submit';
    card.append(submit);
    card.addEventListener('submit', (event) => {
        event.preventDefault();
        let continueLoading: (() => void) | undefined;
        void run(
            'Verifying the password…',
            async ({ visitor, client, signal, current }) => {
                const flow = visitor.authentication?.flow;
                const result =
                    flow?.screen === 'password'
                        ? await flow.verifyPassword(
                              { extensionPassword: password.value },
                              { signal }
                          )
                        : await client.auth.verifyExtensionPassword(
                              {
                                  extensionId: page.extensionId,
                                  extensionPassword: password.value,
                              },
                              { signal }
                          );
                if (!current()) return;
                password.value = '';
                if (result.type !== 'correct') {
                    status(
                        result.type === 'wrong'
                            ? 'Incorrect password.'
                            : 'Password attempts are temporarily blocked.',
                        true
                    );
                    return;
                }
                if ('grant' in result)
                    visitor.authentication!.applySession(result.grant);
                const rememberedMessage =
                    'grant' in result
                        ? visitor.authentication?.getSnapshot().message
                        : null;
                replaceSession(
                    visitor,
                    'grant' in result
                        ? client.getSession()
                        : withExtensionPassword(client.getSession(), {
                              extensionId: page.extensionId,
                              encryptedExtensionPassword:
                                  result.encryptedExtensionPassword,
                          })
                );
                visitor.screen = null;
                render();
                const notice =
                    rememberedMessage ?? 'Password applied to this visitor.';
                status(notice);
                continueLoading = continueAfterSessionApplied(
                    visitor,
                    notice,
                    signal
                );
            }
        ).then(() => continueLoading?.());
    });
    screenNode.append(card);
};

const missingLoginRecordErrors = {
    en: 'Could not find record.',
    es: 'No se pudo encontrar el registro.',
    fr: 'Impossible de trouver l’enregistrement.',
    vi: 'Không thể tìm thấy bản ghi.',
    nl: 'Kon record niet vinden.',
    de: 'Datensatz konnte nicht gefunden werden.',
    ja: 'レコードが見つかりませんでした。',
    ko: '레코드를 찾을 수 없습니다.',
    pt: 'Não foi possível encontrar o registro.',
    cs: 'Záznam se nepodařilo najít.',
    he: 'לא ניתן למצוא רשומה.',
    it: 'Impossibile trovare il record.',
    ka: 'ჩანაწერი ვერ მოიძებნა.',
    'zh-Hans': '找不到记录。',
    ca: "No s'ha pogut trobar el registre.",
} satisfies Record<RuntimeLanguage, string>;

const renderLogin = (page: LoginPageResult): void => {
    const visitor = visitors[activeVisitor];
    const revision = visitor.revision;
    const card = element('form', undefined, 'card');
    const ownsLoginCard = () =>
        card.isConnected &&
        visitors[activeVisitor] === visitor &&
        visitor.revision === revision &&
        visitor.screen === page;
    const publicFields = page.payload.publicFields;
    const copy =
        publicFields.type === 'form' && visitor.verification == null
            ? publicFields.state
            : null;
    const heading =
        copy?.enableLoginPageTitle === true &&
        typeof copy.loginPageTitle === 'string' &&
        copy.loginPageTitle.trim()
            ? copy.loginPageTitle
            : 'Visitor login';
    card.append(element('h2', heading));
    if (
        copy?.enableLoginPageSubtitle === true &&
        typeof copy.loginPageSubtitle === 'string' &&
        copy.loginPageSubtitle.trim()
    ) {
        const html = sanitizeQuillHTML(copy.loginPageSubtitle);
        if (html !== '') {
            const instructions = element(
                'div',
                undefined,
                'starter-form-login-instructions'
            );
            instructions.innerHTML = html;
            card.append(instructions);
        }
    }
    const controls = new Map<string, () => string>();
    const pickers: ReturnType<typeof loginExistingValuesPicker>[] = [];
    const lookupClient = visitor.client;
    const lookupConnection = connection;
    const lookupSession = lookupClient?.getSession();
    const lookupSessionKey = JSON.stringify(lookupSession);
    const rootLogin =
        copy !== null &&
        !page.payload.hasParentExtension &&
        visitor.root === null &&
        visitor.formParentScope === null &&
        visitor.formContext.type === 'direct-url';
    const cancelLookups = () => {
        for (const picker of pickers) picker.cancel();
    };
    disposeFormControls = () => {
        for (const picker of pickers) picker.destroy();
    };
    const fields = element('div', undefined, 'fields');
    for (const name of page.payload.loginFieldNames) {
        const input = element('input');
        const schema = page.payload.fieldNamesToSchemas[name];
        const masked = shouldMaskLoginFieldInput(schema);
        input.type = masked
            ? 'password'
            : schema?.fieldType === AirtableFieldType.EMAIL
              ? 'email'
              : 'text';
        input.autocomplete =
            input.type === 'password' ? 'current-password' : 'off';
        input.value = page.payload.prefillFieldNamesToValues[name] ?? '';
        input.required = true;
        const label = labeled(name, input);
        const fieldId =
            rootLogin && !masked ? loginExistingValuesField(page, name) : null;
        let selection: { raw: string; display: string } | null = null;
        controls.set(name, () =>
            selection?.display === input.value ? selection.raw : input.value
        );
        if (
            fieldId === null ||
            lookupClient == null ||
            lookupConnection == null ||
            lookupSession === undefined
        ) {
            fields.append(label);
            continue;
        }
        const emailValidation =
            input.type === 'email' ? element('input') : null;
        if (emailValidation) {
            emailValidation.type = 'email';
            emailValidation.required = input.required;
        }
        const picker = loginExistingValuesPicker(
            {
                apiOrigin: lookupConnection.apiOrigin,
                extensionId: page.extensionId,
                fieldId,
                session: lookupSession,
                isCurrent: () =>
                    ownsLoginCard() &&
                    request === null &&
                    connection === lookupConnection &&
                    visitor.client === lookupClient &&
                    visitor.verification === null &&
                    JSON.stringify(lookupClient.getSession()) ===
                        lookupSessionKey,
            },
            name,
            screenNode,
            (raw) => {
                if (emailValidation) {
                    // Email inputs trim the selected string. Keep native
                    // validity while showing the stored value verbatim.
                    emailValidation.value = raw;
                    const showLiteral = emailValidation.value !== raw;
                    input.type = showLiteral ? 'text' : 'email';
                    if (showLiteral) input.inputMode = 'email';
                    else input.removeAttribute('inputmode');
                    input.setCustomValidity(
                        showLiteral ? emailValidation.validationMessage : ''
                    );
                }
                input.value = raw;
                selection = { raw, display: input.value };
            }
        );
        input.addEventListener('input', () => {
            if (emailValidation && input.type === 'text') {
                input.type = 'email';
                input.removeAttribute('inputmode');
                input.setCustomValidity('');
            }
            selection = null;
        });
        pickers.push(picker);
        const field = element('div');
        field.append(label, picker.node);
        fields.append(field);
    }
    card.append(fields);
    const actions = element('div', undefined, 'actions');
    const submitLabel =
        copy?.enableLoginPageCustomSubmitButtonLabel === true &&
        typeof copy.loginPageSubmitButtonLabel === 'string' &&
        copy.loginPageSubmitButtonLabel.trim()
            ? copy.loginPageSubmitButtonLabel
            : 'Log in and use session';
    const submit = element('button', submitLabel);
    submit.type = 'submit';
    actions.append(submit);
    const credentials = () =>
        Object.fromEntries(
            Array.from(controls, ([name, read]) => [name, read()])
        );
    let codeForm: HTMLFormElement | null = null;
    let codeInput: HTMLInputElement | null = null;
    const retireVerification = (owner: Visitor): void => {
        owner.verification = null;
        if (codeInput != null) codeInput.value = '';
        codeForm?.remove();
    };
    const canSignUp =
        settings(page.payload.publicFields).ifRecordDoesNotExist === 'signUp';
    type MissingSignupAttempt = {
        submitted: ReturnType<typeof credentials>;
        current: () => boolean;
    };
    const showDefaultMissingRecord = () =>
        status('No matching login record was found.', true);
    const loginWithCredentials = async (
        { visitor: owner, client, signal, current }: RequestContext,
        loginCredentials: ReturnType<typeof credentials>,
        onMissing = showDefaultMissingRecord
    ): Promise<(() => void) | undefined> => {
        const flow = owner.authentication?.flow;
        const result =
            flow?.screen === 'login_page'
                ? await flow.login({ loginCredentials }, { signal })
                : await client.auth.login(
                      { extensionId: page.extensionId, loginCredentials },
                      { signal }
                  );
        if (!current() || !ownsLoginCard()) return;
        if (result.type === 'found-record')
            return applyLogin(
                owner,
                page,
                'encryptedLoginToken' in result
                    ? result.encryptedLoginToken
                    : '',
                signal,
                'grant' in result ? result.grant : undefined
            );
        if (result.type === 'no-record') {
            onMissing();
            return;
        }
        owner.verification = {
            loginPage: page,
            verificationId:
                'verificationId' in result ? result.verificationId : '',
            ...('challenge' in result ? { challenge: result.challenge } : {}),
        };
        render();
        status(
            `A verification ${result.verificationType === 'email' ? 'email' : 'message'} was sent to ${getLoginVerificationDestination(page, result)}.`
        );
    };
    let signupRequiresDecision = false;
    let signupDecisionPending = false;
    const signUp = async (attempt?: MissingSignupAttempt): Promise<void> => {
        cancelLookups();
        let continueLoading: (() => void) | undefined;
        await run('Creating a visitor account…', async (context) => {
            const { visitor: owner, client, signal, current } = context;
            const ownsSignup = () =>
                current() && ownsLoginCard() && (attempt?.current() ?? true);
            if (
                owner !== visitor ||
                !ownsSignup() ||
                (attempt === undefined && signupRequiresDecision)
            )
                return;
            const signUpCredentials = attempt?.submitted ?? credentials();
            retireVerification(owner);
            const result = await client.auth.signUp(
                {
                    extensionId: page.extensionId,
                    signUpCredentials,
                },
                { signal }
            );
            if (!ownsSignup()) return;
            if (result.ok && attempt !== undefined) {
                status('Checking visitor login…');
                continueLoading = await loginWithCredentials(
                    { ...context, current: ownsSignup },
                    attempt.submitted
                );
                return;
            }
            status(
                result.ok
                    ? 'Sign-up accepted. Use the configured login flow to continue.'
                    : 'Sign-up was not accepted.',
                !result.ok
            );
        });
        continueLoading?.();
    };
    const signUpButton = canSignUp
        ? button('Sign up', () => {
              if (ownsLoginCard() && !signupRequiresDecision) void signUp();
          })
        : null;
    if (signUpButton != null) actions.append(signUpButton);
    card.append(actions);
    card.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!ownsLoginCard() || signupDecisionPending) return;
        cancelLookups();
        let continueLoading: (() => void) | undefined;
        let missingRecord: MissingSignupAttempt | undefined;
        void run('Checking visitor login…', async (context) => {
            const { visitor: owner, current } = context;
            if (owner !== visitor || !ownsLoginCard()) return;
            const loginCredentials = credentials();
            retireVerification(owner);
            continueLoading = await loginWithCredentials(
                context,
                loginCredentials,
                () => {
                    if (copy?.ifRecordDoesNotExist === 'errorMessage') {
                        const message =
                            copy.customErrorMessageIfRecordDoesNotExist;
                        const fallback = Object.hasOwn(
                            missingLoginRecordErrors,
                            page.language
                        )
                            ? missingLoginRecordErrors[page.language]
                            : missingLoginRecordErrors.en;
                        status(
                            copy.enableCustomErrorMessage === true &&
                                typeof message === 'string' &&
                                message.trim()
                                ? message
                                : fallback,
                            true
                        );
                        return;
                    }
                    showDefaultMissingRecord();
                    if (
                        page.payload.publicFields.type !== 'form' ||
                        signUpButton == null
                    )
                        return;
                    // Back returns to this Login card without making the
                    // separate signup action a shortcut around the decision.
                    signupRequiresDecision = true;
                    signupDecisionPending = true;
                    signUpButton.disabled = true;
                    missingRecord = {
                        submitted: loginCredentials,
                        current,
                    };
                }
            );
        }).then(async () => {
            if (missingRecord === undefined) {
                continueLoading?.();
                return;
            }
            const { submitted, current } = missingRecord;
            const ownsAttempt = () => ownsLoginCard() && current();
            let confirmed = false;
            if (ownsAttempt()) {
                const primary = page.payload.loginFieldNames[0];
                const value =
                    primary === undefined ? '' : (submitted[primary] ?? '');
                const masked =
                    primary !== undefined &&
                    value !== '' &&
                    shouldMaskLoginFieldInput(
                        page.payload.fieldNamesToSchemas[primary]
                    );
                confirmed = await confirmCurrent(
                    missingLoginRecordCopy(
                        page.language,
                        masked ? '••••••••' : value
                    )
                );
            }
            signupDecisionPending = false;
            if (confirmed && ownsAttempt()) await signUp(missingRecord);
        });
    });
    screenNode.append(card);
    const verification = visitor.verification;
    if (verification != null) {
        codeForm = element('form', undefined, 'card');
        const code = element('input');
        codeInput = code;
        code.autocomplete = 'one-time-code';
        code.required = true;
        codeForm.append(labeled('Verification code', code));
        const confirm = element('button', 'Confirm and use session');
        confirm.type = 'submit';
        codeForm.append(confirm);
        codeForm.addEventListener('submit', (event) => {
            event.preventDefault();
            let continueLoading: (() => void) | undefined;
            void run(
                'Confirming verification code…',
                async ({ visitor: owner, client, signal, current }) => {
                    if (
                        !codeForm?.isConnected ||
                        owner !== visitor ||
                        owner.screen !== page ||
                        owner.verification !== verification
                    )
                        return;
                    const verificationCode = code.value;
                    code.value = '';
                    const flow = owner.authentication?.flow;
                    const grant =
                        flow?.screen === 'login_page' && verification.challenge
                            ? await flow.confirmVerificationCode(
                                  {
                                      challenge: verification.challenge,
                                      verificationCode,
                                  },
                                  { signal }
                              )
                            : null;
                    const result = grant
                        ? null
                        : await client.auth.confirmVerificationCode(
                              {
                                  verificationId: verification.verificationId,
                                  verificationCode,
                                  language: page.language,
                              },
                              { signal }
                          );
                    if (
                        current() &&
                        owner.screen === page &&
                        owner.verification === verification
                    )
                        continueLoading = applyLogin(
                            owner,
                            verification.loginPage,
                            result?.encryptedLoginToken ?? '',
                            signal,
                            grant ?? undefined
                        );
                }
            ).then(() => continueLoading?.());
        });
        screenNode.append(codeForm);
    }
};

const noSignatureMethodsMessages = {
    en: 'No signature methods are enabled.',
    es: 'No hay métodos de firma habilitados.',
    fr: 'Aucune méthode de signature n’est activée.',
    vi: 'Không có phương thức ký nào được bật.',
    nl: 'Er zijn geen ondertekeningsmethoden ingeschakeld.',
    de: 'Es sind keine Signaturmethoden aktiviert.',
    ja: '有効な署名方法がありません。',
    ko: '활성화된 서명 방법이 없습니다.',
    pt: 'Nenhum método de assinatura está habilitado.',
    cs: 'Nejsou povoleny žádné způsoby podpisu.',
    he: 'לא הופעלו שיטות חתימה.',
    it: 'Nessun metodo di firma è abilitato.',
    ka: 'ხელმოწერის არცერთი მეთოდი არ არის ჩართული.',
    'zh-Hans': '未启用任何签名方式。',
    ca: 'No hi ha cap mètode de signatura habilitat.',
} satisfies Record<RuntimeLanguage, string>;

const manualComputeLabels = {
    en: 'Save and Continue',
    es: 'Guardar y Continuar',
    fr: 'Enregistrer et continuer',
    vi: 'Lưu và Tiếp tục',
    nl: 'Opslaan en doorgaan',
    de: 'Speichern und fortfahren',
    ja: '保存して続行',
    ko: '저장하고 계속',
    pt: 'Salvar e Continuar',
    cs: 'Uložit a pokračovat',
    he: 'שמור והמשך',
    it: 'Salva e continua',
    ka: 'შეინახე და გააგრძელე',
    'zh-Hans': '保存并继续',
    ca: 'Desa i continua',
} satisfies Record<RuntimeLanguage, string>;

const unconditionalManualComputeFields = ({
    fieldIdsInForm,
    fieldIdsToSchemas,
}: FormLoadedResult['payload']): ReadonlySet<string> | null => {
    const fieldIds = new Set<string>();
    let sectionHasConditions = false;
    for (const fieldId of fieldIdsInForm) {
        const field = fieldIdsToSchemas[fieldId];
        // Missing metadata could hide a section boundary.
        if (!Object.hasOwn(fieldIdsToSchemas, fieldId) || field == null)
            return null;
        const config = field.miniExtConfig;
        const hasConditions =
            config != null &&
            'conditionalFields' in config &&
            config.conditionalFields != null;
        // Native submission uses the raw title, even for a hidden heading.
        if (
            config != null &&
            'headerSectionTitle' in config &&
            typeof config.headerSectionTitle === 'string' &&
            config.headerSectionTitle.trim() !== ''
        )
            sectionHasConditions =
                hasConditions &&
                'applyFieldConditionsToSection' in config &&
                config.applyFieldConditionsToSection === true;
        if (
            !sectionHasConditions &&
            !hasConditions &&
            field.airtableField.isComputed === false &&
            !(
                config != null &&
                ('filterLinkedRecordsConditionFields' in config ||
                    'conditionalLinkedRecordFilterFields' in config)
            )
        )
            fieldIds.add(fieldId);
    }
    return fieldIds;
};

const isManualComputeScalar = (
    type: string,
    value: AirtableValue | undefined
): boolean => {
    switch (type) {
        case AirtableFieldType.SINGLE_LINE_TEXT:
        case AirtableFieldType.MULTILINE_TEXT:
        case AirtableFieldType.EMAIL:
        case AirtableFieldType.URL:
        case AirtableFieldType.PHONE_NUMBER:
        case AirtableFieldType.DATE:
        case AirtableFieldType.DATE_TIME:
            return value === null || typeof value === 'string';
        case AirtableFieldType.NUMBER:
        case AirtableFieldType.PERCENT:
        case AirtableFieldType.CURRENCY:
        case AirtableFieldType.DURATION:
        case AirtableFieldType.RATING:
            return (
                value === null ||
                (typeof value === 'number' && Number.isFinite(value))
            );
        case AirtableFieldType.CHECKBOX:
            return value === null || typeof value === 'boolean';
        default:
            return false;
    }
};

// Native public Form IP collection notice, keyed by the loaded Form language.
const ipDisclosureMessages = {
    en: 'Your IP address will be collected when you submit this form.',
    es: 'Su dirección IP se recopilará cuando envíe este formulario.',
    fr: 'Votre adresse IP sera collectée lorsque vous soumettrez ce formulaire.',
    vi: 'Địa chỉ IP của bạn sẽ được thu thập khi bạn gửi biểu mẫu này.',
    nl: 'Uw IP-adres wordt verzameld wanneer u dit formulier indient.',
    de: 'Ihre IP-Adresse wird gesammelt, wenn Sie dieses Formular senden.',
    ja: 'このフォームを送信すると、IPアドレスが収集されます。',
    ko: '이 양식을 제출하면 IP 주소가 수집됩니다.',
    pt: 'Seu endereço IP será coletado quando você enviar este formulário.',
    cs: 'Vaše IP adresa bude při odesílání tohoto formuláře shromážděna.',
    he: 'כתובת ה- IP שלך תאוסף כאשר תשלח טופס זה.',
    it: 'Il tuo indirizzo IP verrà raccolto quando invii questo modulo.',
    ka: 'თქვენი IP მისამართი შეიგზავნება როდესაც გაგზავნთ ამ ფორმას.',
    'zh-Hans': '提交此表单时，将收集您的IP地址。',
    ca: 'La seva adreça IP serà recollida quan enviï aquest formulari.',
} satisfies Record<RuntimeLanguage, string>;

// Native treats a hidden linked-record finder without create or unlink as read-only.
const canEditForTrackingDisclosure = ({
    readOnly,
    fieldType,
    schema: { miniExtConfig: config },
}: LoadedFormFieldDescriptor): boolean => {
    if (readOnly) return false;
    if (
        fieldType !== AirtableFieldType.MULTIPLE_RECORD_LINKS ||
        config == null ||
        !('recordFinderMode' in config) ||
        config.recordFinderMode !== 'hide-finder'
    )
        return true;
    return (
        ('allowUnlinkingRecords' in config &&
            config.allowUnlinkingRecords === true) ||
        ('allowCreatingRecords' in config &&
            config.allowCreatingRecords === true)
    );
};

const renderForm = (page: FormLoadedResult): void => {
    const visitor = visitors[activeVisitor];
    const context = visitor.formContext;
    const scope = formRecoveryScope(visitor, page);
    const loadVersion = visitor.formLoadVersion;
    const recordId =
        page.payload.formRecord.type === 'edit'
            ? page.payload.formRecord.recordId
            : null;
    const formAction = recordId == null ? 'Create' : 'Edit';
    const opening = visitor.outerFormOpening;
    const ownsOpening = () =>
        opening != null &&
        visitor.outerFormOpening === opening &&
        page === opening.page &&
        recordId === opening.recordId &&
        loadVersion === opening.loadVersion &&
        visitor.revision === opening.revision &&
        visitor.root === opening.root &&
        visitor.portal === opening.portal;
    const presentOuterForm = ownsOpening();
    // A retained page can lose its presentation lease when visitors switch.
    // It must still never borrow the ordinary Create draft or another source.
    const duplicate =
        recordId == null &&
        opening?.page === page &&
        loadVersion === opening.loadVersion
            ? opening.duplicate
            : undefined;
    const visibilityFor = (
        data: Readonly<Record<string, AirtableValue>>,
        form = page
    ) =>
        composeFormFieldVisibility({
            fieldIds: form.payload.fieldIdsInForm.filter(
                (id) => form.payload.fieldIdsToSchemas[id] != null
            ),
            fieldIdsToSchemas: form.payload.fieldIdsToSchemas,
            airtableFields: Object.values(form.payload.fieldIdsToSchemas).map(
                (schema) => schema.airtableField
            ),
            data,
            formRecordType: form.payload.formRecord.type,
            evaluationMode: 'runtime',
            invalidConditionMode: 'strict',
        });
    const freshVisibility =
        duplicate == null ? null : visibilityFor(page.payload.formRecord.data);
    const acceptedCopies =
        duplicate?.copiedFieldIds.some(
            (fieldId) =>
                freshVisibility?.[fieldId]?.type === 'visible' &&
                page.payload.formFieldIdsWithUnsavedChanges.includes(fieldId) &&
                Object.hasOwn(page.payload.formRecord.data, fieldId)
        ) ?? false;
    const adjacentEdit = presentOuterForm ? opening?.navigation : undefined;
    // A new list can retire the Form's wire authority without removing the
    // mounted draft. Dismissal must still honor that draft's local edits.
    const ownsRetainedPanelDraft = () =>
        (adjacentEdit != null || duplicate != null) &&
        ownsOpening() &&
        recovery.blocking(scope, recordId) == null;
    const formQueries =
        visitor.formQueries?.page === page &&
        visitor.formQueries.loadVersion === loadVersion
            ? visitor.formQueries
            : null;
    const cascadeQuery = structuredClone(formQueries?.cascade ?? {});
    const saveQuery = structuredClone(formQueries?.save ?? {});
    const candidate = visitor.recoveryCandidate;
    const card = element('form', undefined, 'card');
    if (formQueries?.diagnostic != null)
        card.append(
            element('p', formQueries.diagnostic, 'child-query-diagnostic')
        );
    card.noValidate = true; // Display the server's complete validation result.
    if (presentOuterForm && recordId != null && opening?.recordTitle != null) {
        const recordTitle = element('h2', opening.recordTitle);
        recordTitle.dataset.portalChildRecordTitle = '';
        recordTitle.title = opening.recordTitle;
        card.append(recordTitle);
    }
    const heading = element('h2', page.payload.extensionName ?? 'Custom Form');
    card.append(heading);
    const navigationSlot = adjacentEdit == null ? null : element('div');
    if (navigationSlot) card.append(navigationSlot);
    const currentBack = () =>
        !formRetired &&
        card.isConnected &&
        visitors[activeVisitor] === visitor &&
        visitor.screen === page &&
        visitor.formLoadVersion === loadVersion;
    const canReturnToPortal = (): boolean => {
        if (!currentBack()) return false;
        const pending =
            (mayUseForm() || ownsRetainedPanelDraft()) &&
            pendingFiles.pending();
        if (!currentBack()) return false;
        if (!pending) return true;
        status(
            'Upload or clear pending file selections before returning to the Portal.',
            true
        );
        return false;
    };
    const returnToPortal = (): void => {
        visitor.screen = visitor.root;
        visitor.formContext = { type: 'direct-url' };
        visitor.formParentScope = null;
        visitor.formQueries = null;
        visitor.outerFormOpening = null;
        render();
    };
    if (visitor.root != null && !presentOuterForm)
        card.append(
            button('Back to Portal', () => {
                if (canReturnToPortal()) returnToPortal();
            })
        );
    const inspectionAttempt =
        candidate?.outcome === 'unknown' && candidate.acknowledgment === 'none'
            ? candidate
            : recovery.blocking(scope, recordId);
    const freshInspection =
        recordId != null &&
        inspectionAttempt != null &&
        loadVersion > inspectionAttempt.loadVersion &&
        sameRecoveryRelationship(scope, inspectionAttempt.scope) &&
        (visitor.formAuthority?.() ?? true);
    const openDraft = (store: FormDraftStore<AirtableValue>) =>
        openLoadedFormDraft({
            store,
            loaded: page,
            parent: visitor.formParentScope,
        });
    const ordinary = visitor.drafts.ordinary;
    const { store: drafts, handle } =
        duplicate == null
            ? { store: ordinary, handle: openDraft(ordinary) }
            : visitor.drafts.openDuplicate({
                  sourceRecordId: duplicate.sourceRecordId,
                  loadVersion,
                  retainedFieldIds: duplicate.retainedFieldIds.filter(
                      (fieldId) =>
                          freshVisibility?.[fieldId]?.type === 'visible'
                  ),
                  open: openDraft,
                  eligibleEdits(fresh, edits) {
                      let allowed = edits.filter(([fieldId, value]) => {
                          const schema =
                              page.payload.fieldIdsToSchemas[fieldId];
                          return (
                              schema != null &&
                              canRetainPortalDuplicateValue(value, schema)
                          );
                      });
                      // An edit to one field can hide another. Recheck after each
                      // removal without admitting any previously hidden field.
                      while (allowed.length !== 0) {
                          const visibility = visibilityFor({
                              ...fresh,
                              ...Object.fromEntries(allowed),
                          });
                          const visible = allowed.filter(
                              ([fieldId]) =>
                                  visibility[fieldId]?.type === 'visible'
                          );
                          if (visible.length === allowed.length)
                              return visible.map(([fieldId]) => fieldId);
                          allowed = visible;
                      }
                      return [];
                  },
              });
    let draft = handle;
    if (freshInspection) {
        // The journal already retains the earlier input as reference only.
        // A newer response is not inspected while an old cached draft masks it.
        drafts.discard(draft);
        draft = openDraft(drafts);
    }
    const uncertainDraftScope =
        duplicate == null
            ? draft.scope
            : JSON.stringify([
                  'duplicate',
                  duplicate.sourceRecordId,
                  draft.scope,
              ]);
    const ownsForm = (): boolean =>
        card.isConnected &&
        visitors[activeVisitor] === visitor &&
        visitor.screen === page &&
        visitor.formLoadVersion === loadVersion &&
        (visitor.formAuthority?.() ?? true) &&
        drafts.snapshot(draft) != null;
    const mayUseForm = (): boolean =>
        ownsForm() &&
        recovery.blocking(scope, recordId) == null &&
        !(
            candidate?.outcome === 'unknown' &&
            candidate.acknowledgment === 'none'
        );
    let updateComments = (): void => {};
    let reviewPending = false;
    let reviewIntentRevision = 0;
    let formRetired = false;
    let updateValidationPresentation = (): void => {};
    let updateRecoveryReferences = (): void => {};
    let formProgress: BrowserCreateProgress | null = null;
    let progressInputRevision = 0;
    let progressSaveCleanups = 0;
    let activeUpload: RecoveryAttempt | null = null;
    let pageReviewPresentation: AbortController | null = null;
    let retirePageReview = (): void => {};
    const controls = new Map<string, FieldControl>();
    const editedFields = new Set<string>();
    const invalidCloseMessage =
        'Correct the highlighted value before closing the ' +
        formAction +
        ' form.';
    let invalidCloseField: string | null = null;
    const childPanels = new Map<
        string,
        ReturnType<typeof createLinkedChildPanel>
    >();
    const childBlocksParent = () =>
        [...childPanels.values()].some((panel) => panel.blocksParent());
    let updateChildParentActivity = () => {};
    const manualPages =
        settings(page.payload.publicFields).multiPageFormMode === 'multi-page';
    let formPages: FormPageOwner | null = null;
    let currentPageFields: Set<string> | null = null;
    const pageFields = new Map<string, HTMLDivElement>();
    const inCurrentPage = (id: string): boolean =>
        currentPageFields == null || currentPageFields.has(id);
    let updatePageNavigation = (_snapshot?: FormPageSnapshot): void => {};
    let updateManualComputeAction = (): void => {};
    let updateSelectAvailability = (): void => {};
    const linkedFilterViews = new Map<string, ConditionalLinkedFilters>();
    const formClient = visitor.client;
    const formRevision = visitor.revision;
    const formSession = formClient == null ? null : sessionKey(formClient);
    const ownsLinkedRender = (): boolean =>
        ownsForm() &&
        visitor.client === formClient &&
        visitor.revision === formRevision &&
        formClient != null &&
        sessionKey(formClient) === formSession;
    const ownsLinkedFilters = (): boolean => mayUseForm() && ownsLinkedRender();
    // Constructors may read the epoch before the normalized observer exists.
    // All accepted owners begin at zero; later observations use the same clock.
    let bindingConfigurationRevision = () => 0;
    const invalidEditedInputs = (): HTMLInputElement[] => {
        const invalid: HTMLInputElement[] = [];
        for (const [fieldId, control] of controls) {
            if (
                !editedFields.has(fieldId) ||
                !inCurrentPage(fieldId) ||
                fieldVisibility[fieldId]?.type !== 'visible'
            )
                continue;
            const input =
                control.invalidInput?.() ??
                (ownsRetainedPanelDraft() && control.invalidInput
                    ? control.node.querySelector<HTMLInputElement>(
                          'input[aria-invalid="true"]'
                      )
                    : null);
            if (input?.isConnected && !input.closest('[hidden]'))
                invalid.push(input);
        }
        return invalid;
    };
    const canLeaveMountedForm = () =>
        request == null &&
        !screenNode.inert &&
        !reviewPending &&
        !childBlocksParent() &&
        canReturnToPortal();
    const returnWithOpener = () => {
        if (!opening) return;
        returnToPortal();
        const { button: opener, portal, root, revision } = opening;
        if (
            visitors[activeVisitor] === visitor &&
            visitor.revision === revision &&
            visitor.screen === root &&
            visitor.portal === portal &&
            opener.isConnected &&
            portal.node.contains(opener) &&
            !opener.matches(':disabled') &&
            !opener.closest('[hidden], [inert]') &&
            (opening.canRestoreFocus?.() ?? true)
        )
            opener.focus({ preventScroll: true });
    };
    const discardInvalid = button(
        'Discard invalid input and return to Portal',
        async () => {
            const canDiscard = () =>
                ownsRetainedPanelDraft() &&
                !ownsForm() &&
                canLeaveMountedForm();
            if (!canDiscard()) return;
            const raw = invalidEditedInputs().map((input) => ({
                input,
                value: input.value,
            }));
            if (raw.length === 0) return;
            const revision = drafts.revision(draft);
            const rawRevision = progressInputRevision + pendingFiles.revision();
            const confirmed = await confirmCurrent({
                title: 'Discard invalid input?',
                message:
                    'The Portal list changed, so this Form can no longer edit the highlighted values. Discard the invalid input to return. Your other draft changes will be kept.',
                confirmLabel: 'Discard invalid input',
                cancelLabel: 'Keep form open',
            });
            if (
                !confirmed ||
                !canDiscard() ||
                drafts.revision(draft) !== revision ||
                progressInputRevision + pendingFiles.revision() !== rawRevision
            )
                return;
            const current = invalidEditedInputs();
            if (
                current.length === raw.length &&
                raw.every(
                    ({ input, value }, index) =>
                        input === current[index] && input.value === value
                )
            )
                returnWithOpener();
        }
    );
    discardInvalid.hidden = true;
    if (presentOuterForm && (adjacentEdit != null || duplicate != null))
        card.append(discardInvalid);
    const canCloseWithCurrentInput = (): boolean => {
        const [invalid] = invalidEditedInputs();
        if (!invalid) return true;
        if (ownsRetainedPanelDraft() && !ownsForm()) {
            status(
                'The Portal list changed. Discard the invalid input to return to the Portal.',
                true
            );
            discardInvalid.hidden = false;
            discardInvalid.focus();
        } else {
            invalidCloseField = invalid.dataset.fieldId ?? null;
            status(invalidCloseMessage, true);
            if (!invalid.disabled && !invalid.closest('[inert]'))
                invalid.focus();
        }
        return false;
    };
    const outerPanel =
        presentOuterForm && opening != null
            ? createOuterFormPanel({
                  card,
                  title: formAction + ' record',
                  isCurrent: () => ownsOpening() && currentBack(),
                  readDraft: () => {
                      const revision = drafts.revision(draft);
                      const snapshot = drafts.snapshot(draft);
                      return revision == null || snapshot == null
                          ? null
                          : {
                                revision,
                                rawRevision:
                                    progressInputRevision +
                                    pendingFiles.revision(),
                                // Ordinary prefills remain clean until edited.
                                // Decoded Duplicate copies are unsaved input.
                                dirty:
                                    (revision > 0 || acceptedCopies) &&
                                    (mayUseForm() ||
                                        ownsRetainedPanelDraft()) &&
                                    snapshot.dirtyFieldIds.length > 0,
                            };
                  },
                  canDismiss: () =>
                      canLeaveMountedForm() && canCloseWithCurrentInput(),
                  confirmClose: (signal) =>
                      confirmCurrent({
                          title: 'Close ' + formAction + ' form?',
                          message:
                              'You can keep editing or close now and resume your unsaved draft by reopening ' +
                              (duplicate != null
                                  ? 'this duplicate.'
                                  : recordId == null
                                    ? 'Create.'
                                    : 'this record.'),
                          confirmLabel: 'Confirm close',
                          cancelLabel: 'Keep editing',
                          signal,
                      }),
                  onClose: returnWithOpener,
              })
            : null;
    const attachForm = (): void => {
        if (outerPanel) outerPanel.mount(screenNode);
        else screenNode.append(card);
    };
    // The controller's accepted-render fence must be live before its first snapshot.
    attachForm();
    if (
        adjacentEdit != null &&
        opening != null &&
        outerPanel != null &&
        navigationSlot != null
    ) {
        const portalLanguage = opening.root.language;
        const language = Object.hasOwn(adjacentEditLabels, portalLanguage)
            ? portalLanguage
            : 'en';
        if (outerEditNavigation?.language !== language) {
            outerEditNavigation?.controls.dispose();
            const [previous, next] = adjacentEditLabels[language];
            outerEditNavigation = {
                language,
                controls: createDOMPortalSidePanelNavigation({
                    document,
                    labels: { previous, next, group: 'Adjacent records' },
                }),
            };
        }
        const { controls } = outerEditNavigation;
        const session = String(loadVersion);
        const isCurrent = (intent: PortalSidePanelNavigationRequest) =>
            currentBack() &&
            ownsOpening() &&
            intent.sourceExtensionSessionId === session &&
            adjacentEdit.isCurrent(intent);
        let prepared: {
            intent: PortalSidePanelNavigationRequest;
            draftCurrent(): boolean;
        } | null = null;
        const host: PortalSidePanelNavigationHost = {
            isCurrent,
            async confirmDismissal(intent) {
                prepared = null;
                const trigger = navigationSlot.querySelector<HTMLButtonElement>(
                    '[data-portal-navigation-direction="' + intent.type + '"]'
                );
                if (!trigger || !isCurrent(intent)) return false;
                let accepted = false;
                await outerPanel.requestDismissal(
                    trigger,
                    (draftCurrent) => {
                        if (!isCurrent(intent)) return;
                        prepared = { intent, draftCurrent };
                        accepted = true;
                    },
                    intent.signal
                );
                return accepted;
            },
            async openAdjacent(intent) {
                const held = prepared;
                prepared = null;
                if (
                    held?.intent !== intent ||
                    !isCurrent(intent) ||
                    !held.draftCurrent()
                )
                    throw new Error(
                        'The source Form changed before navigation.'
                    );
                await adjacentEdit.open(
                    intent,
                    () => isCurrent(intent) && held.draftCurrent(),
                    () => controls.cancel(intent)
                );
            },
        };
        refreshOuterEditFrame = () => {
            const frame =
                currentBack() && ownsOpening()
                    ? adjacentEdit.frame(session)
                    : null;
            if (frame) controls.mount(navigationSlot, frame, host);
            else controls.clear();
        };
        refreshOuterEditFrame();
    } else {
        outerEditNavigation?.controls.clear();
    }
    const bindingOwner =
        formClient == null || !ownsForm()
            ? null
            : createFormFieldBindings({
                  client: formClient,
                  loaded: page,
                  configurationRevision: () => bindingConfigurationRevision(),
                  store: drafts,
                  parent: visitor.formParentScope,
                  saveOptions: {
                      captchaVal: null,
                      isComputeMode: false,
                      searchQuery: saveQuery,
                      context,
                      conditionalLinkedRecordFieldIdsToFilteringValues: {},
                  },
                  getScope: () => ({
                      ownerId: String(activeVisitor),
                      revision: visitor.revision,
                  }),
                  isCurrent: () =>
                      ownsForm() &&
                      !formRetired &&
                      visitor.client === formClient,
                  canWrite: mayUseForm,
                  canWriteField: (id) =>
                      manualPages || fieldVisibility[id]?.type === 'visible',
              });
    const configurationKey = (
        schemas = page.payload.fieldIdsToSchemas
    ): string =>
        JSON.stringify([
            page.extensionId,
            page.payload.extensionAccessToken,
            page.payload.formRecord.type === 'edit'
                ? [
                      page.payload.formRecord.type,
                      page.payload.formRecord.recordId,
                      page.payload.formRecord.tableId,
                  ]
                : [page.payload.formRecord.type],
            page.payload.fieldIdsInForm,
            schemas,
            page.payload.linkedRecordFieldIdToDetailFields,
            page.payload.publicFields,
            page.payload.persistedAddOnlyAttachmentValuesByFieldId,
            visitor.formContext,
            visitor.formParentScope,
            connection,
            formClient == null ? null : sessionKey(formClient),
        ]);
    let reviewConfiguration = configurationKey();
    let reviewConfigurationRevision = 0;
    const observeReviewConfiguration = (): number => {
        const next = configurationKey();
        if (next !== reviewConfiguration) {
            reviewConfiguration = next;
            reviewConfigurationRevision++;
            pageReviewPresentation?.abort();
        }
        return reviewConfigurationRevision;
    };
    // Successful Add Choice installs native choices into this accepted owner.
    // Keep every other configuration change in the navigation epoch.
    const navigationConfigurationKey = (): string => {
        const schemas = structuredClone(page.payload.fieldIdsToSchemas);
        for (const schema of Object.values(schemas)) {
            const config = schema.airtableField.config;
            if (
                (schema.fieldType === 'singleSelect' ||
                    schema.fieldType === 'multipleSelects') &&
                config.type === schema.fieldType &&
                config.options != null &&
                Object.hasOwn(config.options, 'choices') &&
                Array.isArray(config.options.choices)
            )
                config.options.choices = [];
        }
        return configurationKey(schemas);
    };
    let navigationConfiguration = navigationConfigurationKey();
    let navigationConfigurationRevision = 0;
    const observeNavigationConfiguration = (): number => {
        const next = navigationConfigurationKey();
        if (next !== navigationConfiguration) {
            navigationConfiguration = next;
            navigationConfigurationRevision++;
        }
        return navigationConfigurationRevision;
    };
    bindingConfigurationRevision = observeNavigationConfiguration;
    const pendingPanel = element('section');
    pendingPanel.setAttribute('aria-label', 'Pending attachment selections');
    const pendingInputs = new Set<HTMLInputElement>();
    const pendingStatuses = new Map<HTMLInputElement, HTMLElement>();
    const pendingControllers = new Map<
        HTMLInputElement,
        FormAttachmentController
    >();
    const clearPending = button('Clear pending files', () => {
        let cleared = false;
        for (const input of pendingInputs)
            if (
                pendingFiles.capture(input) != null &&
                pendingFiles.clear(input)
            ) {
                pendingControllers.get(input)?.clear();
                cleared = true;
            }
        if (cleared) status('Pending file selections cleared.');
    });
    clearPending.hidden = pendingPanel.hidden = true;
    pendingPanel.append(clearPending);
    const pendingFiles = createPendingFiles(
        () =>
            (ownsForm() || (currentBack() && ownsRetainedPanelDraft())) &&
            visitor.client === formClient &&
            visitor.revision === formRevision &&
            formClient != null &&
            sessionKey(formClient) === formSession,
        () => {
            clearPending.hidden = pendingPanel.hidden = !pendingFiles.pending();
            for (const [input, notice] of pendingStatuses)
                notice.textContent =
                    pendingFiles.capture(input) == null
                        ? 'No file selected.'
                        : 'File selected; upload or clear explicitly.';
            for (const [input, model] of pendingControllers) {
                const captured = pendingFiles.capture(input);
                if (captured == null) model.clear();
                else model.select([captured.file]);
            }
            pageReviewPresentation?.abort();
            if (reviewPending) cancelConfirmation();
        }
    );
    let metadataPromise: Promise<RuntimeTableStates> | null = null;
    const linkedPresentation = createLinkedReviewPresentation(
        page,
        ownsLinkedRender
    );
    const readFilterMetadata = (context: {
        client: MiniExtensionsClient;
        signal: AbortSignal;
        current(): boolean;
    }): Promise<RuntimeTableStates> => {
        context.signal.throwIfAborted();
        if (
            !ownsLinkedFilters() ||
            !context.current() ||
            context.client !== formClient
        )
            throw new Error('Reopen the current Form before loading filters.');
        if (metadataPromise == null) {
            const pending = context.client.linkedRecords
                .loadSelectedRecords(
                    { extensionAccessToken: page.payload.extensionAccessToken },
                    {
                        signal: context.signal,
                        session: context.client.getSession(),
                    }
                )
                .then((result) => {
                    if (
                        !context.signal.aborted &&
                        ownsLinkedFilters() &&
                        context.current()
                    )
                        linkedPresentation.acceptHydration(result);
                    return result;
                });
            metadataPromise = pending;
            // A failed read permits a new explicit Load action, never an automatic retry.
            void pending.catch(() => {
                if (metadataPromise === pending) metadataPromise = null;
            });
        }
        return metadataPromise;
    };
    const retainInput = (
        attempt: RecoveryAttempt,
        selectedFile?: { fieldId: string }
    ): void => {
        const snapshot = drafts.snapshot(draft);
        attempt.retainedInput = (snapshot?.dirtyFieldIds ?? []).flatMap(
            (fieldId) => {
                const schema = page.payload.fieldIdsToSchemas[fieldId];
                const control = controls.get(fieldId);
                if (
                    schema?.airtableField.id !== fieldId ||
                    control == null ||
                    fieldVisibility[fieldId]?.type !== 'visible'
                )
                    return [];
                const config = schema.miniExtConfig;
                // Masked values must never enter the reference journal.
                if (hasMaskedValuePolicy(config)) return [];
                if (schema.fieldType === AirtableFieldType.MULTIPLE_ATTACHMENTS)
                    return [];
                if (!control.editable) return [];
                const text = displayValue(snapshot!.data[fieldId]);
                const entry = { title: schema.airtableField.name, value: text };
                retainedInputFields.set(entry, fieldId);
                return [entry];
            }
        );
        if (
            selectedFile != null ||
            (snapshot?.dirtyFieldIds ?? []).some(
                (fieldId) =>
                    page.payload.fieldIdsToSchemas[fieldId]?.fieldType ===
                    AirtableFieldType.MULTIPLE_ATTACHMENTS
            )
        ) {
            const notice = {
                title: 'Attachment activity',
                value: 'Attachment details are not retained.',
            };
            retainedInputFields.set(notice, null);
            attempt.retainedInput.push(notice);
        }
    };
    const formControlDisposers: Array<() => void> = [];
    disposeFormControls = () => {
        formRetired = true;
        outerPanel?.dispose();
        updateValidationPresentation = () => {};
        updateRecoveryReferences = () => {};
        retirePageReview();
        formProgress?.retire();
        formPages?.dispose();
        for (const panel of childPanels.values()) {
            panel.destroy();
            panel.close();
        }
        childPanels.clear();
        for (const stop of formControlDisposers) stop();
        bindingOwner?.destroy();
        linkedPresentation.retire();
        pendingFiles.retire();
        pendingInputs.clear();
        pendingStatuses.clear();
        if (reviewPending) cancelConfirmation();
        updateFormActivity = () => {};
        for (const view of linkedFilterViews.values()) view.destroy();
        linkedFilterViews.clear();
        for (const control of controls.values()) control.destroy();
        controls.clear();
    };
    const fields = element('div', undefined, 'fields');
    if (manualPages) {
        const rejectInactiveInput = (event: Event): void => {
            if (!(event.target instanceof HTMLElement)) return;
            const id = event.target
                .closest('[data-form-page-field-id]')
                ?.getAttribute('data-form-page-field-id');
            if (id == null || inCurrentPage(id)) return;
            event.preventDefault();
            event.stopImmediatePropagation();
        };
        for (const type of [
            'beforeinput',
            'input',
            'change',
            'click',
            'keydown',
            'compositionstart',
            'compositionupdate',
            'compositionend',
        ])
            fields.addEventListener(type, rejectInactiveInput, true);
    }
    const observeProgressInput = () => {
        progressInputRevision++;
        pageReviewPresentation?.abort();
        formProgress?.changed();
    };
    fields.addEventListener('input', observeProgressInput, true);
    fields.addEventListener('change', observeProgressInput, true);
    const visibilityMessage = element(
        'p',
        'Some fields cannot be displayed with this published configuration. Review the Form configuration before saving.',
        'error'
    );
    visibilityMessage.setAttribute('role', 'alert');
    let fieldVisibility: Readonly<Record<string, FormFieldVisibility>> = {};
    const ownsAddressReads = (): boolean =>
        ownsLinkedFilters() && !screenNode.inert && !fields.inert;
    const directRootForm =
        !page.payload.hasParentExtension &&
        context.type === 'direct-url' &&
        visitor.root === null &&
        visitor.formParentScope === null;
    const headerDescription =
        directRootForm && page.payload.formRecord.type === 'create'
            ? createFormDescription(
                  page.language,
                  () => {
                      if (formRetired || !ownsLinkedRender()) return null;
                      const config = settings(page.payload.publicFields);
                      const fieldId = config.formHeaderDescriptionField;
                      if (
                          config.enableFormDescription !== true ||
                          config.formHeaderDescriptionType !==
                              'airtableField' ||
                          typeof fieldId !== 'string' ||
                          fieldVisibility[fieldId]?.type !== 'visible' ||
                          !Object.hasOwn(
                              page.payload.fieldIdsToSchemas,
                              fieldId
                          )
                      )
                          return null;
                      const schema = page.payload.fieldIdsToSchemas[fieldId];
                      if (
                          schema?.airtableField.id !== fieldId ||
                          schema.fieldType !==
                              schema.airtableField.config.type ||
                          hasMaskedValuePolicy(schema.miniExtConfig)
                      )
                          return null;
                      return {
                          truncate: config.truncateDescription === true,
                          field: {
                              status: 'resolved',
                              field: schema.airtableField,
                              value: drafts.read(draft, fieldId),
                          },
                      };
                  },
                  () => !formRetired && ownsAddressReads()
              )
            : null;
    if (headerDescription != null) {
        heading.after(headerDescription.node);
        formControlDisposers.push(headerDescription.destroy);
    }
    let focusOpening =
        outerPanel != null && opening?.arrivedFromAdjacent !== true;
    updateFormActivity = () => {
        headerDescription?.refresh();
        if (focusOpening && outerPanel?.focusClose()) focusOpening = false;
        observeReviewConfiguration();
        for (const [fieldId, control] of controls) {
            if ('refresh' in control && typeof control.refresh === 'function')
                control.refresh();
            control.setActive?.(
                ownsAddressReads() &&
                    inCurrentPage(fieldId) &&
                    fieldVisibility[fieldId]?.type === 'visible'
            );
        }
        updatePageNavigation();
        updateManualComputeAction();
        for (const panel of childPanels.values()) panel.refresh();
    };
    const updateFieldVisibility = (): void => {
        const snapshot = drafts.snapshot(draft);
        if (snapshot == null) return;
        fieldVisibility = visibilityFor(snapshot.data);
        bindingOwner?.refresh();
        const confirmation = stayConfirmation;
        if (
            confirmation &&
            !confirmation.isCurrent() &&
            stayConfirmation === confirmation
        )
            clearStayConfirmation();
        for (const [fieldId, control] of controls)
            control.node.hidden = fieldVisibility[fieldId]?.type !== 'visible';
        updateFormActivity();
        visibilityMessage.hidden = !Object.values(fieldVisibility).some(
            (result) => result.type === 'blocked'
        );
        updateValidationPresentation();
        updateRecoveryReferences();
    };
    const ownerWindow = card.ownerDocument.defaultView;
    if (
        directRootForm &&
        recordId != null &&
        ownerWindow != null &&
        bindingOwner != null
    ) {
        const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
            if (
                !event.cancelable ||
                formRetired ||
                request != null ||
                !ownsLinkedRender()
            )
                return;
            const { status, draft: currentDraft } =
                bindingOwner.controller.getState();
            if (status !== 'ready' || !currentDraft?.dirtyFieldIds.length)
                return;
            event.preventDefault();
            // A nonempty legacy marker requests the browser-owned warning.
            event.returnValue = 'true';
        };
        ownerWindow.addEventListener('beforeunload', warnBeforeLeaving);
        formControlDisposers.push(() =>
            ownerWindow.removeEventListener('beforeunload', warnBeforeLeaving)
        );
    }
    const useNextValidationSummary =
        directRootForm && manualPages && bindingOwner != null;
    const portalLinkedEdit =
        page.payload.hasParentExtension &&
        page.payload.formRecord.type === 'edit' &&
        context.type === 'modal' &&
        visitor.formParentScope !== null &&
        visitor.formAuthority !== null;
    for (const fieldId of page.payload.fieldIdsInForm) {
        const schema = page.payload.fieldIdsToSchemas[fieldId];
        if (schema == null) continue;
        const createdChoices = drafts.choices(draft, fieldId);
        const fieldConfig = schema.airtableField.config;
        if (
            createdChoices.length !== 0 &&
            (fieldConfig.type === AirtableFieldType.SINGLE_SELECT ||
                fieldConfig.type === AirtableFieldType.MULTIPLE_SELECTS)
        ) {
            const choices = new Map(
                (fieldConfig.options?.choices ?? []).map((choice) => [
                    choice.id,
                    choice,
                ])
            );
            for (const choice of createdChoices) choices.set(choice.id, choice);
            fieldConfig.options = {
                ...fieldConfig.options,
                choices: [...choices.values()],
            };
        }
        const control: FieldControl =
            schema.fieldType === AirtableFieldType.MULTIPLE_ATTACHMENTS
                ? formAttachmentControl(
                      page,
                      fieldId,
                      drafts.read(draft, fieldId)
                  )
                : bindingOwner == null
                  ? formFieldControl(
                        schema,
                        drafts.read(draft, fieldId),
                        () => {},
                        true
                    )
                  : mountBoundFormField(
                        bindingOwner.field(fieldId),
                        schema,
                        () => {
                            if (
                                !mayUseForm() ||
                                fieldVisibility[fieldId]?.type !== 'visible'
                            )
                                return;
                            if (reviewPending) cancelConfirmation();
                            if (invalidCloseField === fieldId) {
                                invalidCloseField = null;
                                if (
                                    statusNode.textContent ===
                                    invalidCloseMessage
                                )
                                    status('');
                            }
                            try {
                                bindingOwner.refresh();
                                updateFieldVisibility();
                                updateSelectAvailability();
                            } catch (error) {
                                status(
                                    error instanceof Error
                                        ? error.message
                                        : 'Invalid field value.',
                                    true
                                );
                            }
                        },
                        formClient == null
                            ? undefined
                            : {
                                  extensionAccessToken:
                                      page.payload.extensionAccessToken,
                                  reads: formClient.addresses,
                                  isCurrent: () =>
                                      ownsAddressReads() &&
                                      inCurrentPage(fieldId) &&
                                      fieldVisibility[fieldId]?.type ===
                                          'visible',
                              },
                        () => {
                            if (
                                (outerPanel || reviewPending) &&
                                mayUseForm() &&
                                fieldVisibility[fieldId]?.type === 'visible'
                            ) {
                                if (outerPanel) editedFields.add(fieldId);
                                if (reviewPending) cancelConfirmation();
                            }
                        },
                        (error) => {
                            if (ownsForm())
                                status(
                                    error instanceof Error
                                        ? error.message
                                        : 'Invalid field value.',
                                    true
                                );
                        },
                        directRootForm,
                        () =>
                            ownsRetainedPanelDraft() &&
                            !ownsForm() &&
                            editedFields.has(fieldId),
                        page.language,
                        page.payload.formRecord.type === 'edit',
                        directRootForm &&
                            recordId != null &&
                            schema.fieldType === AirtableFieldType.RICH_TEXT
                            ? {
                                  identity: JSON.stringify([
                                      page.extensionId,
                                      recordId,
                                      loadVersion,
                                  ]),
                                  isCurrent: () =>
                                      ownsLinkedRender() && !formRetired,
                                  validationTargetChanged:
                                      useNextValidationSummary
                                          ? () => {
                                                if (
                                                    refusedNextPage != null &&
                                                    ownsLinkedRender() &&
                                                    !formRetired
                                                )
                                                    updatePageNavigation();
                                            }
                                          : undefined,
                              }
                            : undefined
                    );
        const config = schema.miniExtConfig;
        if (
            useNextValidationSummary &&
            config != null &&
            'showTitle' in config &&
            config.showTitle === false &&
            (schema.fieldType === AirtableFieldType.SINGLE_LINE_TEXT ||
                schema.fieldType === AirtableFieldType.MULTILINE_TEXT)
        ) {
            const label = pageValidationControl(control.node, fieldId)?.closest(
                'label'
            );
            const caption = label?.firstChild;
            if (caption?.nodeType === 3) {
                const hiddenTitle = element(
                    'span',
                    caption.textContent ?? '',
                    'starter-form-hidden-field-title'
                );
                caption.replaceWith(hiddenTitle);
            }
        }
        controls.set(fieldId, control);
        if (manualPages) {
            const wrapper = element('div');
            wrapper.dataset.formPageFieldId = fieldId;
            wrapper.append(control.node);
            pageFields.set(fieldId, wrapper);
            fields.append(wrapper);
        } else fields.append(control.node);
        if (
            bindingOwner != null &&
            schema.fieldType === AirtableFieldType.MULTIPLE_RECORD_LINKS &&
            config != null &&
            ((directRootForm &&
                'allowCreatingRecords' in config &&
                config.allowCreatingRecords === true) ||
                ((directRootForm || portalLinkedEdit) &&
                    'allowEditingRecords' in config &&
                    config.allowEditingRecords === true))
        ) {
            const configuration = observeNavigationConfiguration();
            let retired = false;
            const childCurrent = () => {
                if (
                    !ownsLinkedRender() ||
                    formRetired ||
                    observeNavigationConfiguration() !== configuration ||
                    !ownsLinkedRender()
                )
                    retired = true;
                return !retired;
            };
            const panel = createLinkedChildPanel({
                fields: bindingOwner,
                fieldId,
                recovery: {
                    journal: recovery,
                    loadVersion,
                    review: createLinkedChildReview({
                        isCurrent: childCurrent,
                        status,
                    }),
                },
                isCurrent: childCurrent,
                isVisible: () =>
                    inCurrentPage(fieldId) &&
                    fieldVisibility[fieldId]?.type === 'visible',
                canStart: () =>
                    childCurrent() &&
                    mayUseForm() &&
                    !reviewPending &&
                    inCurrentPage(fieldId) &&
                    fieldVisibility[fieldId]?.type === 'visible' &&
                    request == null &&
                    !screenNode.inert &&
                    !fields.inert,
                request: (description, work) => {
                    void run(
                        description,
                        async ({ client, signal, current }) => {
                            if (client === formClient && childCurrent())
                                await work(
                                    signal,
                                    () => current() && childCurrent()
                                );
                        },
                        childCurrent,
                        // Configuration retirement rejects the result, but the
                        // same render still releases its global busy lease.
                        ownsLinkedRender
                    );
                },
                changed: () => updateChildParentActivity(),
                reconciled: () => {
                    if (!childCurrent()) return;
                    updateFieldVisibility();
                    updateSelectAvailability();
                },
                status,
            });
            childPanels.set(fieldId, panel);
            // A readonly parent editor is inert; child Edit remains an
            // independent configured action beside that native control.
            fields.append(panel.node);
        }
        if (
            (config !== undefined &&
                'readOnly' in config &&
                config.readOnly === true) ||
            schema.airtableField.isComputed === true
        )
            continue;
        if (
            (schema.fieldType === AirtableFieldType.SINGLE_SELECT ||
                schema.fieldType === AirtableFieldType.MULTIPLE_SELECTS) &&
            getSelectFieldPolicy(schema).allowAddingNewOptions
        ) {
            const choice = element('input');
            choice.placeholder = 'New choice name';
            choice.setAttribute('aria-label', 'New choice name');
            choice.addEventListener('keydown', (event) => {
                if (event.key === 'Enter') event.preventDefault();
            });
            const creator = bindingOwner?.selectChoice(
                fieldId,
                { journal: recovery, scope, loadVersion },
                {
                    getLoaded: () => page,
                    isCurrent: () =>
                        ownsLinkedRender() && !reviewPending && !formRetired,
                    configurationRevision: observeReviewConfiguration,
                    canAccept: () =>
                        ownsLinkedRender() &&
                        !reviewPending &&
                        !formRetired &&
                        !(
                            candidate?.outcome === 'unknown' &&
                            candidate.acknowledgment === 'none'
                        ) &&
                        fieldVisibility[fieldId]?.type === 'visible',
                    onAttempt: () => updateRecovery(),
                }
            );
            if (creator != null) {
                const create = button('Create choice', () => {
                    if (!ownsLinkedRender() || reviewPending || request != null)
                        return;
                    const captured = choice.value;
                    void run(
                        'Creating the configured select choice…',
                        async ({ signal, current }) => {
                            const cancel = () => creator.cancel();
                            signal.addEventListener('abort', cancel, {
                                once: true,
                            });
                            try {
                                const accepted = await creator.create(captured);
                                if (!current() || !ownsLinkedRender()) return;
                                if (accepted) {
                                    const fresh =
                                        bindingOwner!.getLoaded().payload
                                            .fieldIdsToSchemas[fieldId]!;
                                    const freshConfig =
                                        fresh.airtableField.config;
                                    if (
                                        freshConfig.type !==
                                            AirtableFieldType.SINGLE_SELECT &&
                                        freshConfig.type !==
                                            AirtableFieldType.MULTIPLE_SELECTS
                                    )
                                        throw new Error(
                                            'The returned choice field is unavailable.'
                                        );
                                    schema.airtableField.config =
                                        structuredClone(freshConfig);
                                    const config = schema.airtableField.config;
                                    if (
                                        config.type === 'singleSelect' ||
                                        config.type === 'multipleSelects'
                                    )
                                        control.updateSelectChoices?.(
                                            config.options?.choices ?? []
                                        );
                                    control.write(
                                        bindingOwner!
                                            .field(fieldId)
                                            .getSnapshot().value ?? null
                                    );
                                    updateFieldVisibility();
                                    updateSelectAvailability();
                                    if (choice.value === captured)
                                        choice.value = '';
                                    status(
                                        creator.getSnapshot().phase ===
                                            'created-selected'
                                            ? 'Choice created and selected in the draft. Save to update the record.'
                                            : 'Choice created but not currently selectable. The record has not been saved.'
                                    );
                                } else
                                    status(
                                        creator.getSnapshot().error ??
                                            'This choice cannot be created with the current Form settings.',
                                        true
                                    );
                            } finally {
                                signal.removeEventListener('abort', cancel);
                                if (ownsLinkedRender()) updateRecovery();
                            }
                        },
                        ownsLinkedRender,
                        ownsLinkedRender
                    );
                });
                const stop = creator.subscribe((state) => {
                    if (!ownsLinkedRender()) return;
                    // Leave a blocked button reachable for explicit refusal/status, as other starter actions do.
                    create.disabled = state.busy || state.phase === 'retired';
                });
                formControlDisposers.push(stop);
                control.node.append(choice, create);
            }
        }

        if (schema.fieldType === AirtableFieldType.MULTIPLE_RECORD_LINKS) {
            // This starter supplies a list finder only. Hide-finder retains
            // selected IDs and child permissions without offering discovery.
            const finderMode =
                schema.miniExtConfig != null &&
                'recordFinderMode' in schema.miniExtConfig
                    ? schema.miniExtConfig.recordFinderMode
                    : undefined;
            if (finderMode !== undefined && finderMode !== 'list') continue;
            const finder = element('div');
            const finderConfiguration = JSON.stringify(schema);
            const search = element('input');
            search.placeholder = 'Search available linked records';
            const choices = element('div', undefined, 'choice-list');
            const renderedChoiceIds = new Set<string>();
            let offset: string | null = null;
            let generation = 0;
            let requestVersion = 0;
            let conditionalFilters: ConditionalLinkedFilters | null = null;
            let currentLoader: SelectionLoader | null = null;
            let loaderInstalled = false;
            let finderRetired = false;
            const retireFinder = (): false => {
                if (!finderRetired) {
                    finderRetired = true;
                    generation += 1;
                    requestVersion += 1;
                    offset = null;
                    currentLoader = null;
                    choices.replaceChildren();
                    renderedChoiceIds.clear();
                    finder.hidden = true;
                    bindingOwner?.field(fieldId).selection?.cancel();
                }
                return false;
            };
            const finderCurrent = (): boolean => {
                if (finderRetired) return false;
                const live = page.payload.fieldIdsToSchemas[fieldId];
                const liveMode =
                    live?.miniExtConfig != null &&
                    'recordFinderMode' in live.miniExtConfig
                        ? live.miniExtConfig.recordFinderMode
                        : undefined;
                if (
                    !page.payload.fieldIdsInForm.includes(fieldId) ||
                    live?.fieldType !==
                        AirtableFieldType.MULTIPLE_RECORD_LINKS ||
                    live.airtableField.id !== fieldId ||
                    live.airtableField.config.type !==
                        AirtableFieldType.MULTIPLE_RECORD_LINKS ||
                    (liveMode !== undefined && liveMode !== 'list') ||
                    JSON.stringify(live) !== finderConfiguration
                )
                    return retireFinder();
                if (
                    !ownsLinkedFilters() ||
                    formRetired ||
                    reviewPending ||
                    !inCurrentPage(fieldId) ||
                    fieldVisibility[fieldId]?.type !== 'visible'
                )
                    return false;
                const state = bindingOwner?.field(fieldId).getSnapshot();
                return (
                    state != null &&
                    !state.retired &&
                    !state.readOnly &&
                    state.visibility.type === 'visible'
                );
            };
            // Busy presentation is an intent gate, not an acceptance fence for
            // the read that made the Form busy in the first place.
            const canStartFinder = (): boolean =>
                finderCurrent() &&
                !screenNode.inert &&
                !fields.inert &&
                bindingOwner?.field(fieldId).getSnapshot().canEdit === true;
            const captions = createLinkedPickerPresentation({
                config: () =>
                    page.payload.fieldIdsToSchemas[fieldId]?.miniExtConfig,
                details: () => {
                    const map = page.payload.linkedRecordFieldIdToDetailFields;
                    return map != null &&
                        typeof map === 'object' &&
                        !Array.isArray(map) &&
                        Object.hasOwn(map, fieldId)
                        ? map[fieldId]
                        : undefined;
                },
                current: finderCurrent,
                onRetire: (caption) => {
                    for (const label of choices.querySelectorAll('label'))
                        if (label.firstChild?.nodeType === Node.TEXT_NODE)
                            label.firstChild.textContent = caption;
                },
            });
            const resetChoices = (): void => {
                if (!finderCurrent()) return;
                generation += 1;
                requestVersion += 1;
                offset = null;
                choices.replaceChildren();
                renderedChoiceIds.clear();
                moreButton.disabled = true;
                if (bindingOwner != null) {
                    bindingOwner.setLinkedLoader(fieldId, (request) => {
                        if (currentLoader == null)
                            throw new Error('No linked read is active.');
                        return currentLoader(request);
                    });
                    loaderInstalled = true;
                }
            };
            const fetchOptions = (more: boolean): void => {
                if (!canStartFinder() || (more && offset == null)) return;
                if (!more) resetChoices();
                const capturedGeneration = generation;
                const capturedRequest = ++requestVersion;
                const capturedFilterRevision = conditionalFilters?.revision();
                const capturedSearch = search.value;
                const filterValues = conditionalFilters?.snapshot() ?? {};
                void run(
                    'Loading allowed linked records…',
                    async ({ client, signal, current }) => {
                        if (!finderCurrent() || client !== formClient) return;
                        const accepted = (): boolean =>
                            current() &&
                            finderCurrent() &&
                            capturedGeneration === generation &&
                            capturedRequest === requestVersion &&
                            capturedFilterRevision ===
                                conditionalFilters?.revision() &&
                            capturedSearch === search.value;
                        signal.throwIfAborted();
                        let result: ListLinkedRecordOptionsResult | undefined;
                        try {
                            if (bindingOwner == null) return;
                            const model =
                                bindingOwner.field(fieldId).selection!;
                            currentLoader = async (request) => {
                                if (!accepted())
                                    throw new Error(
                                        'This linked read is no longer current.'
                                    );
                                const abort = () => model.cancel();
                                signal.addEventListener('abort', abort, {
                                    once: true,
                                });
                                try {
                                    const response =
                                        await client.linkedRecords.listFormOptions(
                                            {
                                                extensionAccessToken:
                                                    page.payload
                                                        .extensionAccessToken,
                                                linkedRecordFieldId: fieldId,
                                                filter: {
                                                    viewType: 'list',
                                                    searchTerm:
                                                        request.searchTerm,
                                                },
                                                offset: request.offset,
                                                conditionalLinkedRecordFilteringValues:
                                                    filterValues,
                                            },
                                            {
                                                signal: request.signal,
                                                session: client.getSession(),
                                            }
                                        );
                                    if (!accepted())
                                        throw new Error(
                                            'This linked read is no longer current.'
                                        );
                                    result = response;
                                    return {
                                        options: response.records.map(
                                            (record) => ({
                                                value: record.id,
                                                label: 'Linked record',
                                            })
                                        ),
                                        offset: response.offset,
                                    };
                                } finally {
                                    signal.removeEventListener('abort', abort);
                                }
                            };
                            if (!loaderInstalled) {
                                bindingOwner.setLinkedLoader(
                                    fieldId,
                                    (request) => {
                                        if (currentLoader == null)
                                            throw new Error(
                                                'No linked read is active.'
                                            );
                                        return currentLoader(request);
                                    }
                                );
                                loaderInstalled = true;
                            }
                            if (more) await model.loadMore();
                            else await model.setSearchTerm(capturedSearch);
                            if (model.getState().error != null)
                                throw new Error(model.getState().error!);
                            if (result == null) return;
                        } catch (error) {
                            if (!accepted()) return;
                            throw error;
                        }
                        if (!accepted()) return;
                        if (result == null) return;
                        captions.refresh();
                        if (!accepted()) return;
                        linkedPresentation.acceptOptions(fieldId, result);
                        bindingOwner?.setLinkedOptions(
                            fieldId,
                            result.records.map((record) => ({
                                value: record.id,
                                label: 'Linked record',
                            })),
                            more
                        );
                        offset = result.offset;
                        for (const record of result.records) {
                            if (renderedChoiceIds.has(record.id)) continue;
                            const choice = element('input');
                            choice.type = 'checkbox';
                            const selectedValue = control.read();
                            choice.checked =
                                Array.isArray(selectedValue) &&
                                selectedValue.includes(record.id);
                            choice.addEventListener('change', () => {
                                if (
                                    !canStartFinder() ||
                                    generation !== capturedGeneration ||
                                    conditionalFilters?.revision() !==
                                        capturedFilterRevision ||
                                    !choices.contains(choice)
                                )
                                    return;
                                const value = control.read();
                                const selected = new Set(
                                    Array.isArray(value)
                                        ? value.filter(
                                              (entry): entry is string =>
                                                  typeof entry === 'string'
                                          )
                                        : []
                                );
                                if (selected.has(record.id) === choice.checked)
                                    return;
                                if (
                                    conditionalFilters != null &&
                                    !conditionalFilters.canChange(
                                        choice.checked
                                    )
                                ) {
                                    choice.checked = selected.has(record.id);
                                    status(
                                        'Load the configured filters and choose the required driver before changing linked records.',
                                        true
                                    );
                                    return;
                                }
                                if (choice.checked) selected.add(record.id);
                                else selected.delete(record.id);
                                bindingOwner
                                    ?.field(fieldId)
                                    .selection?.choose([...selected]);
                                control.write(
                                    drafts.read(draft, fieldId) ?? null
                                );
                                updateFieldVisibility();
                                updateSelectAvailability();
                            });
                            const tableId =
                                schema.airtableField.config.type ===
                                AirtableFieldType.MULTIPLE_RECORD_LINKS
                                    ? schema.airtableField.config.options
                                          .linkedTableId
                                    : '';
                            const caption = captions.caption(
                                record,
                                result.tableIdsToLinkedTableStates != null &&
                                    typeof result.tableIdsToLinkedTableStates ===
                                        'object' &&
                                    !Array.isArray(
                                        result.tableIdsToLinkedTableStates
                                    ) &&
                                    Object.hasOwn(
                                        result.tableIdsToLinkedTableStates,
                                        tableId
                                    )
                                    ? result.tableIdsToLinkedTableStates[
                                          tableId
                                      ]
                                    : undefined
                            );
                            if (!accepted()) return;
                            choices.append(labeled(caption, choice));
                            renderedChoiceIds.add(record.id);
                        }
                        moreButton.disabled = offset == null;
                        status(
                            `Loaded ${result.records.length} allowed linked records.`
                        );
                    }
                );
            };
            const moreButton = button('More choices', () => fetchOptions(true));
            moreButton.disabled = true;
            search.addEventListener('input', () => {
                if (canStartFinder()) resetChoices();
            });
            search.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter' || event.isComposing) return;
                event.preventDefault();
                fetchOptions(false);
            });
            conditionalFilters = createConditionalLinkedFilters({
                schema,
                extensionAccessToken: page.payload.extensionAccessToken,
                query: cascadeQuery,
                current: finderCurrent,
                readMetadata: readFilterMetadata,
                request: (description, work) => {
                    void run(description, work);
                },
                changed: resetChoices,
                status,
            });
            if (conditionalFilters != null) {
                linkedFilterViews.set(fieldId, conditionalFilters);
                finder.append(conditionalFilters.node);
            }
            finder.append(
                search,
                button('Search choices', () => fetchOptions(false)),
                moreButton,
                choices
            );
            control.node.append(finder);
            if (bindingOwner != null)
                formControlDisposers.push(
                    bindingOwner.field(fieldId).subscribe(() => {
                        finderCurrent();
                    })
                );
        }
        if (schema.fieldType === AirtableFieldType.MULTIPLE_ATTACHMENTS) {
            const attachmentConfig = schema.miniExtConfig;
            if (
                directRootForm &&
                schema.airtableField.id === fieldId &&
                schema.airtableField.isComputed === false &&
                fieldConfig.type === AirtableFieldType.MULTIPLE_ATTACHMENTS &&
                attachmentConfig != null &&
                'fieldMode' in attachmentConfig &&
                attachmentConfig.fieldMode === 'hand-signature' &&
                (attachmentConfig.allowDrawnSignature ?? true) === false &&
                (attachmentConfig.allowTypedSignature ?? false) === false &&
                (attachmentConfig.allowUploadedSignature ?? false) === false
            ) {
                const message = Object.hasOwn(
                    noSignatureMethodsMessages,
                    page.language
                )
                    ? noSignatureMethodsMessages[page.language]
                    : noSignatureMethodsMessages.en;
                const alert = element('p', message);
                alert.setAttribute('role', 'alert');
                control.node.append(alert);
                continue;
            }
            const file = element('input');
            file.type = 'file';
            file.hidden = true;
            file.setAttribute('aria-hidden', 'true');
            file.tabIndex = -1;
            file.dataset.pendingFieldId = fieldId;
            pendingFiles.register(file);
            pendingInputs.add(file);
            const notice = element('p', 'No file selected.');
            notice.setAttribute('role', 'status');
            pendingStatuses.set(file, notice);
            let uploadAttempt: RecoveryAttempt | null = null;
            const uploadModel = bindingOwner?.attachment(
                fieldId,
                {
                    journal: recovery,
                    scope,
                    loadVersion,
                },
                {
                    getLoaded: () => page,
                    isCurrent: ownsLinkedRender,
                    configurationRevision: observeReviewConfiguration,
                    onAttempt: (attempt) => {
                        uploadAttempt = activeUpload = attempt;
                        retainInput(attempt, { fieldId });
                        updateRecovery();
                    },
                }
            );
            if (uploadModel != null) pendingControllers.set(file, uploadModel);
            control.node.append(
                button('Choose a file', () => {
                    if (
                        !mayUseForm() ||
                        reviewPending ||
                        request != null ||
                        fieldVisibility[fieldId]?.type !== 'visible'
                    )
                        return;
                    file.click();
                }),
                notice,
                file,
                button('Upload selected file', () => {
                    // Refuse before run/begin: retained hidden controls cannot dispatch.
                    if (
                        !ownsLinkedFilters() ||
                        formRetired ||
                        request != null ||
                        reviewPending
                    )
                        return;
                    const uploadConfiguration = observeReviewConfiguration();
                    // Configuration can retire an upload intent without retiring its DOM mount.
                    const ownsUploadRender = (): boolean =>
                        !formRetired &&
                        card.isConnected &&
                        visitors[activeVisitor] === visitor &&
                        visitor.screen === page &&
                        visitor.formLoadVersion === loadVersion &&
                        visitor.client === formClient &&
                        visitor.revision === formRevision;
                    const ownsUploadUI = (): boolean =>
                        ownsUploadRender() &&
                        ownsForm() &&
                        formClient != null &&
                        sessionKey(formClient) === formSession &&
                        observeReviewConfiguration() === uploadConfiguration;
                    const selection = pendingFiles.capture(file);
                    if (selection == null) {
                        if (ownsUploadUI())
                            status('Choose a file first.', true);
                        return;
                    }
                    const selected = selection.file;
                    const nativeRevision = drafts.revision(draft);
                    try {
                        updateFieldVisibility();
                        const snapshot = drafts.snapshot(draft);
                        if (
                            !ownsUploadUI() ||
                            snapshot == null ||
                            fieldVisibility[fieldId]?.type !== 'visible'
                        )
                            return;
                        admittedAttachmentValues(
                            page,
                            fieldId,
                            snapshot.data[fieldId],
                            selected
                        );
                    } catch {
                        if (ownsUploadUI())
                            status(
                                'The attachment cannot be added with the current Form settings.',
                                true
                            );
                        return;
                    }
                    void run(
                        'Uploading the selected attachment…',
                        async ({ client, signal, current }) => {
                            if (
                                !ownsUploadUI() ||
                                !current() ||
                                drafts.revision(draft) !== nativeRevision
                            )
                                return;
                            signal.throwIfAborted();
                            if (
                                uploadModel == null ||
                                !uploadModel.select([selected])
                            )
                                return;
                            const abortUpload = () => uploadModel.cancel();
                            signal.addEventListener('abort', abortUpload, {
                                once: true,
                            });
                            try {
                                const accepted = await uploadModel.upload();
                                if (!ownsUploadUI() || !current()) return;
                                if (!accepted) {
                                    status(
                                        'Upload outcome needs inspection; it was not added to the draft.',
                                        true
                                    );
                                    return;
                                }
                                // The SDK committed and accepted before any renderer callback.
                                try {
                                    control.write(
                                        drafts.read(draft, fieldId) ?? null
                                    );
                                    updateFieldVisibility();
                                    updateSelectAvailability();
                                } finally {
                                    if (
                                        ownsUploadUI() &&
                                        pendingFiles.clear(file, selection)
                                    )
                                        uploadModel.clear();
                                }
                                status(
                                    'File uploaded. Choose Save to attach it to the record.'
                                );
                            } catch {
                                if (ownsUploadUI() && current())
                                    status(
                                        uploadAttempt?.outcome === 'uploaded'
                                            ? 'The attachment was added to the draft; reopen the Form to refresh its presentation.'
                                            : 'Upload outcome needs inspection; it was not added to the draft.',
                                        true
                                    );
                            } finally {
                                signal.removeEventListener(
                                    'abort',
                                    abortUpload
                                );
                                if (activeUpload === uploadAttempt)
                                    activeUpload = null;
                                if (ownsUploadRender()) {
                                    updateRecovery();
                                    if (
                                        current() &&
                                        uploadAttempt?.outcome === 'unknown'
                                    )
                                        status(
                                            'Upload outcome needs inspection; it was not added to the draft.',
                                            true
                                        );
                                }
                            }
                        },
                        ownsUploadUI,
                        ownsUploadRender
                    );
                })
            );
        }
    }
    updateSelectAvailability = () => {
        if (!ownsForm()) return;
        const snapshot = drafts.snapshot(draft);
        if (snapshot == null) return;
        const airtableFields = Object.values(
            page.payload.fieldIdsToSchemas
        ).map((schema) => schema.airtableField);
        for (const [fieldId, control] of controls) {
            if (control.updateSelectAvailability == null) continue;
            const field = page.payload.fieldIdsToSchemas[fieldId];
            if (field == null) continue;
            control.updateSelectAvailability(
                resolveSelectFieldAvailability({
                    field,
                    airtableFields,
                    recordForConditionEvaluation: flatChoiceConditionRecord(
                        page,
                        field,
                        snapshot.data
                    ),
                    mode: control.editable
                        ? 'runtime'
                        : 'configuration-preview',
                    invalidConditionMode: 'compatibility',
                })
            );
        }
    };
    updateFieldVisibility();
    card.append(visibilityMessage, fields);
    const progressConnection = connection;
    if (
        bindingOwner != null &&
        progressConnection != null &&
        progressConnection.input.recordId === null &&
        visitor.root === null &&
        visitor.formParentScope === null &&
        context.type === 'direct-url' &&
        page.payload.hasParentExtension === false &&
        Object.keys(formClient?.getSession() ?? {}).length === 0 &&
        candidate == null &&
        visitor.preparedAttempt == null &&
        mayUseForm()
    ) {
        formProgress = createBrowserCreateProgress({
            page,
            visitor: activeVisitor,
            apiOrigin: progressConnection.apiOrigin,
            shareId: progressConnection.input.shareId,
            report: status,
            isCurrent: () =>
                ownsLinkedRender() &&
                !formRetired &&
                connection === progressConnection &&
                visitor.root === null &&
                visitor.formParentScope === null &&
                visitor.formContext === context &&
                formClient != null &&
                Object.keys(formClient.getSession()).length === 0 &&
                mayUseForm(),
            getDraft: () => bindingOwner.controller.getState().draft,
            getRevision: () => drafts.revision(draft),
            getInputRevision: () =>
                progressInputRevision + pendingFiles.revision(),
            restore: async (values, accepts, consume) => {
                if (request != null || !ownsLinkedFilters()) return;
                const restoreRevision = drafts.revision(draft);
                const restoreInputRevision =
                    progressInputRevision + pendingFiles.revision();
                if (
                    restoreRevision !== 0 ||
                    restoreInputRevision !== 0 ||
                    pendingFiles.pending()
                )
                    return;
                await run(
                    'Checking remembered answers against the current Form…',
                    async ({ client, signal, current }) => {
                        const query = structuredClone(
                            progressConnection.input.query ?? {}
                        );
                        const result = await client.loadExtension(
                            {
                                ...progressConnection.input,
                                query,
                                context: {
                                    type: 'direct-url',
                                    localStorageRecord: values,
                                },
                            },
                            { signal, session: {} }
                        );
                        if (!current() || !ownsLinkedFilters()) return;
                        if (
                            drafts.revision(draft) !== restoreRevision ||
                            progressInputRevision + pendingFiles.revision() !==
                                restoreInputRevision ||
                            pendingFiles.pending()
                        ) {
                            status(
                                'Current answers were retained. Reload replaces current inputs before Restore can be used.',
                                true
                            );
                            return;
                        }
                        if (
                            result.extensionScreen !== 'form_loaded' ||
                            !accepts(result)
                        ) {
                            status(
                                'Remembered answers were not restored because the Form or its access configuration changed.',
                                true
                            );
                            return;
                        }
                        if (
                            !(await consume(
                                () =>
                                    current() &&
                                    ownsLinkedFilters() &&
                                    drafts.revision(draft) ===
                                        restoreRevision &&
                                    progressInputRevision +
                                        pendingFiles.revision() ===
                                        restoreInputRevision &&
                                    !pendingFiles.pending()
                            )) ||
                            !current() ||
                            !ownsLinkedFilters() ||
                            !accepts(result) ||
                            drafts.revision(draft) !== restoreRevision ||
                            progressInputRevision + pendingFiles.revision() !==
                                restoreInputRevision ||
                            pendingFiles.pending()
                        ) {
                            status(
                                'Remembered answers could not be safely accepted. The current Form was retained.',
                                true
                            );
                            return;
                        }
                        acceptRootLoad(visitor, result, query);
                        render();
                        status(
                            'Remembered answers restored after a fresh read. No record was saved.'
                        );
                    },
                    ownsLinkedRender,
                    () =>
                        visitors[activeVisitor] === visitor &&
                        visitor.client === formClient &&
                        visitor.revision === formRevision &&
                        connection === progressConnection
                );
            },
        });
        if (formProgress) {
            card.append(formProgress.node);
            let progressRevision = drafts.revision(draft);
            formControlDisposers.push(
                bindingOwner.controller.subscribe((state) => {
                    if (state.draftRevision === progressRevision) return;
                    progressRevision = state.draftRevision;
                    formProgress?.changed();
                })
            );
        }
    }
    const errors = element('ul', undefined, 'error-list');
    errors.setAttribute('role', 'alert');
    const uncertainSaveMessage =
        'We could not confirm the earlier attempt. It may have completed. Check the latest requests before taking another action.';
    if (visitor.uncertainFormDraftScopes.has(uncertainDraftScope))
        errors.append(element('li', uncertainSaveMessage));
    card.append(errors);
    const navigation = element('section');
    navigation.setAttribute('aria-label', 'Form pages');
    navigation.hidden = true;
    const pageCounter = element('p');
    pageCounter.setAttribute('aria-live', 'polite');
    const pageTitle = element('h3');
    const pageProblems = element('ul', undefined, 'error-list');
    pageProblems.setAttribute('role', 'status');
    navigation.append(pageCounter, pageTitle, pageProblems);
    const nextValidationSummary = element('div');
    nextValidationSummary.hidden = true;
    nextValidationSummary.setAttribute('role', 'alert');
    const [nextValidationHeading, requiredReason] = Object.hasOwn(
        nextValidationCopy,
        page.language
    )
        ? nextValidationCopy[page.language]
        : nextValidationCopy.en;
    const requiredFieldList = element('ul', undefined, 'error-list');
    nextValidationSummary.append(
        element('h3', nextValidationHeading),
        requiredFieldList
    );
    if (useNextValidationSummary) navigation.append(nextValidationSummary);
    let refusedNextPage: number | null = null;
    if (manualPages) card.append(navigation);
    const actions = element('div', undefined, 'actions');
    const submitConfig = settings(page.payload.publicFields);
    const submitCaption = submitConfig.formSaveButtonText;
    const submit = element(
        'button',
        directRootForm &&
            page.payload.hasParentExtension === false &&
            page.payload.formRecord.type === 'create' &&
            (submitConfig.multiPageFormMode == null ||
                submitConfig.multiPageFormMode === 'one-page') &&
            submitConfig.promptUserBeforeSubmission !== true &&
            submitConfig.enableFormComputeMode !== true &&
            submitConfig.enableSubmitButtonLabel === true &&
            typeof submitCaption === 'string' &&
            submitCaption.trim() !== ''
            ? submitCaption
            : 'Save'
    );
    submit.type = 'submit';
    submit.disabled = visitor.uncertainFormDraftScopes.has(uncertainDraftScope);
    const isManualComputeForm = () => {
        const config = settings(page.payload.publicFields);
        return (
            directRootForm &&
            page.payload.hasParentExtension === false &&
            (config.multiPageFormMode == null ||
                config.multiPageFormMode === 'one-page') &&
            recordId != null &&
            config.enableFormComputeMode === true &&
            config.computeMode === 'manual'
        );
    };
    const visibleWritableManualFieldIds = (
        snapshot: FormDraftSnapshot<AirtableValue>
    ) => {
        if (!isManualComputeForm() || bindingOwner == null) return [];
        const visibility = visibilityFor(snapshot.data);
        return bindingOwner.controller
            .getState()
            .fields.filter(
                ({ fieldId, readOnly }) =>
                    !readOnly &&
                    controls.has(fieldId) &&
                    visibility[fieldId]?.type === 'visible'
            )
            .map(({ fieldId }) => fieldId);
    };
    const manualComputeValues = (
        snapshot: FormDraftSnapshot<AirtableValue>
    ) => {
        if (bindingOwner == null || recordId == null) return [];
        // Use the submission conditions to capture acknowledgment eligibility.
        // Hiding an empty field on screen does not exclude its submitted clear.
        const projection = createScalarFormRecordProjection({
            fieldIds: page.payload.fieldIdsInForm,
            fieldIdsToSchemas: page.payload.fieldIdsToSchemas,
            airtableFields: Object.values(page.payload.fieldIdsToSchemas).map(
                (schema) => schema.airtableField
            ),
            data: snapshot.data,
            recordId,
            invalidConditionMode: 'strict',
        });
        // Linked filtering cannot prune an unconditional, independent scalar.
        const unconditional =
            projection.type === 'blocked' &&
            projection.code === 'unsupported-linked-filter'
                ? unconditionalManualComputeFields(page.payload)
                : null;
        return bindingOwner.controller
            .getState()
            .fields.flatMap(({ fieldId, fieldType, readOnly, schema }) => {
                const value = snapshot.data[fieldId];
                const eligible =
                    projection.type === 'available'
                        ? Object.hasOwn(projection.record.fields, fieldId)
                        : unconditional?.has(fieldId) === true &&
                          controls.get(fieldId)?.editable === true &&
                          !hasMaskedValuePolicy(schema.miniExtConfig) &&
                          isManualComputeScalar(fieldType, value);
                return !readOnly &&
                    controls.has(fieldId) &&
                    snapshot.dirtyFieldIds.includes(fieldId) &&
                    Object.hasOwn(snapshot.data, fieldId) &&
                    value !== undefined &&
                    eligible
                    ? [[fieldId, value] as const]
                    : [];
            });
    };
    const needsManualCompute = (snapshot = drafts.snapshot(draft)) =>
        snapshot != null &&
        snapshot.dirtyFieldIds.length !== 0 &&
        visibleWritableManualFieldIds(snapshot).length !== 0;
    if (directRootForm && !manualPages && recordId != null)
        updateManualComputeAction = () => {
            const configured = settings(
                page.payload.publicFields
            ).computeModeComputeButtonTitle;
            submit.textContent = needsManualCompute()
                ? typeof configured === 'string' && configured.trim() !== ''
                    ? configured
                    : Object.hasOwn(manualComputeLabels, page.language)
                      ? manualComputeLabels[page.language]
                      : manualComputeLabels.en
                : 'Save';
        };
    const readCurrentPage = (): void => {
        for (const [fieldId, control] of controls)
            if (
                control.editable &&
                inCurrentPage(fieldId) &&
                fieldVisibility[fieldId]?.type === 'visible'
            )
                control.read();
    };
    const navigate = (direction: 'back' | 'next'): void => {
        if (
            formPages == null ||
            !ownsLinkedRender() ||
            formRetired ||
            request != null ||
            reviewPending ||
            !mayUseForm() ||
            childBlocksParent()
        )
            return;
        if (pendingFiles.pending()) {
            status(
                'Upload or clear the selected file before changing pages.',
                true
            );
            return;
        }
        try {
            if (direction === 'next') readCurrentPage();
            updateFieldVisibility();
            const snapshot = formPages.getSnapshot();
            const result = formPages[direction](snapshot.revision);
            if (result.accepted) refusedNextPage = null;
            else if (
                useNextValidationSummary &&
                direction === 'next' &&
                result.reason === 'validation'
            )
                refusedNextPage = snapshot.activePageIndex;
            updatePageNavigation();
            if (!result.accepted && nextValidationSummary.hidden)
                status(
                    'Review the current page before continuing. No Save was sent.',
                    true
                );
        } catch (error) {
            status(
                error instanceof Error
                    ? error.message
                    : 'Review the current page before continuing.',
                true
            );
        }
    };
    const back = button('Back', () => navigate('back'));
    const next = button('Next', () => navigate('next'));
    if (manualPages) actions.append(back, next);
    actions.append(submit);
    const discard = button('Discard draft', async () => {
        if (
            childBlocksParent() ||
            !ownsForm() ||
            recovery.blocking(scope, recordId) != null ||
            (candidate?.outcome === 'unknown' &&
                candidate.acknowledgment === 'none')
        ) {
            status(uncertainSaveMessage, true);
            return;
        }
        const discardRequest = request;
        const discardReviewRevision = reviewIntentRevision;
        const discardDraftRevision = drafts.revision(draft);
        const discardInputRevision =
            progressInputRevision + pendingFiles.revision();
        const discardConfiguration = observeReviewConfiguration();
        if (formProgress && !(await formProgress.discard())) return;
        if (
            !ownsLinkedRender() ||
            formRetired ||
            !mayUseForm() ||
            childBlocksParent()
        )
            return;
        if (
            (request != null && request !== discardRequest) ||
            reviewIntentRevision !== discardReviewRevision ||
            progressSaveCleanups > 0
        ) {
            if (progressSaveCleanups === 0) formProgress?.resume();
            return;
        }
        if (
            drafts.revision(draft) !== discardDraftRevision ||
            progressInputRevision + pendingFiles.revision() !==
                discardInputRevision ||
            observeReviewConfiguration() !== discardConfiguration
        ) {
            formProgress?.resume();
            status(
                'The Form changed while remembered answers were cleared. Review it before discarding the current draft.',
                true
            );
            return;
        }
        drafts.discard(draft);
        render();
        status('This Form draft was discarded. No record was saved.');
    });
    discard.disabled = submit.disabled;
    actions.append(discard);
    let deleteRecord: HTMLButtonElement | null = null;
    if (
        page.payload.formRecord.type === 'edit' &&
        settings(page.payload.publicFields).allowDeletingRecords === true
    ) {
        const retireDeleteContext = () => {
            const retiredPortal = visitor.portal;
            visitor.portal = null;
            visitor.root = null;
            visitor.screen = null;
            visitor.formContext = { type: 'direct-url' };
            visitor.formParentScope = null;
            visitor.formQueries = null;
            visitor.formAuthority = null;
            visitor.recoveryCandidate = null;
            visitor.preparedAttempt = null;
            drafts.discard(draft);
            retiredPortal?.destroy();
        };
        deleteRecord = button(
            'Delete this record',
            async () => {
                const mayDelete = () => mayUseForm() && !childBlocksParent();
                if (!mayDelete()) return;
                if (
                    !(await confirmCurrent({
                        title: 'Delete this record?',
                        message:
                            'This deletes the current Form record from Airtable.',
                        confirmLabel: 'Delete record',
                    })) ||
                    !mayDelete()
                )
                    return;
                await run(
                    'Deleting the current record…',
                    async ({ client, signal, current }) => {
                        if (!mayDelete()) return;
                        signal.throwIfAborted();
                        const parent = visitor.root;
                        const portal = visitor.portal;
                        if (parent != null && portal != null) {
                            pendingChildDeleteCancels.set(signal, () => {
                                if (
                                    !current() ||
                                    !ownsForm() ||
                                    visitor.root !== parent ||
                                    visitor.portal !== portal
                                )
                                    return false;
                                retireDeleteContext();
                                return true;
                            });
                        }
                        try {
                            await client.forms.deleteCurrentRecord(
                                {
                                    extensionAccessToken:
                                        page.payload.extensionAccessToken,
                                },
                                { signal }
                            );
                        } finally {
                            pendingChildDeleteCancels.delete(signal);
                        }
                        if (!current() || !ownsForm()) return;
                        retireDeleteContext();
                        render();
                        status(
                            'Record deleted. Reload to refresh the current records.'
                        );
                    }
                );
            },
            'danger'
        );
        actions.append(deleteRecord);
    }
    const ipDisclosure = directRootForm
        ? element('div', undefined, 'form-ip-disclosure')
        : null;
    if (ipDisclosure != null) {
        ipDisclosure.hidden = true;
        ipDisclosure.dataset.formIpDisclosure = '';
        ipDisclosure.setAttribute('role', 'alert');
        const svgNamespace = 'http://www.w3.org/2000/svg';
        const icon = document.createElementNS(svgNamespace, 'svg');
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('fill', 'none');
        icon.setAttribute('stroke', 'currentColor');
        icon.setAttribute('stroke-width', '2');
        const path = document.createElementNS(svgNamespace, 'path');
        path.setAttribute(
            'd',
            'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-11v6m0-10v2'
        );
        icon.append(path);
        ipDisclosure.append(
            icon,
            element(
                'span',
                Object.hasOwn(ipDisclosureMessages, page.language)
                    ? ipDisclosureMessages[page.language]
                    : ipDisclosureMessages.en
            )
        );
        card.append(ipDisclosure);
    }
    const updateTrackingDisclosure = (isLastPage: boolean): void => {
        if (ipDisclosure == null) return;
        const show =
            isLastPage &&
            getEffectiveFormTracking(settings(page.payload.publicFields))
                .collectIPAddress &&
            !formRetired &&
            ownsLinkedRender() &&
            isFormTrackingDisclosureVisible({
                isLastPage,
                // Save can be temporarily disabled on an editable Form.
                readOnly:
                    bindingOwner?.controller
                        .getState()
                        .fields.some(canEditForTrackingDisclosure) !== true,
                preview: false,
            });
        if (ipDisclosure.hidden === show) ipDisclosure.hidden = !show;
    };
    updatePageNavigation = () => updateTrackingDisclosure(!manualPages);
    card.append(actions, pendingPanel);
    const recoveryPanel = element('section');
    recoveryPanel.setAttribute('aria-label', 'Earlier request recovery');
    recoveryPanel.setAttribute('aria-live', 'polite');
    card.append(recoveryPanel);
    const recoveryReferences = element('div');
    updateRecoveryReferences = (): void => {
        recoveryReferences.replaceChildren();
        if (formRetired || !ownsForm()) return;
        for (const earlier of recovery
            .unknown(scope.owner)
            .filter(
                (earlier) =>
                    sameRecoveryRelationship(scope, earlier.scope) &&
                    (earlier.recordId === recordId ||
                        (recordId != null &&
                            earlier.associatedRecordId === recordId) ||
                        earlier === candidate)
            )) {
            const referenceFields = earlier.retainedInput.flatMap((field) => {
                if (formRetired || !ownsForm()) return [];
                const fieldId = retainedInputFields.get(field);
                if (fieldId === null)
                    return [
                        {
                            title: 'Attachment activity',
                            value: 'Attachment details are not retained.',
                        },
                    ];
                if (fieldId === undefined) return [];
                const schema = page.payload.fieldIdsToSchemas[fieldId];
                // Reload or a local edit may mask, hide or remove a public field.
                // Resolve exact accepted identity before reading retained text.
                if (
                    !page.payload.fieldIdsInForm.includes(fieldId) ||
                    schema?.airtableField.id !== fieldId ||
                    fieldVisibility[fieldId]?.type !== 'visible' ||
                    hasMaskedValuePolicy(schema.miniExtConfig)
                )
                    return [];
                return [
                    { title: schema.airtableField.name, value: field.value },
                ];
            });
            if (referenceFields.length === 0) continue;
            const reference = element('details');
            reference.setAttribute(
                'aria-label',
                'Earlier local input (reference only)'
            );
            reference.append(
                element(
                    'summary',
                    `${earlier.id}: Earlier local input (reference only)`
                ),
                element(
                    'p',
                    'These were local values at the earlier dispatch, not the freshly loaded server values. They are never copied back or submitted automatically. Attachment details are not retained.'
                )
            );
            for (const field of referenceFields)
                reference.append(
                    element('p', `${field.title}: ${field.value}`)
                );
            recoveryReferences.append(reference);
        }
    };
    const updateRecovery = (): void => {
        refreshOuterEditFrame();
        const pending = recovery.blocking(scope, recordId);
        const selected =
            candidate?.outcome === 'unknown' &&
            candidate.acknowledgment === 'none'
                ? candidate
                : null;
        const expired = !(visitor.formAuthority?.() ?? true);
        const blocked = pending != null || selected != null || expired;
        submit.disabled = blocked || childBlocksParent();
        discard.disabled = submit.disabled;
        if (deleteRecord != null) deleteRecord.disabled = submit.disabled;
        updateComments();
        fields.inert = blocked;
        updateFormActivity();
        recoveryPanel.replaceChildren();
        if (visitor.preparedAttempt?.outcome === 'not-submitted')
            recoveryPanel.append(
                element(
                    'p',
                    `New local attempt: ${visitor.preparedAttempt.id}. No Form save has been submitted for this local attempt.`
                )
            );
        updateRecoveryReferences();
        recoveryPanel.append(recoveryReferences);
        const attempt = selected ?? pending;
        if (expired)
            recoveryPanel.append(
                element(
                    'p',
                    'This form belongs to an earlier request view. Return to the Portal, load its latest records, and reopen the form before editing.'
                )
            );
        if (attempt == null) return;
        recoveryPanel.append(
            element('h3', 'Earlier outcome not confirmed'),
            element(
                'p',
                `${attempt.id}: ${attempt.operation === 'choice' ? 'Choice creation outcome is unknown; the record has not been saved by this action.' : uncertainSaveMessage}`
            )
        );
        if (attempt.operation === 'choice')
            recoveryPanel.append(
                element(
                    'p',
                    'The choice may have been created. Inspect current choices before acknowledging a new intent; it will not be created again automatically. This is separate from record Save.'
                )
            );
        if (attempt.operation === 'upload')
            recoveryPanel.append(
                element(
                    'p',
                    'The file may have uploaded without being attached to a request. It will not be uploaded again automatically.'
                )
            );
        if (visitor.root != null)
            recoveryPanel.append(
                button('Check latest requests', () => {
                    if (
                        !card.isConnected ||
                        visitors[activeVisitor] !== visitor ||
                        visitor.screen !== page
                    )
                        return;
                    visitor.screen = visitor.root;
                    visitor.formParentScope = null;
                    visitor.formQueries = null;
                    visitor.recoveryCandidate = null;
                    render();
                    visitor.portal?.checkLatestRequests();
                })
            );
        else
            recoveryPanel.append(
                element(
                    'p',
                    'Inspect the outcome through your usual request access or ask the form owner. This standalone form has no authorized request list to check here.'
                )
            );
        if (
            attempt.operation === 'choice' &&
            !expired &&
            !attempt.flight &&
            loadVersion > attempt.loadVersion
        )
            recoveryPanel.append(
                button('Acknowledge inspected choice outcome', async () => {
                    const observed = observeReviewConfiguration();
                    if (
                        !(await confirmCurrent({
                            title: 'Choices inspected?',
                            message:
                                'Inspect the freshly loaded choices first. This acknowledges a separate new intent without declaring the earlier creation failed or retrying it. No choice or record will be created by this acknowledgment.',
                            confirmLabel: 'Acknowledge inspection',
                        })) ||
                        !ownsLinkedRender() ||
                        observed !== observeReviewConfiguration() ||
                        attempt.flight ||
                        recovery.blocking(scope, recordId) !== attempt
                    )
                        return;
                    recovery.acknowledgeNewIntent(attempt);
                    bindingOwner?.refresh();
                    updateRecovery();
                    status(
                        'Earlier choice outcome remains unknown. Any new creation or Save requires its own explicit action.'
                    );
                })
            );
        const freshKnownRecord =
            attempt.operation !== 'choice' &&
            !expired &&
            freshInspection &&
            inspectionAttempt === attempt &&
            recordId != null &&
            loadVersion > attempt.loadVersion &&
            sameRecoveryRelationship(scope, attempt.scope) &&
            (selected != null || attempt.recordId === recordId);
        if (freshKnownRecord)
            recoveryPanel.append(
                button('Use this request', async () => {
                    if (
                        !(await confirmCurrent({
                            title: 'Use this request?',
                            message:
                                'You selected and opened this request. Using it does not prove the earlier attempt saved it. Continue with this request without replaying the earlier attempt?',
                            confirmLabel: 'Use this request',
                        })) ||
                        !ownsForm() ||
                        !sameRecoveryRelationship(scope, attempt.scope) ||
                        attempt.flight
                    )
                        return;
                    recovery.acknowledgeExisting(attempt, recordId);
                    visitor.recoveryCandidate = null;
                    updateRecovery();
                    status(
                        'This request is ready for a separate edit. The earlier outcome remains unconfirmed.'
                    );
                })
            );
    };
    const clearProgressBeforeSave = async (
        current: () => boolean
    ): Promise<boolean> => {
        const progressDraftRevision = drafts.revision(draft);
        const progressInputEpoch =
            progressInputRevision + pendingFiles.revision();
        const progressConfiguration = observeReviewConfiguration();
        if (formProgress) {
            progressSaveCleanups++;
            let cleared = false;
            try {
                cleared = await formProgress.beforeSave();
            } finally {
                progressSaveCleanups--;
                if (
                    progressSaveCleanups === 0 &&
                    !current() &&
                    ownsLinkedRender() &&
                    !formRetired &&
                    mayUseForm()
                )
                    formProgress?.resume();
            }
            if (!cleared) return false;
        }
        if (!current() || !ownsForm()) return false;
        if (
            drafts.revision(draft) !== progressDraftRevision ||
            progressInputRevision + pendingFiles.revision() !==
                progressInputEpoch ||
            observeReviewConfiguration() !== progressConfiguration ||
            !current()
        ) {
            formProgress?.resume();
            status(
                'The Form changed while remembered answers were cleared. Review it before a new Save.',
                true
            );
            return false;
        }
        return true;
    };
    if (manualPages && bindingOwner != null) {
        const undisclosedControl =
            '[hidden],[inert],[aria-hidden="true"],[aria-disabled="true"]';
        const controlFor = (fieldId: string) => {
            const owner = controls.get(fieldId);
            if (!owner) return null;
            const target = owner.validationTarget
                ? owner.validationTarget()
                : pageValidationControl(owner.node, fieldId);
            if (
                target?.isConnected &&
                card.contains(target) &&
                !('disabled' in target && target.disabled) &&
                !('readOnly' in target && target.readOnly) &&
                !target.closest(undisclosedControl)
            )
                return target;
            return null;
        };
        const requiredField = (fieldId: string) => {
            const state = bindingOwner.field(fieldId).getSnapshot();
            return state.field?.fieldId === fieldId &&
                canPresentFieldValidation(state)
                ? {
                      title: state.field.title,
                      target: state.canEdit ? controlFor(fieldId) : null,
                  }
                : { title: '', target: null };
        };
        const followRequiredField = (
            anchor: HTMLAnchorElement,
            fieldId: string
        ) => {
            const active = () =>
                !formRetired &&
                ownsLinkedFilters() &&
                request == null &&
                !reviewPending &&
                !fields.inert &&
                anchor.isConnected &&
                requiredFieldList.contains(anchor) &&
                !nextValidationSummary.closest(undisclosedControl);
            if (!active() || formPages == null) return;
            const snapshot = formPages.getSnapshot();
            if (
                snapshot.status !== 'ready' ||
                snapshot.activePageIndex !== refusedNextPage ||
                !snapshot.pages.some(
                    (page, index) =>
                        index > snapshot.activePageIndex && !page.hidden
                ) ||
                !snapshot.currentFieldIds.includes(fieldId) ||
                !snapshot.problems.some(
                    ({ code, fieldId: id }) =>
                        code === 'required' && id === fieldId
                )
            )
                return;
            const { target } = requiredField(fieldId);
            if (!target || !active()) return;
            target.focus({ preventScroll: true });
            if (
                target.isConnected &&
                target.ownerDocument.activeElement === target &&
                active()
            )
                target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        };
        type RequiredField = { id: string; title: string; link: boolean };
        const renderRequiredField = (item: Element, field: RequiredField) => {
            const { id, title, link } = field;
            if (link) {
                const anchor = element('a', title);
                anchor.href = '#';
                anchor.addEventListener('click', (event) => {
                    if (event.defaultPrevented) return;
                    event.preventDefault();
                    followRequiredField(anchor, id);
                });
                anchor.addEventListener('auxclick', (event) =>
                    event.preventDefault()
                );
                item.replaceChildren(anchor, ` (${requiredReason})`);
            } else
                item.textContent = title
                    ? `${title} (${requiredReason})`
                    : requiredReason;
            return item;
        };
        let lastRequiredFields: RequiredField[] = [];
        const renderRequiredFields = (requiredFields: RequiredField[]) => {
            nextValidationSummary.hidden = requiredFields.length === 0;
            const previous = lastRequiredFields;
            lastRequiredFields = requiredFields;
            if (
                previous.length === requiredFields.length &&
                requiredFields.every(
                    (field, index) => field.id === previous[index].id
                )
            ) {
                // When the lazy editor becomes ready, keep other links mounted and focused.
                requiredFields.forEach((field, index) => {
                    const prior = previous[index];
                    if (
                        prior.title !== field.title ||
                        prior.link !== field.link
                    )
                        renderRequiredField(
                            requiredFieldList.children[index],
                            field
                        );
                });
                return;
            }
            requiredFieldList.replaceChildren(
                ...requiredFields.map((field) =>
                    renderRequiredField(element('li'), field)
                )
            );
        };
        const fieldTitles = new Map(
            bindingOwner.controller
                .getState()
                .fields.map(({ fieldId, title }) => [fieldId, title])
        );
        const conditionalErrors = new Map<
            string,
            { notice: HTMLParagraphElement; input?: HTMLInputElement }
        >();
        const showConditionalError = (fieldId: string): boolean => {
            const wrapper = pageFields.get(fieldId);
            const control = controls.get(fieldId);
            const state = bindingOwner.field(fieldId).getSnapshot();
            if (
                wrapper == null ||
                wrapper.hidden ||
                wrapper.inert ||
                !control?.editable ||
                !state.canEdit ||
                state.field?.fieldId !== fieldId ||
                !canPresentFieldValidation(state) ||
                control.canPresentValidationDetails?.(state) === false
            )
                return false;
            const config = state.field.schema.miniExtConfig;
            const message =
                config && 'customErrorMessageForFieldValidation' in config
                    ? config.customErrorMessageForFieldValidation
                    : null;
            if (typeof message !== 'string' || message === '') return false;
            let entry = conditionalErrors.get(fieldId);
            if (!entry) {
                const notice = element('p', undefined, 'error-list');
                notice.setAttribute('role', 'alert');
                notice.id = `mx-starter-conditional-error-${++nextConditionalErrorId}`;
                entry = { notice, input: control.plainTextInput };
                conditionalErrors.set(fieldId, entry);
                wrapper.append(notice);
                if (entry.input) describeControl(entry.input, notice.id, true);
            }
            if (entry.notice.textContent !== message)
                entry.notice.textContent = message;
            return true;
        };
        const clearConditionalErrors = (active: ReadonlySet<string>) => {
            for (const [fieldId, { notice, input }] of conditionalErrors) {
                if (active.has(fieldId)) continue;
                if (input) describeControl(input, notice.id, false);
                notice.textContent = '';
                notice.remove();
                conditionalErrors.delete(fieldId);
            }
        };
        formPages = createFormPageOwner({
            fields: bindingOwner,
            isCurrent: () => ownsLinkedRender() && !formRetired,
            configurationRevision: observeNavigationConfiguration,
            review: async (request) => {
                if (
                    !request.isCurrent() ||
                    !ownsLinkedFilters() ||
                    pendingFiles.pending()
                )
                    return { type: 'edit' };
                retirePageReview();
                const presentation = new AbortController();
                pageReviewPresentation = presentation;
                const linkedSnapshot = linkedPresentation.snapshot();
                const abort = () => presentation.abort();
                request.signal.addEventListener('abort', abort, { once: true });
                linkedSnapshot.signal.addEventListener('abort', abort, {
                    once: true,
                });
                if (request.signal.aborted || linkedSnapshot.signal.aborted)
                    abort();
                const releaseReviewUI = () => {
                    if (
                        pageReviewPresentation !== presentation ||
                        !reviewPending
                    )
                        return;
                    reviewPending = false;
                    reviewIntentRevision++;
                    if (!formRetired && ownsForm()) updateRecovery();
                };
                const release = () => {
                    request.signal.removeEventListener('abort', abort);
                    linkedSnapshot.signal.removeEventListener('abort', abort);
                    abort();
                    releaseReviewUI();
                    if (pageReviewPresentation === presentation)
                        pageReviewPresentation = null;
                    if (retirePageReview === release)
                        retirePageReview = () => {};
                };
                retirePageReview = release;
                reviewPending = true;
                reviewIntentRevision++;
                fields.inert = true;
                updateFormActivity();
                try {
                    const dateContext = captureReviewDateContext();
                    // Linked labels belong to the original accepted page. The
                    // page owner supplies only detached native presentation data.
                    const rows = prepareFormReviewRows(
                        page,
                        request.draft.data,
                        linkedSnapshot,
                        dateContext,
                        { formatReadOnlyPercent: true, formatCurrency: true }
                    );
                    const clientDateZoneRequired = rows.some(({ fieldId }) => {
                        const config =
                            page.payload.fieldIdsToSchemas[fieldId]
                                ?.airtableField.config;
                        return (
                            config?.type === 'dateTime' &&
                            config.options.timeZone === 'client'
                        );
                    });
                    const draftRevision = drafts.revision(draft);
                    const inputRevision =
                        progressInputRevision + pendingFiles.revision();
                    const configuration = observeReviewConfiguration();
                    const formConnection = connection;
                    const parentScope = visitor.formParentScope;
                    const current = () => {
                        if (presentation.signal.aborted) return false;
                        const accepted =
                            request.isCurrent() &&
                            ownsLinkedRender() &&
                            linkedSnapshot.current() &&
                            connection === formConnection &&
                            visitor.formContext === context &&
                            visitor.formParentScope === parentScope &&
                            drafts.revision(draft) === draftRevision &&
                            progressInputRevision + pendingFiles.revision() ===
                                inputRevision &&
                            observeReviewConfiguration() === configuration &&
                            !pendingFiles.pending() &&
                            (!clientDateZoneRequired ||
                                captureReviewDateContext().clientTimeZone ===
                                    dateContext.clientTimeZone);
                        if (!accepted) abort();
                        return accepted;
                    };
                    status('Review your answers before saving.');
                    const confirmed = await requestConfirmation({
                        title: 'Review your answers',
                        message:
                            'Choose Edit to return to the final page, or Confirm to submit these answers.',
                        confirmLabel: 'Confirm',
                        cancelLabel: 'Edit',
                        rows,
                        signal: presentation.signal,
                    });
                    if (!confirmed || !current()) {
                        if (ownsForm())
                            status(
                                'Review closed. Your answers were retained; no Save was sent.'
                            );
                        return { type: 'edit' };
                    }
                    // Review/Edit must not clear opted-in remembered answers.
                    // The existing cleanup and revision fences run after Confirm.
                    if (!(await clearProgressBeforeSave(current)) || !current())
                        return { type: 'edit' };
                    return {
                        type: 'confirm',
                        signal: presentation.signal,
                        isCurrent: current,
                    };
                } catch (error) {
                    if (ownsForm())
                        status(
                            error instanceof Error
                                ? error.message
                                : 'Review is unavailable.',
                            true
                        );
                    return { type: 'edit' };
                } finally {
                    releaseReviewUI();
                }
            },
        });
        updatePageNavigation = (accepted) => {
            if (formPages == null) return;
            const snapshot = accepted ?? formPages.getSnapshot();
            currentPageFields = new Set(snapshot.currentFieldIds);
            for (const [id, wrapper] of pageFields) {
                wrapper.hidden = !inCurrentPage(id);
                wrapper.inert = wrapper.hidden;
                controls
                    .get(id)
                    ?.setActive?.(
                        ownsAddressReads() &&
                            inCurrentPage(id) &&
                            fieldVisibility[id]?.type === 'visible'
                    );
            }
            const visible = snapshot.pages.flatMap((entry, index) =>
                entry.hidden ? [] : [index]
            );
            const current = snapshot.pages[snapshot.activePageIndex];
            const last = visible.at(-1);
            updateTrackingDisclosure(snapshot.activePageIndex === last);
            const busy =
                request != null ||
                reviewPending ||
                !mayUseForm() ||
                childBlocksParent();
            navigation.hidden = false;
            pageCounter.textContent =
                visible.length === 0
                    ? 'No available pages'
                    : `Page ${visible.indexOf(snapshot.activePageIndex) + 1} of ${visible.length}`;
            pageTitle.textContent = current?.title ?? '';
            pageTitle.hidden = pageTitle.textContent === '';
            back.hidden = !visible.some(
                (index) => index < snapshot.activePageIndex
            );
            back.disabled = busy || !snapshot.canBack;
            next.hidden = !visible.some(
                (index) => index > snapshot.activePageIndex
            );
            // Keep validation refusal reachable; the SDK owns its admission.
            next.disabled = busy || snapshot.status !== 'ready';
            submit.hidden = snapshot.activePageIndex !== last;
            const reviewRequired =
                settings(page.payload.publicFields)
                    .promptUserBeforeSubmission === true;
            submit.textContent = reviewRequired ? 'Review answers' : 'Save';
            submit.disabled =
                busy ||
                !(reviewRequired ? snapshot.canReview : snapshot.canSubmit);
            const currentPageReady =
                useNextValidationSummary && snapshot.status === 'ready';
            const onNextPage = currentPageReady && !next.hidden;
            type Problem = FormPageSnapshot['problems'][number];
            const isCurrentRequired = (
                problem: Problem
            ): problem is Problem & { fieldId: string } =>
                onNextPage &&
                problem.code === 'required' &&
                problem.fieldId != null &&
                snapshot.currentFieldIds.includes(problem.fieldId);
            if (!onNextPage || refusedNextPage !== snapshot.activePageIndex)
                refusedNextPage = null;
            const requiredFields =
                refusedNextPage == null || busy
                    ? []
                    : snapshot.problems
                          .filter(isCurrentRequired)
                          .map(({ fieldId: id }) => {
                              const { title, target } = requiredField(id);
                              return { id, title, link: target != null };
                          });
            if (!busy && requiredFields.length === 0) refusedNextPage = null;
            if (useNextValidationSummary) renderRequiredFields(requiredFields);
            pageProblems.replaceChildren();
            const currentConditionalErrors = new Set<string>();
            for (const problem of snapshot.problems) {
                if (isCurrentRequired(problem)) continue;
                if (
                    currentPageReady &&
                    !busy &&
                    problem.code === 'conditional-validation' &&
                    problem.fieldId != null &&
                    currentPageFields.has(problem.fieldId) &&
                    showConditionalError(problem.fieldId)
                ) {
                    currentConditionalErrors.add(problem.fieldId);
                    continue;
                }
                const title =
                    problem.fieldId == null
                        ? 'Form'
                        : (fieldTitles.get(problem.fieldId) ??
                          page.payload.fieldIdsToSchemas[problem.fieldId]
                              ?.airtableField.name ??
                          'Field');
                pageProblems.append(
                    element(
                        'li',
                        `${title}: ${problem.code.replaceAll('-', ' ')}.`
                    )
                );
            }
            clearConditionalErrors(currentConditionalErrors);
            if (snapshot.status === 'retired')
                pageProblems.append(
                    element('li', 'Reload this Form before continuing.')
                );
        };
        formControlDisposers.push(
            formPages.subscribe(updatePageNavigation),
            () => clearConditionalErrors(new Set())
        );
    }
    updateChildParentActivity = () => {
        if (ownsLinkedRender()) updateRecovery();
    };
    updateRecovery();
    updatePageNavigation();
    const canPresentStayField = (
        fieldId: string,
        data: Readonly<Record<string, AirtableValue>>,
        form = page
    ): boolean => {
        if (
            !form.payload.fieldIdsInForm.includes(fieldId) ||
            !Object.hasOwn(form.payload.fieldIdsToSchemas, fieldId)
        )
            return false;
        const schema = form.payload.fieldIdsToSchemas[fieldId];
        return (
            schema?.airtableField.id === fieldId &&
            schema.airtableField.isComputed === false &&
            schema.airtableField.config.type === schema.fieldType &&
            (schema.fieldType === AirtableFieldType.SINGLE_LINE_TEXT ||
                schema.fieldType === AirtableFieldType.MULTILINE_TEXT) &&
            !hasMaskedValuePolicy(schema.miniExtConfig) &&
            visibilityFor(data, form)[fieldId]?.type === 'visible'
        );
    };
    const captureStaySubmission = (
        input: Readonly<SaveFormInput>,
        revision: number
    ) => {
        const config = settings(page.payload.publicFields);
        const record = input.formRecord;
        const fieldId = config.successMessageField;
        const delay = config.successMessageDelay ?? 0;
        if (
            !directRootForm ||
            input.context.type !== 'direct-url' ||
            visitor.formContext !== context ||
            record.type !== 'edit' ||
            config.afterFormSubmission !== 'stay' ||
            config.successAction === false ||
            config.successMessageType !== 'airtableField' ||
            config.autoSubmitAfterPrefill === true ||
            config.enableLockingFormAfterSubmission === true ||
            config.allowCopySubmittedToNewForm === true ||
            config.successMessageCanCreateNewRecord === true ||
            (config.accessingRecordsMethod === 'loginPage' &&
                config.sessionExpiration !== 'keep') ||
            typeof fieldId !== 'string' ||
            typeof delay !== 'number' ||
            !Number.isFinite(delay) ||
            delay < 0 ||
            delay * 1_000 + 5_000 > 2_147_483_647
        )
            return null;
        if (!canPresentStayField(fieldId, record.data)) return null;
        return { fieldId, delayMs: delay * 1_000, revision, record };
    };
    const captureCloseSubmission = (input: Readonly<SaveFormInput>) => {
        const ownerWindow = document.defaultView;
        const config = settings(page.payload.publicFields);
        if (
            !directRootForm ||
            page.payload.hasParentExtension !== false ||
            ownerWindow == null ||
            ownerWindow.top !== ownerWindow ||
            input.context.type !== 'direct-url' ||
            visitor.formContext !== context ||
            input.formRecord.type !== 'create' ||
            config.afterFormSubmission !== 'close'
        )
            return null;
        const messageDelay = config.successMessageDelay;
        const closeDelay = config.closeDelay;
        if (
            (messageDelay != null &&
                (typeof messageDelay !== 'number' ||
                    !Number.isFinite(messageDelay) ||
                    messageDelay * 1_000 > 2_147_483_647)) ||
            (closeDelay != null && typeof closeDelay !== 'number')
        )
            return null;
        const configuration: FormCompletionConfiguration = {
            afterFormSubmission: 'close',
            successAction: config.successAction === true,
            successMessageType:
                config.successMessageType === 'airtableField'
                    ? 'airtableField'
                    : 'static',
            successMessageStatic:
                typeof config.successMessageStatic === 'string'
                    ? config.successMessageStatic
                    : null,
            successMessageDelay: messageDelay ?? null,
            closeDelay: closeDelay ?? null,
            accessingRecordsMethod:
                typeof config.accessingRecordsMethod === 'string'
                    ? config.accessingRecordsMethod
                    : null,
            sessionExpiration:
                config.sessionExpiration === 'keep' ? 'keep' : null,
        };
        return {
            ownerWindow,
            configuration,
            language: page.language,
            connection,
            documentGeneration: closeDocumentGeneration,
        };
    };
    const save = (
        prepared?: {
            snapshot: FormDraftSnapshot<AirtableValue>;
            current(forOwnSave?: boolean): boolean;
        },
        mode: 'save' | 'compute' = 'save'
    ): Promise<void> =>
        run('Saving the Form…', async ({ client, signal, current }) => {
            if (childBlocksParent()) return;
            // Reject an invalid visible control instead of saving its last
            // valid draft value (for example, a non-finite numeric input).
            readCurrentPage();
            if (prepared != null && !prepared.current()) return;
            const snapshot = prepared?.snapshot ?? drafts.snapshot(draft);
            if (snapshot == null) return;
            const compute =
                mode === 'compute'
                    ? {
                          values: manualComputeValues(snapshot),
                          revision: drafts.revision(draft),
                          fieldRevisions: ordinary.fieldEditRevisions(draft),
                          configuration: observeReviewConfiguration(),
                          inputRevision: progressInputRevision,
                          fileRevision: pendingFiles.revision(),
                      }
                    : null;
            const computeCurrent = (beforeDispatch = false) =>
                compute == null ||
                (compute.revision != null &&
                    ownsLinkedRender() &&
                    !formRetired &&
                    observeReviewConfiguration() === compute.configuration &&
                    (!beforeDispatch ||
                        (drafts.revision(draft) === compute.revision &&
                            progressInputRevision === compute.inputRevision)) &&
                    pendingFiles.revision() === compute.fileRevision &&
                    !pendingFiles.pending());
            if (
                compute &&
                (!needsManualCompute(snapshot) || !computeCurrent(true))
            )
                return;
            if (linkedFilterViews.size !== 0 && !ownsLinkedFilters()) {
                status(
                    'Reopen the current Form before saving its conditional filters.',
                    true
                );
                return;
            }
            const input = createFormSaveInput({
                loaded: page,
                draft: snapshot,
                options: {
                    captchaVal: null,
                    isComputeMode: compute != null,
                    searchQuery: structuredClone(saveQuery),
                    context,
                    conditionalLinkedRecordFieldIdsToFilteringValues:
                        Object.fromEntries(
                            Array.from(linkedFilterViews, ([id, view]) => [
                                id,
                                view.snapshot(),
                            ])
                        ),
                },
            });
            signal.throwIfAborted();
            if (
                !current() ||
                !ownsForm() ||
                childBlocksParent() ||
                (prepared != null && !prepared.current())
            )
                return;
            if (bindingOwner == null) return;
            if (
                compute == null &&
                !(
                    formPages != null &&
                    settings(page.payload.publicFields)
                        .promptUserBeforeSubmission === true
                ) &&
                !(await clearProgressBeforeSave(
                    () => current() && (prepared?.current() ?? true)
                ))
            )
                return;
            submit.disabled = true;
            discard.disabled = true;
            let normalized: ReturnType<typeof normalizeFormSaveResult>;
            let stay: ReturnType<typeof captureStaySubmission> = null;
            const submission: {
                close: ReturnType<typeof captureCloseSubmission>;
            } = { close: null };
            let dispatched = false;
            let knownNotDispatched = false;
            try {
                const {
                    extensionAccessToken: _token,
                    formRecord: _record,
                    formFieldIdsWithUnsavedChanges: _dirty,
                    ...freshOptions
                } = input;
                const dispatchOptions: FormControllerSaveOptions = {
                    signal,
                    options: freshOptions,
                    isCurrent: () =>
                        current() &&
                        ownsForm() &&
                        computeCurrent(!dispatched) &&
                        (prepared?.current(dispatched) ?? true),
                    lifecycle: {
                        dispatch: (submitted, revision) => {
                            if (compute == null) {
                                stay = captureStaySubmission(
                                    submitted,
                                    revision
                                );
                                submission.close =
                                    captureCloseSubmission(submitted);
                            }
                            const attempt = recovery.begin(
                                scope,
                                recordId,
                                'save',
                                loadVersion,
                                null,
                                visitor.preparedAttempt
                            );
                            retainInput(attempt);
                            dispatched = true;
                            visitor.preparedAttempt = null;
                            visitor.uncertainFormDraftScopes.add(
                                uncertainDraftScope
                            );
                            if (formPages != null) updateRecovery();
                            return {
                                accepted: (result) => {
                                    if (
                                        result.type !== 'error' &&
                                        (typeof result.raw.record.id !==
                                            'string' ||
                                            result.raw.record.id === '' ||
                                            (recordId != null &&
                                                result.raw.record.id !==
                                                    recordId) ||
                                            (compute != null &&
                                                result.raw.context.type !==
                                                    'direct-url'))
                                    )
                                        throw new Error(
                                            'The save response does not match this request. Check the latest requests.'
                                        );
                                    recovery.accepted(
                                        attempt,
                                        result.type === 'error'
                                            ? 'validation-error'
                                            : 'saved'
                                    );
                                },
                                finish: (disposition) => {
                                    if (
                                        disposition === 'not-dispatched' &&
                                        recovery.notDispatched(attempt)
                                    ) {
                                        dispatched = false;
                                        knownNotDispatched = true;
                                        visitor.uncertainFormDraftScopes.delete(
                                            uncertainDraftScope
                                        );
                                    } else recovery.finishFlight(attempt);
                                    if (ownsForm()) updateRecovery();
                                },
                            };
                        },
                    },
                };
                normalized =
                    formPages == null
                        ? await bindingOwner.save(dispatchOptions)
                        : await formPages.submit(
                              formPages.getSnapshot().revision,
                              dispatchOptions
                          );
                if (!current() || !ownsForm()) return;
            } catch (error) {
                if (
                    formPages != null &&
                    error instanceof FormPageError &&
                    !dispatched
                ) {
                    formProgress?.resume();
                    if (current() && ownsForm()) {
                        if (error.reason === 'review-cancelled') {
                            updateRecovery();
                            return;
                        }
                        updateValidationPresentation = () => {};
                        errors.replaceChildren(
                            element(
                                'li',
                                'The Save was not sent. Review the current Form pages before saving.'
                            )
                        );
                        updateRecovery();
                    }
                    return;
                }
                if (knownNotDispatched) formProgress?.resume();
                if (current() && ownsForm()) {
                    updateValidationPresentation = () => {};
                    errors.replaceChildren(
                        element(
                            'li',
                            knownNotDispatched
                                ? 'The Save was not sent. Check the current Form before a new explicit Save.'
                                : uncertainSaveMessage
                        )
                    );
                }
                throw error;
            } finally {
                retirePageReview();
            }
            visitor.uncertainFormDraftScopes.delete(uncertainDraftScope);
            submit.disabled = false;
            discard.disabled = false;
            updateValidationPresentation = () => {};
            errors.replaceChildren();
            if (normalized.type === 'error') {
                if (
                    compute != null &&
                    drafts.revision(draft) !== compute.revision
                ) {
                    render();
                    status(
                        'The Form changed during Compute. Review the current answers before trying again.',
                        true
                    );
                    return;
                }
                formProgress?.resume();
                const validation = normalized;
                updateValidationPresentation = () => {
                    if (formRetired || !ownsForm()) return;
                    errors.replaceChildren();
                    for (const error of validation.validationErrors) {
                        const field = bindingOwner.controller
                            .getState()
                            .fields.some(
                                (field) => field.fieldId === error.fieldId
                            )
                            ? bindingOwner.field(error.fieldId).getSnapshot()
                            : undefined;
                        const showDetails =
                            field != null &&
                            (controls
                                .get(error.fieldId)
                                ?.canPresentValidationDetails?.(field) ??
                                canPresentFieldValidation(field));
                        errors.append(
                            element(
                                'li',
                                showDetails
                                    ? `${field!.field!.title}: ${error.errorMessage}`
                                    : 'A field needs attention before saving.'
                            )
                        );
                    }
                    if (validation.concurrentEditErrorMessage != null)
                        errors.append(
                            element('li', validation.concurrentEditErrorMessage)
                        );
                };
                updateValidationPresentation();
                status(
                    'The Form was not saved. Review the validation errors.',
                    true
                );
                return;
            }
            const result = normalized.raw;
            if (compute != null) {
                const latest = drafts.snapshot(draft);
                const latestRevision = drafts.revision(draft);
                if (
                    !computeCurrent() ||
                    compute.revision == null ||
                    latest == null ||
                    latestRevision == null ||
                    input.formRecord.type !== 'edit'
                ) {
                    if (ownsForm())
                        status(
                            'The Compute response could not update this Form. Choose Reload before saving again.',
                            true
                        );
                    return;
                }
                const addOnlyTextFieldIds = new Set(
                    page.payload.fieldIdsInForm.filter((id) => {
                        const field = page.payload.fieldIdsToSchemas[id];
                        const config = field?.miniExtConfig;
                        return (
                            (field?.fieldType ===
                                AirtableFieldType.MULTILINE_TEXT ||
                                field?.fieldType ===
                                    AirtableFieldType.RICH_TEXT) &&
                            config != null &&
                            'addOnlyMode' in config &&
                            config.addOnlyMode === true
                        );
                    })
                );
                const latestFieldRevisions = ordinary.fieldEditRevisions(draft);
                // An unchanged revision was marked saved by the controller.
                // Reconcile that exact attempt's dirty list against its reply.
                const latestDirtyFieldIds =
                    latestRevision === compute.revision
                        ? snapshot.dirtyFieldIds
                        : latest.dirtyFieldIds;
                const reconciled = reconcileFormComputeResult({
                    submittedData: Object.fromEntries(compute.values),
                    latestData: latest.data,
                    latestDirtyFieldIds,
                    retainDirtyFieldIds: new Set(
                        latestDirtyFieldIds.filter(
                            (id) =>
                                latestFieldRevisions.get(id) !==
                                compute.fieldRevisions.get(id)
                        )
                    ),
                    serverData: result.record.fields,
                    addOnlyTextFieldIds,
                    areValuesEquivalent: (current, submitted) =>
                        Object.is(current, submitted) ||
                        JSON.stringify(current) === JSON.stringify(submitted),
                });
                const data = Object.fromEntries(
                    Object.entries(reconciled.data).filter(
                        (entry): entry is [string, AirtableValue] =>
                            entry[1] !== undefined
                    )
                );
                const next: FormLoadedResult = {
                    ...page,
                    payload: {
                        ...page.payload,
                        formRecord: { ...input.formRecord, data },
                        formFieldIdsWithUnsavedChanges:
                            reconciled.dirtyFieldIds,
                        urlPrefilledFieldIds: [],
                        formErrors: {},
                    },
                };
                if (
                    !ordinary.reopenSavedEdit(
                        draft,
                        latestRevision,
                        {
                            extensionId: page.extensionId,
                            recordId: input.formRecord.recordId,
                            parent: null,
                        },
                        data,
                        page.payload.fieldIdsInForm,
                        reconciled.dirtyFieldIds
                    )
                )
                    return;
                if (formQueries != null)
                    visitor.formQueries = { ...formQueries, page: next };
                visitor.screen = next;
                render();
                status('Saved changes. You can continue editing.');
                return;
            }
            formProgress?.retire();
            const rearmStay = (
                submission: ReturnType<typeof captureStaySubmission>
            ) => {
                if (
                    submission === null ||
                    !mayUseForm() ||
                    result.context.type !== 'direct-url' ||
                    result.record.id !== submission.record.recordId ||
                    result.tableId !== submission.record.tableId
                )
                    return false;
                const data = result.record.fields;
                const next: FormLoadedResult = {
                    ...page,
                    payload: {
                        ...page.payload,
                        formRecord: { ...submission.record, data },
                        formFieldIdsWithUnsavedChanges: [],
                        urlPrefilledFieldIds: [],
                        formErrors: {},
                    },
                };
                const nextDraft = ordinary.reopenSavedEdit(
                    draft,
                    submission.revision,
                    { extensionId: page.extensionId, recordId, parent: null },
                    data,
                    page.payload.fieldIdsInForm
                );
                if (nextDraft == null) return false;
                const currentConnection = connection;
                if (formQueries != null)
                    visitor.formQueries = { ...formQueries, page: next };
                visitor.screen = next;
                render();
                const text = Object.hasOwn(
                    result.record.fields,
                    submission.fieldId
                )
                    ? result.record.fields[submission.fieldId]
                    : undefined;
                if (
                    typeof text === 'string' &&
                    canPresentStayField(submission.fieldId, data, next)
                ) {
                    const message =
                        text.trim() === ''
                            ? makeDefaultSuccessMessage(next.language)
                            : text;
                    showStayConfirmation(message, submission.delayMs, () => {
                        const latest = ordinary.snapshot(nextDraft);
                        return (
                            visitors[activeVisitor] === visitor &&
                            visitor.screen === next &&
                            visitor.formLoadVersion === loadVersion &&
                            connection === currentConnection &&
                            visitor.client === formClient &&
                            visitor.revision === formRevision &&
                            sessionKey(client) === formSession &&
                            latest != null &&
                            canPresentStayField(
                                submission.fieldId,
                                latest.data,
                                next
                            )
                        );
                    });
                }
                return true;
            };
            if (!rearmStay(stay)) {
                drafts.discard(draft);
                visitor.formParentScope = null;
                visitor.formQueries = null;
                const parentRefreshMismatch =
                    visitor.root != null &&
                    result.loggedInUserRecord != null &&
                    result.loggedInUserRecord.id !==
                        visitor.root.payload.formRecord.recordId;
                if (parentRefreshMismatch) {
                    // The child Save is acknowledged. Refuse the foreign parent
                    // without reviving cached Portal actions or replaying Save.
                    visitor.portal?.destroy();
                    visitor.portal = null;
                    visitor.root = null;
                }
                if (visitor.root != null && result.loggedInUserRecord != null) {
                    visitor.root.payload.formRecord.data = {
                        ...result.loggedInUserRecord.fields,
                    };
                    visitor.portal?.refreshRequired();
                    visitor.screen = visitor.root;
                    render();
                } else {
                    visitor.screen = null;
                    render();
                }
                if (parentRefreshMismatch)
                    screenNode.append(
                        element(
                            'p',
                            'The parent Portal refresh did not match. Choose Reload to load the Portal before continuing.',
                            'hint'
                        )
                    );
            }
            const warnings = new Set<string>();
            let updateLinkEmailFailed = false;
            for (const warning of normalized.postSubmissionWarnings) {
                // Result arrays may contain unknown runtime members. Never
                // echo response metadata or fail an already accepted Save.
                switch (warning?.type) {
                    case 'userConfirmationEmailFailed':
                        warnings.add(
                            'The confirmation email could not be sent.'
                        );
                        break;
                    case 'adminNotificationEmailFailed':
                        warnings.add(
                            'The administrator notification email could not be sent.'
                        );
                        break;
                    case 'smsConfirmationFailed':
                        warnings.add(
                            'The confirmation text message could not be sent.'
                        );
                        break;
                    case 'saveAndContinueUpdateLinkEmailFailed':
                        updateLinkEmailFailed = true;
                        warnings.add(
                            'The update link email could not be sent.'
                        );
                        break;
                    default:
                        warnings.add(
                            'An additional post-submission warning was reported.'
                        );
                }
            }
            const messages = [`Saved record ${result.record.id}.`];
            if (
                !updateLinkEmailFailed &&
                normalized.postSubmissionNotifications.some(
                    (notification) =>
                        notification?.type ===
                        'saveAndContinueUpdateLinkEmailSent'
                )
            )
                messages.push('An update link email was sent.');
            status([...messages, ...warnings].join(' '));
            const completion = submission.close;
            if (completion != null && result.context.type === 'direct-url')
                showCloseCompletion(
                    completion.ownerWindow,
                    completion.language,
                    completion.configuration,
                    () =>
                        current() &&
                        closeDocumentGeneration ===
                            completion.documentGeneration &&
                        visitor.screen === null &&
                        visitor.formLoadVersion === loadVersion &&
                        visitor.formContext === context &&
                        connection === completion.connection &&
                        sessionKey(client) === formSession
                );
        });
    card.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (
            !ownsForm() ||
            request != null ||
            reviewPending ||
            childBlocksParent()
        )
            return;
        if (
            recovery.blocking(scope, recordId) != null ||
            (candidate?.outcome === 'unknown' &&
                candidate.acknowledgment === 'none')
        ) {
            status(uncertainSaveMessage, true);
            return;
        }
        updateFieldVisibility();
        if (formPages != null) {
            try {
                readCurrentPage();
            } catch {
                status(
                    'Review the current page before continuing. No Save was sent.',
                    true
                );
                return;
            }
            const snapshot = formPages.getSnapshot();
            if (
                snapshot.pages.some(
                    (entry, index) =>
                        index > snapshot.activePageIndex && !entry.hidden
                )
            ) {
                navigate('next');
                return;
            }
            const reviewRequired =
                settings(page.payload.publicFields)
                    .promptUserBeforeSubmission === true;
            if (
                pendingFiles.pending() ||
                !(reviewRequired ? snapshot.canReview : snapshot.canSubmit)
            ) {
                updatePageNavigation();
                status(
                    'Review the Form pages before saving. No Save was sent.',
                    true
                );
                return;
            }
            if (reviewRequired) {
                void save();
                return;
            }
        }
        if (!visibilityMessage.hidden) {
            status(
                'Review the unavailable fields before saving this Form.',
                true
            );
            return;
        }
        if (needsManualCompute()) {
            void save(undefined, 'compute');
            return;
        }
        if (
            settings(page.payload.publicFields).promptUserBeforeSubmission !==
            true
        ) {
            void save();
            return;
        }
        if (pendingFiles.pending()) {
            status('Upload or clear the selected file before reviewing.', true);
            return;
        }
        // Native modal focus prevents ordinary edits. The inert field owner
        // also retires prediction/detail intents before the accepted capture.
        reviewPending = true;
        reviewIntentRevision++;
        fields.inert = true;
        updateFormActivity();
        try {
            for (const [fieldId, control] of controls)
                if (
                    control.editable &&
                    fieldVisibility[fieldId]?.type === 'visible'
                )
                    control.read();
            const snapshot = drafts.snapshot(draft);
            const draftRevision = drafts.revision(draft);
            if (
                snapshot == null ||
                draftRevision == null ||
                !ownsLinkedFilters()
            )
                return;
            const linkedSnapshot = linkedPresentation.snapshot();
            const dateContext = captureReviewDateContext();
            const rows = prepareFormReviewRows(
                page,
                snapshot.data,
                linkedSnapshot,
                dateContext,
                {
                    formatReadOnlyPercent: true,
                    formatCurrency: true,
                    allowManualCompute:
                        visibleWritableManualFieldIds(snapshot).length !== 0,
                }
            );
            const clientDateZoneRequired = rows.some(({ fieldId }) => {
                const config =
                    page.payload.fieldIdsToSchemas[fieldId]?.airtableField
                        .config;
                return (
                    config?.type === 'dateTime' &&
                    config.options.timeZone === 'client'
                );
            });
            const formConnection = connection;
            const parentScope = visitor.formParentScope;
            const capturedConfiguration = observeReviewConfiguration();
            const pendingRevision = pendingFiles.revision();
            const preparedCurrent = (forOwnSave = false): boolean =>
                (!clientDateZoneRequired ||
                    captureReviewDateContext().clientTimeZone ===
                        dateContext.clientTimeZone) &&
                (forOwnSave ? ownsLinkedRender() : ownsLinkedFilters()) &&
                linkedSnapshot.current() &&
                visitor.formContext === context &&
                visitor.formParentScope === parentScope &&
                connection === formConnection &&
                drafts.revision(draft) === draftRevision &&
                observeReviewConfiguration() === capturedConfiguration &&
                pendingFiles.revision() === pendingRevision &&
                !pendingFiles.pending();
            const accepted = await requestConfirmation({
                title: 'Review your answers',
                message:
                    'Choose Edit to return to the Form, or Confirm to submit these answers.',
                confirmLabel: 'Confirm',
                cancelLabel: 'Edit',
                rows,
            });
            if (!accepted || request != null || !preparedCurrent()) return;
            // run() owns the single request and uncertain-outcome contract;
            // it checks this same captured intent again before dispatch.
            await save({
                snapshot,
                current: preparedCurrent,
            });
        } catch (error) {
            if (ownsForm())
                status(
                    error instanceof Error
                        ? error.message
                        : 'Review is unavailable.',
                    true
                );
        } finally {
            // Restore only this card. A superseded review cannot reactivate a
            // newer visitor's controls or repeat an old address query.
            reviewPending = false;
            reviewIntentRevision++;
            if (ownsForm()) updateRecovery();
        }
    });
    attachForm();
    updateSelectAvailability();
    updateFormActivity();
    if (
        page.payload.formRecord.type === 'edit' &&
        page.payload.hasParentExtension &&
        page.enableCommentsOnChildForms
    )
        updateComments = renderComments(page, mayUseForm);
};

const renderComments = (
    page: FormLoadedResult,
    isCurrent: () => boolean
): (() => void) => {
    const card = element('section', undefined, 'card');
    card.append(element('h2', 'Record comments'));
    const output = element('div');
    let sendingDisabled = false;
    let nextCursor: string | undefined;
    let displayedCount = 0;
    const loadPage = (cursor?: string): void => {
        if (!isCurrent()) return;
        void run(
            'Loading record comments…',
            async ({ client, signal, current }) => {
                if (!isCurrent()) return;
                signal.throwIfAborted();
                const result = await client.comments.listForRecord(
                    {
                        childExtensionAccessToken:
                            page.payload.extensionAccessToken,
                        ...(cursor === undefined ? {} : { cursor }),
                    },
                    { signal }
                );
                if (!current() || !isCurrent()) return;
                const comments = result.comments.map((comment) =>
                    element('p', comment.text, 'comment')
                );
                if (cursor === undefined) {
                    output.replaceChildren(...comments);
                    displayedCount = comments.length;
                } else {
                    output.prepend(...comments);
                    displayedCount += comments.length;
                }
                nextCursor = result.nextCursor;
                sendingDisabled = result.disableSending === true;
                update();
                status(`Loaded ${displayedCount} comments.`);
            },
            isCurrent,
            // Release the global busy lease even if this Form has retired.
            () => true
        );
    };
    const load = button('Load comments', () => loadPage());
    const older = button('Load older comments', () => {
        if (nextCursor !== undefined) loadPage(nextCursor);
    });
    card.append(load, older, output);
    const text = element('textarea');
    text.placeholder = 'Write a comment';
    const add = button('Add comment', () => {
        if (!isCurrent()) return;
        if (text.value.trim() === '') {
            status('Enter a comment.', true);
            return;
        }
        void run(
            'Adding a record comment…',
            async ({ client, signal, current }) => {
                if (!isCurrent()) return;
                signal.throwIfAborted();
                await client.comments.addToRecord(
                    {
                        childExtensionAccessToken:
                            page.payload.extensionAccessToken,
                        comment: text.value,
                    },
                    { signal }
                );
                if (!current() || !isCurrent()) return;
                text.value = '';
                status('Comment added. Load comments to refresh.');
            }
        );
    });
    card.append(labeled('Comment', text), add);
    screenNode.append(card);
    const update = (): void => {
        load.disabled = !isCurrent();
        older.hidden = nextCursor === undefined;
        older.disabled = nextCursor === undefined || !isCurrent();
        add.disabled = sendingDisabled || !isCurrent();
        text.disabled = !isCurrent();
    };
    update();
    return update;
};

const render = (portalRecordLink?: string): void => {
    cancelConfirmation();
    clearStayConfirmation();
    clearCloseCompletion();
    disposeFormControls();
    disposeFormControls = () => {};
    refreshOuterEditFrame = () => {};
    screenNode.replaceChildren();
    sessionSummary();
    const visitor = visitors[activeVisitor];
    const page = visitor.screen;
    if (visitor.outerFormOpening?.page !== page)
        visitor.outerFormOpening = null;
    if (visitor.outerFormOpening?.navigation == null)
        outerEditNavigation?.controls.clear();
    const restoration = visitor.restorationError;
    if (restoration) {
        const card = element('section', undefined, 'card');
        card.append(
            element('h2', 'Session could not be restored'),
            element('p', restoration.message)
        );
        card.append(
            button('Retry session restoration', () => {
                if (
                    visitors[activeVisitor] === visitor &&
                    visitor.restorationError === restoration
                )
                    load();
            })
        );
        card.append(
            button('Continue with login', () => {
                if (
                    request ||
                    visitors[activeVisitor] !== visitor ||
                    visitor.restorationError !== restoration
                )
                    return;
                if (!visitor.authentication?.flow.isCurrent()) {
                    visitor.authentication =
                        visitor.remembered?.prepare(restoration.page) ?? null;
                }
                visitor.restorationError = null;
                visitor.screen = restoration.page;
                render();
                status(
                    'Log in explicitly. The failed restoration did not authenticate this visitor.'
                );
            })
        );
        screenNode.append(card);
        return;
    }
    if (page == null) {
        screenNode.append(element('p', 'Choose Reload when ready.', 'hint'));
        return;
    }
    if (page.extensionScreen == null) {
        const link = element('a', 'Continue to the configured redirect');
        const url = new URL(page.url, connection?.apiOrigin);
        if (url.protocol === 'https:' || url.protocol === 'http:') {
            link.href = url.href;
            link.rel = 'noopener noreferrer';
            screenNode.append(link);
        }
        return;
    }
    if (page.extensionScreen === 'password') renderPassword(page);
    else if (page.extensionScreen === 'login_page') renderLogin(page);
    else if (page.extensionScreen === 'form_loaded') renderForm(page);
    else {
        const ownerId = activeVisitor;
        if (visitor.client == null) return;
        visitor.portal ??= createPortalView({
            page,
            client: visitor.client,
            portalRecordLink,
            getScope: () => ({ ownerId, revision: visitor.revision }),
            run,
            status,
            confirm: confirmCurrent,
            onEditFrameChange: () => {
                if (
                    visitors[activeVisitor] === visitor &&
                    visitor.root === page
                )
                    refreshOuterEditFrame();
            },
            recovery:
                connection == null
                    ? undefined
                    : {
                          journal: recovery,
                          owner: recoveryOwner(
                              connection.apiOrigin,
                              connection.input.shareId,
                              page
                          ),
                      },
            openChild: (
                child,
                context,
                scope,
                recoveryHandoff,
                queries,
                opener
            ) => {
                if (
                    recoveryHandoff?.newAttempt != null ||
                    recoveryHandoff?.candidate != null
                )
                    visitor.drafts.ordinary.clear();
                visitor.formLoadVersion = ++formLoadSequence;
                visitor.recoveryCandidate = recoveryHandoff?.candidate ?? null;
                visitor.preparedAttempt = recoveryHandoff?.newAttempt ?? null;
                visitor.formAuthority = recoveryHandoff?.isCurrent ?? null;
                if (visitor.preparedAttempt != null)
                    visitor.preparedAttempt.loadVersion =
                        visitor.formLoadVersion;
                visitor.screen = child;
                visitor.formContext = context;
                visitor.formParentScope = scope;
                const record = child.payload.formRecord;
                const recordId =
                    record.type === 'edit' ? record.recordId : null;
                // A row Open Form can also be a fresh read to inspect an
                // uncertain Edit. Keep that opening on its recovery path.
                visitor.outerFormOpening =
                    opener != null &&
                    visitor.root != null &&
                    visitor.portal != null &&
                    (recordId == null ||
                        recovery.blocking(
                            formRecoveryScope(visitor, child),
                            recordId
                        ) == null)
                        ? {
                              ...opener,
                              recordId,
                              page: child,
                              root: visitor.root,
                              portal: visitor.portal,
                              loadVersion: visitor.formLoadVersion,
                              revision: visitor.revision,
                          }
                        : null;
                visitor.formQueries = {
                    ...structuredClone(
                        queries ?? { cascade: {}, save: {}, diagnostic: null }
                    ),
                    page: child,
                    loadVersion: visitor.formLoadVersion,
                };
                render();
            },
        });
        visitor.portal.refreshRecovery();
        screenNode.append(visitor.portal.node);
    }
};

const forgetRememberedSessions = (visitor: Visitor, forgetOnly = false) => {
    const owners = new Set(visitor.pendingSessionCleanup);
    if (visitor.remembered) owners.add(visitor.remembered);
    for (const owner of owners) {
        if (owner.clear(forgetOnly))
            visitor.pendingSessionCleanup.delete(owner);
        else visitor.pendingSessionCleanup.add(owner);
    }
    return visitor.pendingSessionCleanup.size === 0;
};

// Prefill once; an installed application's explicit input remains authoritative.
const apiOriginInput = inputById('api-origin');
if (apiOriginInput.value === '') apiOriginInput.value = DEFAULT_API_ORIGIN;

connectionForm.addEventListener('submit', (event) => {
    event.preventDefault();
    let nextConnection: NonNullable<typeof connection>;
    const nextVisitors = new Map<
        Visitor,
        { client: MiniExtensionsClient; remembered: Visitor['remembered'] }
    >();
    try {
        // Validate the complete proposal before clearing storage or retiring
        // current owners. Client/session-wrapper construction performs no I/O.
        const apiOrigin = inputById('api-origin').value.trim();
        const shareId = inputById('share-id').value.trim();
        const recordId = inputById('record-id').value.trim() || null;
        const remember = inputById('remember-session').checked;
        if (shareId === '') throw new Error('Missing published share ID.');
        const query = currentConditionalPrefills();
        const clientTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const context = location.pathname.split('/')[1] ?? '';
        for (const visitor of Object.values(visitors))
            nextVisitors.set(visitor, {
                client: createMiniExtensionsClient({ apiOrigin }),
                remembered: null,
            });
        nextConnection = {
            apiOrigin: new URL(apiOrigin).origin,
            remember,
            input: {
                shareId,
                recordId,
                context: { type: 'direct-url' },
                query,
                clientTimeZone,
            },
        };
        if (remember)
            for (const [identity, visitor] of Object.entries(visitors)) {
                const next = nextVisitors.get(visitor)!;
                next.remembered = createRememberedSession({
                    client: next.client,
                    apiOrigin: nextConnection.apiOrigin,
                    input: nextConnection.input,
                    visitor: identity,
                    context,
                    storage: () => document.defaultView!.sessionStorage,
                });
            }
    } catch {
        // Do not render: replacing controls would lose pending native input.
        status(
            'Connection settings are invalid. Use an HTTP(S) origin without credentials, a path, query or fragment, and enter the published share ID. Current connections and answers are unchanged.',
            true
        );
        return;
    }
    if (!nextConnection.remember) {
        for (const visitor of Object.values(visitors)) {
            if (!forgetRememberedSessions(visitor, true)) {
                sessionSummary();
                status(
                    'Remembering could not be disabled because browser storage could not be cleared. Your current connection and drafts are retained.',
                    true
                );
                return;
            }
        }
    }
    try {
        for (const visitor of Object.values(visitors)) invalidate(visitor);
        for (const [visitor, next] of nextVisitors) {
            visitor.client = next.client;
            visitor.remembered = next.remembered;
        }
        connection = nextConnection;
        const sharePath =
            '/' + encodeURIComponent(nextConnection.input.shareId);
        const recordLinks =
            firstConnection &&
            (location.pathname === sharePath ||
                location.pathname === sharePath + '/')
                ? new URLSearchParams(location.search).getAll('recordId')
                : [];
        firstConnection = false;
        render();
        load(undefined, recordLinks.length === 1 ? recordLinks[0] : undefined);
    } catch (error) {
        connection = null;
        for (const visitor of Object.values(visitors)) {
            invalidate(visitor);
            visitor.client = null;
        }
        render();
        status(
            error instanceof Error
                ? error.message
                : 'Connection settings are invalid.',
            true
        );
    }
});
visitorSelect.addEventListener('change', () => {
    if (visitorSelect.value !== 'A' && visitorSelect.value !== 'B') return;
    if (visitorSelect.value === activeVisitor) return;
    cancelConfirmation();
    // Advance both owners even for A→B→A with no intervening helper call.
    for (const identity of [activeVisitor, visitorSelect.value] as const) {
        retireBrowserCreateProgress(identity);
        visitors[identity].revision += 1;
        visitors[identity].portal?.retireCollection();
    }
    request?.abort();
    request = null;
    activeVisitor = visitorSelect.value;
    setBusy(false);
    render();
    status(
        `Switched to Visitor ${activeVisitor}. No pending response can change this visitor's session.`
    );
});
nodeById('reload').addEventListener('click', () => load());
nodeById('logout').addEventListener('click', () => {
    recovery.scrubRetainedInput();
    const visitor = visitors[activeVisitor];
    const progressCleanup = forgetBrowserCreateProgress(activeVisitor);
    const forgotten = forgetRememberedSessions(visitor);
    visitor.client?.setSession({});
    invalidate(visitor);
    visitor.remembered = null; // Logout disables restoration until a new explicit connection opt-in.
    render();
    status(
        forgotten
            ? 'This visitor is anonymous again. Remembering is off for this visitor until you reconnect and opt in.'
            : 'This visitor is anonymous, but browser storage could not be cleared. Clear this site’s session storage before using a shared tab.',
        !forgotten
    );
    const retiredRevision = visitor.revision;
    void progressCleanup.then((complete) => {
        if (
            !complete &&
            visitors[activeVisitor] === visitor &&
            visitor.revision === retiredRevision
        )
            status(
                'This visitor is anonymous, but remembered answers could not be fully cleared. Clear this tab’s session storage before sharing it.',
                true
            );
    });
});
nodeById('cancel').addEventListener('click', () => {
    // A dispatched child Delete may already have changed Portal membership.
    // Retire its exact presentation while the current request still owns it.
    const retiredChildDelete =
        request != null && pendingChildDeleteCancels.get(request.signal)?.();
    request?.abort();
    request = null;
    setBusy(false);
    if (retiredChildDelete) {
        render();
        status(
            'Request cancelled. Delete outcome is unknown. Reload to inspect fresh records.'
        );
        return;
    }
    if (visitors[activeVisitor].restorationError) {
        render();
        status(
            'Session restoration cancelled. No late response can authenticate this visitor.'
        );
        return;
    }
    status(
        'Request cancelled. A write may already have committed; reload and inspect before submitting again.'
    );
});
nodeById('disconnect').addEventListener('click', () => {
    recovery.scrubRetainedInput();
    let forgotten = true;
    const progressCleanup = Promise.all(
        Object.keys(visitors).map(forgetBrowserCreateProgress)
    );
    for (const visitor of Object.values(visitors)) {
        forgotten = forgetRememberedSessions(visitor) && forgotten;
        invalidate(visitor);
        visitor.remembered = null;
        visitor.client = null;
    }
    connection = null;
    render();
    status(
        forgotten
            ? 'Disconnected. Both visitor sessions have been cleared.'
            : 'Disconnected. Browser storage could not be cleared; clear this site’s session storage before using a shared tab.',
        !forgotten
    );
    setBusy(false);
    void progressCleanup.then((results) => {
        if (connection === null && results.some((complete) => !complete))
            status(
                'Disconnected. Remembered answers could not be fully cleared. Clear this tab’s session storage before sharing it.',
                true
            );
    });
});
setBusy(false);
document.defaultView?.addEventListener('pagehide', clearStayConfirmation);
document.defaultView?.addEventListener('pagehide', () => {
    closeDocumentGeneration++;
    clearCloseCompletion();
});
render();
