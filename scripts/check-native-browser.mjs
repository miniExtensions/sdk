import {
    prepareKanbanBrowserFixtures,
    checkKanbanBrowser,
} from './kanban-consumer-checks.mjs';
import { checkFormSubmitBrowser } from './form-submit-browser-checks.mjs';
import { checkFormRecordActionsBrowser } from './form-record-actions-browser-checks.mjs';
import {
    preparePortalGalleryBrowserFixtures,
    checkPortalGalleryBrowser,
} from './portal-gallery-browser-checks.mjs';
import { checkPortalGalleryPagingAppearance } from './portal-gallery-paging-appearance-checks.mjs';
import {
    prepareReadonlyPortalGridBrowserFixtures,
    checkReadonlyPortalGridBrowser,
    checkReadonlyPortalGridDateBrowser,
} from './readonly-portal-grid-browser-checks.mjs';
import {
    preparePrintableFormBrowserFixtures,
    checkPrintableFormBrowser,
} from './printable-form-browser-checks.mjs';
import { checkFormCaptchaBrowser } from './form-captcha-browser-checks.mjs';
import {
    prepareCSVExportBrowserFixtures,
    checkCSVExportBrowser,
} from './csv-export-consumer-checks.mjs';
import { checkControlledSelectBrowser } from './controlled-select-browser-checks.mjs';
import { checkControlledLookupBrowser } from './controlled-lookup-browser-checks.mjs';
import { checkComputedBrowser } from './computed-browser-checks.mjs';
import {
    checkExternalSyncSourceControlledBrowser,
    checkAiTextControlledBrowser,
} from './external-sync-source-controlled-browser-checks.mjs';
import { checkSignatureBrowser } from './signature-browser-checks.mjs';
import { checkCompleteDateBrowser } from './complete-date-browser-checks.mjs';
import { checkCalendarBrowser } from './calendar-browser-checks.mjs';
import { checkCreatedTimeControlledBrowser } from './created-time-controlled-browser-checks.mjs';
import { checkPortalPagingControlsBrowser } from './portal-paging-controls-browser-checks.mjs';
import { checkDocumentThumbnailBrowser } from './document-thumbnail-browser-checks.mjs';
import { checkRecordCommentsBrowser } from './complete-record-comments-browser-checks.mjs';
import { checkCompleteAddressBrowser } from './complete-address-browser-checks.mjs';
import { checkSingleLineTextBrowser } from './single-line-text-browser-checks.mjs';
import { checkFormTrackingBrowser } from './form-tracking-browser-checks.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { execPackageFileSync } from './package-manager-launch.mjs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import {
    mkdtempSync,
    mkdirSync,
    readFileSync,
    writeFileSync,
    rmSync,
    readdirSync,
    lstatSync,
    realpathSync,
    existsSync,
} from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { measureNativePhase } from './native-phase-timing.mjs';
import {
    checkAttachmentPresentationBrowser,
    cleanupAttachmentPresentation,
} from './attachment-presentation-browser-checks.mjs';
import { checkAttachmentUploadProgressBrowser } from './attachment-upload-progress-browser-checks.mjs';
import { checkMultipleAttachmentsHeldRemoveBrowser } from './multiple-attachments-held-remove-browser-checks.mjs';
import { checkAttachmentSliderNavigationBrowser } from './attachment-slider-navigation-browser-checks.mjs';
import { createReviewFixture } from './build-privacy-browser-proof.mjs';
import { addAttachmentReviewAnswers } from './attachment-review-recipe-checks.mjs';
import { portalRecipeFixtures as fixtures } from './portal-recipe-checks.mjs';
import { checkTextareaInputBrowser } from './browser-textarea-input-checks.mjs';
import { checkNumberInputMaskBrowser } from './browser-number-input-mask-checks.mjs';
import { checkRadioInputBrowser } from './browser-radio-input-checks.mjs';
import { checkCompleteRichTextBrowser } from './browser-complete-rich-text-checks.mjs';
import { checkCanonicalRichTextBrowser } from './canonical-rich-text-browser-checks.mjs';
import { checkCompleteLocalizedNumericBrowser } from './browser-complete-localized-numeric-checks.mjs';
import { checkUrlClearBrowser } from './url-clear-browser-checks.mjs';
import { checkThemeBrowser } from './theme-browser-checks.mjs';
import { checkCompleteDurationBrowser } from './complete-duration-browser-checks.mjs';
import { checkSearchGateBrowser } from './search-gate-browser-checks.mjs';
import { checkCompleteCalendlyBrowser } from './complete-calendly-browser-checks.mjs';
import { checkCompleteBarcodeBrowser } from './complete-barcode-browser-checks.mjs';
import { checkCompleteVerificationBrowser } from './complete-verification-browser-checks.mjs';
import { checkCompleteExtensionPasswordBrowser } from './complete-extension-password-browser-checks.mjs';
import { checkReadonlyPortalGridRichTextBrowser } from './readonly-portal-grid-rich-text-checks.mjs';
import { checkLoginExistingValuesBrowser } from './login-existing-values-browser-checks.mjs';
import { checkImageAnnotationBrowser } from './image-annotation-browser-checks.mjs';
import { checkPortalMapBrowser } from './portal-map-browser-checks.mjs';
import { checkReadonlyPortalListBrowser } from './readonly-portal-list-browser-checks.mjs';
import { checkPortalVisitorSortBrowser } from './portal-visitor-sort-browser-checks.mjs';
import { checkPortalSidePanelNavigationBrowser } from './child-navigation-browser-checks.mjs';
import {
    assertBrowserInputs,
    createArchiveMemberReader,
} from './package-checks.mjs';
import {
    completeReadOnlyTextBrowserSource,
    completeReadOnlyTextBrowserStyle,
    completeReadOnlyTextBrowserTargetPath,
    checkCompleteReadOnlyTextBrowser,
} from './complete-readonly-text-consumer-checks.mjs';
import {
    completeClearableInputBrowserSource,
    completeClearableInputBrowserStyle,
    checkCompleteClearableInputBrowser,
} from './complete-clearable-input-consumer-checks.mjs';
import {
    completeMultilineBrowserSource,
    completeMultilineBrowserStyle,
    completeMultilineInterSha256,
    checkCompleteMultilineBrowser,
    checkCompleteMultilineCounterBrowser,
} from './complete-multiline-consumer-checks.mjs';
import {
    prepareFieldPresentationBrowserFixtures,
    checkFieldPresentationBrowser,
} from './field-presentation-consumer-checks.mjs';
import {
    prepareFormGroupBrowserFixtures,
    checkFormGroupBrowser,
} from './form-group-consumer-checks.mjs';
import {
    prepareFormHeaderBrowserFixture,
    checkFormHeaderBrowser,
} from './form-header-browser-checks.mjs';
import {
    checkHTMLDescriptionBrowser,
    checkHTMLDescriptionEditorStyleCoexistence,
} from './html-description-consumer-checks.mjs';
import { prepareHTMLDescriptionNativeFixtures } from './html-description-native-fixture.mjs';
import {
    prepareCompletePortalChartFixtures,
    checkCompletePortalChartBrowser,
} from './complete-portal-chart-browser-checks.mjs';
import {
    prepareCompleteCollaboratorFixtures,
    checkCompleteCollaboratorBrowser,
    checkCompleteCollaboratorChevronBrowser,
} from './complete-collaborator-browser-checks.mjs';

// One public CDP interception owner. Playwright filechooser subscriptions have
// their own asynchronous enable/disable path and must not share this lease.
const createFileChooserOwner = async (
    page,
    evidence,
    timers = { setTimeout, clearTimeout },
    inputSelector = 'dialog[open] input[type=file]'
) => {
    assert.equal(page.listenerCount('filechooser'), 0);
    assert.equal(typeof inputSelector, 'string');
    assert(inputSelector.trim(), 'Current file input selector required');
    let session;
    let retired = false;
    let active;
    let failure;
    let disposal;
    let sequence = 0;
    evidence.inputSelector = inputSelector;
    evidence.events = [];
    evidence.cleanup = {};
    // Setup and each cleanup command have a separate 5s budget. Expiry does
    // not cancel a dispatched CDP command; its late result cannot revive us.
    const bounded = async (label, operation) => {
        let timer;
        const deadline = new Promise((_, reject) => {
            timer = timers.setTimeout(() => {
                retired = true;
                reject(new Error(`${label} timed out after 5000ms`));
            }, 5000);
        });
        try {
            return await Promise.race([
                Promise.resolve().then(operation),
                deadline,
            ]);
        } finally {
            timers.clearTimeout(timer);
        }
    };
    const fail = (error) => {
        failure ??= error;
        active?.reject?.(failure);
    };
    const onChooser = (event) => {
        if (retired) return;
        const ticket = active;
        evidence.events.push({
            activation: ticket?.sequence ?? null,
            phase: ticket?.phase ?? 'unarmed',
            ...event,
        });
        if (!ticket || ticket.phase !== 'activated' || ticket.received) {
            fail(new Error('Duplicate or unarmed CDP file chooser event'));
            return;
        }
        // Consume synchronously: a duplicate cannot start another acceptance.
        ticket.received = true;
        try {
            assert.deepEqual(
                {
                    frameId: event.frameId,
                    backendNodeId: event.backendNodeId,
                    mode: event.mode,
                },
                ticket.expected
            );
            ticket.resolve(event);
        } catch (error) {
            fail(error);
        }
    };
    const current = (ticket) => {
        assert(!retired && active === ticket, 'Chooser activation retired');
        if (failure) throw failure;
        assert.equal(page.listenerCount('filechooser'), 0);
    };
    const identity = async (input, wait) => {
        const { root } = await wait(session.send('DOM.getDocument'));
        const { nodeId } = await wait(
            session.send('DOM.querySelector', {
                nodeId: root.nodeId,
                selector: inputSelector,
            })
        );
        assert(nodeId, 'Current file input required');
        const { node } = await wait(
            session.send('DOM.describeNode', { nodeId })
        );
        const { frameTree } = await wait(session.send('Page.getFrameTree'));
        const actual = await wait(
            input.evaluate((element, selector) => {
                const matches =
                    element.ownerDocument.querySelectorAll(selector);
                return {
                    multiple: element.multiple,
                    current:
                        element.isConnected &&
                        element.tagName === 'INPUT' &&
                        element.type === 'file' &&
                        matches.length === 1 &&
                        matches[0] === element,
                };
            }, inputSelector)
        );
        assert(actual.current, 'File input identity changed');
        return {
            frameId: frameTree.frame.id,
            backendNodeId: node.backendNodeId,
            mode: actual.multiple ? 'selectMultiple' : 'selectSingle',
        };
    };
    const cleanupSession = async (target) => {
        const errors = [];
        // Remove the listener before awaiting disable. Even a held/rejected
        // disable cannot skip detach, which has its own bounded attempt.
        for (const [name, cleanup] of [
            ['listener', () => target.off('Page.fileChooserOpened', onChooser)],
            [
                'interception',
                () =>
                    target.send('Page.setInterceptFileChooserDialog', {
                        enabled: false,
                    }),
            ],
            ['session', () => target.detach()],
        ]) {
            try {
                await bounded(`Chooser cleanup ${name}`, cleanup);
                evidence.cleanup[name] = 'completed';
            } catch (error) {
                evidence.cleanup[name] = { error: error.message };
                errors.push(error);
            }
        }
        if (errors.length)
            throw new AggregateError(errors, 'Chooser cleanup failed');
    };
    const dispose = () => {
        if (disposal) return disposal;
        retired = true;
        if (active) {
            timers.clearTimeout(active.timer);
            active.reject?.(new Error('Chooser owner disposed'));
        }
        // Memoize before cleanup callbacks run, including reentrant disposal.
        disposal = Promise.resolve().then(() => {
            if (session) return cleanupSession(session);
        });
        return disposal;
    };
    try {
        await bounded('Chooser setup', async () => {
            const acquired = await page.context().newCDPSession(page);
            if (retired) {
                // Acquisition can complete after the setup deadline. It never
                // installs a listener or enables interception; clean it too.
                try {
                    await cleanupSession(acquired);
                } catch (error) {
                    evidence.lateSetupCleanup = { error: error.message };
                    throw error;
                }
                return;
            }
            session = acquired;
            session.on('Page.fileChooserOpened', onChooser);
            await session.send('Page.enable', {
                enableFileChooserOpenedEvent: true,
            });
            assert(!retired, 'Chooser setup retired');
        });
    } catch (error) {
        try {
            await dispose();
        } catch (cleanupError) {
            throw new AggregateError(
                [error, cleanupError],
                'Chooser setup and cleanup failed'
            );
        }
        throw error;
    }
    return {
        dispose,
        async choose(input, activate, files) {
            assert(!active && !retired, 'Only one chooser activation allowed');
            if (failure) throw failure;
            const ticket = { sequence: ++sequence, phase: 'preparing' };
            active = ticket;
            // One unchanged 30s deadline covers all activation awaits, not only
            // delivery after a possibly still-pending interception command.
            const deadline = new Promise((_, reject) => {
                ticket.reject = reject;
                ticket.timer = timers.setTimeout(() => {
                    if (active === ticket && !retired)
                        fail(
                            new Error(
                                'CDP file chooser timed out after 30000ms'
                            )
                        );
                }, 30000);
            });
            deadline.catch(() => {});
            const wait = async (operation) => {
                const result = await Promise.race([operation, deadline]);
                current(ticket);
                return result;
            };
            let primaryFailure;
            try {
                ticket.expected = await identity(input, wait);
                current(ticket);
                const received = new Promise((resolve) => {
                    ticket.resolve = resolve;
                });
                ticket.phase = 'enabling';
                await wait(
                    session.send('Page.setInterceptFileChooserDialog', {
                        enabled: true,
                    })
                );
                current(ticket);
                ticket.phase = 'activated';
                await wait(activate());
                await wait(received);
                current(ticket);
                ticket.phase = 'completing';
                assert.deepEqual(await identity(input, wait), ticket.expected);
                current(ticket);
                await wait(input.setInputFiles(files));
                current(ticket);
            } catch (caught) {
                primaryFailure = { error: caught };
            } finally {
                timers.clearTimeout(ticket.timer);
                ticket.phase = 'draining';
                ticket.reject?.(new Error('Chooser activation settled'));
                if (!retired) {
                    try {
                        await bounded('Chooser activation disable', () =>
                            session.send('Page.setInterceptFileChooserDialog', {
                                enabled: false,
                            })
                        );
                        // Same-session response fence drains earlier received
                        // callbacks while unarmed; it is not an activation ID.
                        await bounded('Chooser activation drain', () =>
                            session.send('Page.getFrameTree')
                        );
                    } catch (cleanupError) {
                        fail(cleanupError);
                        retired = true;
                        evidence.activationCleanup = {
                            error:
                                cleanupError instanceof Error
                                    ? cleanupError.message
                                    : 'Chooser activation cleanup failed',
                        };
                        primaryFailure = {
                            error:
                                primaryFailure === undefined
                                    ? cleanupError
                                    : new AggregateError(
                                          [primaryFailure.error, cleanupError],
                                          'Chooser activation cleanup failed'
                                      ),
                        };
                    }
                }
                if (active === ticket) active = undefined;
            }
            if (primaryFailure !== undefined) throw primaryFailure.error;
            if (failure) throw failure;
        },
    };
};

// Controlled helper ownership only; no browser or SDK behavior is simulated.
const checkFileChooserOwner = async () => {
    const deferred = () => {
        let resolve;
        const promise = new Promise((done) => {
            resolve = done;
        });
        return { promise, resolve };
    };
    const expected = {
        frameId: 'synthetic-frame',
        backendNodeId: 2,
        mode: 'selectMultiple',
    };
    const make = (onSend = () => {}) => {
        const listeners = new Set(),
            sent = [],
            completed = [];
        let detachCalls = 0;
        const session = {
            on: (event, listener) => {
                assert.equal(event, 'Page.fileChooserOpened');
                listeners.add(listener);
            },
            off: (event, listener) => {
                assert.equal(event, 'Page.fileChooserOpened');
                listeners.delete(listener);
            },
            detach: async () => {
                detachCalls++;
                await onSend('detach', {});
            },
            send: async (method, params = {}) => {
                sent.push({ method, ...params });
                await onSend(method, params);
                if (method === 'DOM.getDocument')
                    return { root: { nodeId: 1 } };
                if (method === 'DOM.querySelector') return { nodeId: 2 };
                if (method === 'DOM.describeNode')
                    return { node: { backendNodeId: 2 } };
                if (method === 'Page.getFrameTree')
                    return { frameTree: { frame: { id: expected.frameId } } };
                return {};
            },
        };
        const page = {
            listenerCount: () => 0,
            context: () => ({ newCDPSession: async () => session }),
        };
        const input = {
            evaluate: async () => ({ multiple: true, current: true }),
            setInputFiles: async (files) => completed.push(files),
        };
        const emit = (event = expected) =>
            [...listeners].forEach((listener) => listener(event));
        const cleaned = () => {
            assert.equal(listeners.size, 0);
            assert.equal(detachCalls, 1);
        };
        return {
            page,
            input,
            emit,
            listeners,
            sent,
            completed,
            cleaned,
            session,
        };
    };
    const groups = [];
    {
        const enabled = deferred(),
            release = deferred();
        let enables = 0,
            activations = 0;
        const f = make(async (method, params) => {
            if (
                method === 'Page.setInterceptFileChooserDialog' &&
                params.enabled &&
                ++enables === 1
            ) {
                enabled.resolve();
                await release.promise;
            }
        });
        const owner = await createFileChooserOwner(f.page, {});
        try {
            const first = owner.choose(
                f.input,
                async () => {
                    activations++;
                    f.emit();
                },
                ['first']
            );
            await enabled.promise;
            assert.equal(activations, 0);
            release.resolve();
            await first;
            await owner.choose(
                f.input,
                async () => {
                    activations++;
                    f.emit();
                },
                []
            );
            assert.equal(activations, 2);
            assert.deepEqual(f.completed, [['first'], []]);
        } finally {
            await owner.dispose();
        }
        f.cleaned();
        groups.push('held acknowledgment and two sequential activations');
    }
    {
        const f = make(),
            owner = await createFileChooserOwner(f.page, {});
        let successor = 0;
        try {
            await assert.rejects(
                owner.choose(
                    f.input,
                    async () => {
                        f.emit();
                        f.emit();
                    },
                    []
                ),
                /Duplicate or unarmed/
            );
            await assert.rejects(
                owner.choose(
                    f.input,
                    async () => {
                        successor++;
                    },
                    []
                ),
                /Duplicate or unarmed/
            );
            assert.equal(successor, 0);
            assert.deepEqual(f.completed, []);
        } finally {
            await owner.dispose();
        }
        f.cleaned();
        groups.push('duplicate event fails closed before successor');
    }
    {
        const enabled = deferred(),
            release = deferred();
        const f = make(async (method, params) => {
            if (
                method === 'Page.setInterceptFileChooserDialog' &&
                params.enabled
            ) {
                enabled.resolve();
                await release.promise;
            }
        });
        const owner = await createFileChooserOwner(f.page, {});
        const oldCallback = [...f.listeners][0];
        let activations = 0;
        const pending = owner
            .choose(
                f.input,
                async () => {
                    activations++;
                },
                []
            )
            .catch((error) => error);
        await enabled.promise;
        await owner.dispose();
        const fresh = make(),
            successor = await createFileChooserOwner(fresh.page, {});
        try {
            release.resolve();
            assert.match((await pending).message, /Chooser owner disposed/);
            assert.equal(activations, 0);
            assert.deepEqual(f.completed, []);
            await successor.choose(
                fresh.input,
                async () => {
                    oldCallback(expected);
                    fresh.emit();
                },
                []
            );
            assert.deepEqual(fresh.completed, [[]]);
        } finally {
            await successor.dispose();
        }
        f.cleaned();
        fresh.cleaned();
        groups.push('disposed delayed callback cannot settle another owner');
    }
    for (const phase of ['disable', 'drain']) {
        let inject = false;
        let f;
        f = make(async (method, params) => {
            if (
                inject &&
                f.completed.length === 1 &&
                ((phase === 'disable' &&
                    method === 'Page.setInterceptFileChooserDialog' &&
                    !params.enabled) ||
                    (phase === 'drain' && method === 'Page.getFrameTree'))
            ) {
                inject = false;
                f.emit();
            }
        });
        const owner = await createFileChooserOwner(f.page, {});
        let successor = 0;
        try {
            await assert.rejects(
                owner.choose(
                    f.input,
                    async () => {
                        f.emit();
                        inject = true;
                    },
                    []
                ),
                /Duplicate or unarmed/
            );
            await assert.rejects(
                owner.choose(
                    f.input,
                    async () => {
                        successor++;
                    },
                    []
                ),
                /Duplicate or unarmed/
            );
            assert.equal(successor, 0);
            assert.deepEqual(f.completed, [[]]);
        } finally {
            await owner.dispose();
        }
        f.cleaned();
        groups.push(`event during ${phase} blocks successor`);
    }
    {
        const f = make(async (method) => {
            if (method === 'Page.enable')
                throw Error('controlled setup failure');
        });
        await assert.rejects(
            createFileChooserOwner(f.page, {}),
            /controlled setup failure/
        );
        f.cleaned();
        assert(
            f.sent.some(
                (call) =>
                    call.method === 'Page.setInterceptFileChooserDialog' &&
                    call.enabled === false
            )
        );
        groups.push('setup failure cleans every acquired resource');
    }
    {
        const f = make(async (method) => {
            if (method === 'DOM.describeNode')
                throw Error('controlled identity failure');
        });
        const owner = await createFileChooserOwner(f.page, {});
        let activations = 0;
        try {
            await assert.rejects(
                owner.choose(
                    f.input,
                    async () => {
                        activations++;
                    },
                    []
                ),
                /controlled identity failure/
            );
        } finally {
            await owner.dispose();
        }
        assert.equal(activations, 0);
        assert.deepEqual(f.completed, []);
        f.cleaned();
        groups.push(
            'identity query failure settles activation and cleans owner'
        );
    }
    {
        const f = make(),
            owner = await createFileChooserOwner(f.page, {});
        try {
            await assert.rejects(
                owner.choose(
                    f.input,
                    async () => {
                        f.emit({ ...expected, backendNodeId: 99 });
                    },
                    []
                )
            );
            assert.deepEqual(f.completed, []);
        } finally {
            await owner.dispose();
        }
        f.cleaned();
        groups.push('wrong chooser identity never completes input');
    }
    {
        const f = make(async (method, params) => {
            if (
                method === 'Page.setInterceptFileChooserDialog' &&
                !params.enabled
            )
                throw Error('controlled disable failure');
            if (method === 'detach') throw Error('controlled detach failure');
        });
        const evidence = {},
            owner = await createFileChooserOwner(f.page, evidence);
        await assert.rejects(owner.dispose(), (error) => {
            assert(error instanceof AggregateError);
            assert.deepEqual(
                error.errors.map((item) => item.message),
                ['controlled disable failure', 'controlled detach failure']
            );
            return true;
        });
        f.cleaned();
        assert.equal(evidence.cleanup.listener, 'completed');
        assert.equal(
            evidence.cleanup.interception.error,
            'controlled disable failure'
        );
        assert.equal(
            evidence.cleanup.session.error,
            'controlled detach failure'
        );
        groups.push(
            'disable and detach failures surface without skipping listener cleanup'
        );
    }
    for (const heldPhase of ['identity', 'acknowledgment', 'activation']) {
        const held = deferred(),
            release = deferred(),
            finished = deferred();
        const scheduled = [],
            cleared = [];
        const timers = {
            setTimeout(callback, milliseconds) {
                const timer = { callback, milliseconds };
                scheduled.push(timer);
                return timer;
            },
            clearTimeout(timer) {
                cleared.push(timer);
            },
        };
        let activations = 0;
        const f = make(async (method, params) => {
            if (
                (heldPhase === 'identity' && method === 'DOM.getDocument') ||
                (heldPhase === 'acknowledgment' &&
                    method === 'Page.setInterceptFileChooserDialog' &&
                    params.enabled)
            ) {
                held.resolve();
                await release.promise;
                finished.resolve();
            }
        });
        const evidence = {},
            owner = await createFileChooserOwner(f.page, evidence, timers);
        let pending;
        try {
            pending = owner
                .choose(
                    f.input,
                    async () => {
                        activations++;
                        if (heldPhase === 'activation') {
                            held.resolve();
                            await release.promise;
                            f.emit();
                            finished.resolve();
                        } else f.emit();
                    },
                    []
                )
                .catch((error) => error);
            await held.promise;
            const activationTimers = scheduled.filter(
                (timer) => timer.milliseconds === 30000
            );
            assert.equal(activationTimers.length, 1);
            assert.equal(activationTimers[0].milliseconds, 30000);
            assert.equal(activations, heldPhase === 'activation' ? 1 : 0);
            activationTimers[0].callback();
            const error = await pending;
            assert.match(error.message, /timed out after 30000ms/);
            assert.deepEqual(f.completed, []);
            assert(cleared.includes(activationTimers[0]));
            let successor = 0;
            await assert.rejects(
                owner.choose(
                    f.input,
                    async () => {
                        successor++;
                    },
                    []
                ),
                /timed out after 30000ms/
            );
            assert.equal(successor, 0);
            assert.equal(
                scheduled.filter((timer) => timer.milliseconds === 30000)
                    .length,
                1
            );
            await owner.dispose();
            const eventCount = evidence.events.length;
            const enables = f.sent.filter(
                (call) =>
                    call.method === 'Page.setInterceptFileChooserDialog' &&
                    call.enabled
            ).length;
            release.resolve();
            await finished.promise;
            await Promise.resolve();
            assert.deepEqual(f.completed, []);
            assert.equal(evidence.events.length, eventCount);
            assert.equal(
                f.sent.filter(
                    (call) =>
                        call.method === 'Page.setInterceptFileChooserDialog' &&
                        call.enabled
                ).length,
                enables
            );
            assert.equal(activations, heldPhase === 'activation' ? 1 : 0);
        } finally {
            release.resolve();
            await owner.dispose();
            if (pending) await pending;
        }
        f.cleaned();
        groups.push(
            `exact 30000ms deadline rejects held ${heldPhase} without late continuation`
        );
    }
    const fakeClock = () => {
        const scheduled = [];
        return {
            scheduled,
            setTimeout(callback, milliseconds) {
                const timer = { callback, milliseconds, cleared: false };
                scheduled.push(timer);
                return timer;
            },
            clearTimeout(timer) {
                if (timer) timer.cleared = true;
            },
            expire(milliseconds) {
                const active = scheduled.filter((timer) => !timer.cleared);
                assert.equal(active.length, 1, 'Exactly one current deadline');
                assert.equal(active[0].milliseconds, milliseconds);
                active[0].callback();
            },
        };
    };
    const drainMicrotasks = async () => {
        for (let turn = 0; turn < 12; turn++) await Promise.resolve();
    };
    for (const heldPhase of [
        'setup-enable',
        'acquisition',
        'activation-disable',
        'activation-drain',
        'dispose-disable',
        'dispose-detach',
    ]) {
        const reached = deferred(),
            release = deferred(),
            lateCleanup = deferred();
        const clock = fakeClock(),
            evidence = {};
        let heldOnce = false,
            frameReads = 0;
        let f;
        f = make(async (method, params) => {
            if (method === 'Page.getFrameTree') frameReads++;
            const selected =
                (heldPhase === 'setup-enable' && method === 'Page.enable') ||
                (heldPhase === 'activation-disable' &&
                    method === 'Page.setInterceptFileChooserDialog' &&
                    !params.enabled &&
                    f.completed.length === 1) ||
                (heldPhase === 'activation-drain' &&
                    method === 'Page.getFrameTree' &&
                    frameReads === 3) ||
                (heldPhase === 'dispose-disable' &&
                    method === 'Page.setInterceptFileChooserDialog' &&
                    !params.enabled) ||
                (heldPhase === 'dispose-detach' && method === 'detach');
            if (selected && !heldOnce) {
                heldOnce = true;
                reached.resolve();
                await release.promise;
            }
            if (method === 'detach') lateCleanup.resolve();
        });
        if (heldPhase === 'acquisition')
            f.page.context = () => ({
                newCDPSession: async () => {
                    reached.resolve();
                    await release.promise;
                    return f.session;
                },
            });
        let owner, pending;
        try {
            if (heldPhase === 'setup-enable' || heldPhase === 'acquisition') {
                pending = createFileChooserOwner(f.page, evidence, clock).catch(
                    (error) => error
                );
            } else {
                owner = await createFileChooserOwner(f.page, evidence, clock);
                pending = (
                    heldPhase.startsWith('dispose-')
                        ? owner.dispose()
                        : owner.choose(f.input, async () => f.emit(), [])
                ).catch((error) => error);
            }
            await reached.promise;
            clock.expire(5000);
            const error = await pending;
            const expectedLabel =
                heldPhase === 'setup-enable' || heldPhase === 'acquisition'
                    ? 'Chooser setup'
                    : heldPhase === 'activation-disable'
                      ? 'Chooser activation disable'
                      : heldPhase === 'activation-drain'
                        ? 'Chooser activation drain'
                        : 'Chooser cleanup failed';
            assert.match(error.message, new RegExp(expectedLabel));
            if (heldPhase.startsWith('dispose-')) {
                assert(error instanceof AggregateError);
                assert.match(error.errors[0].message, /timed out after 5000ms/);
            } else assert.match(error.message, /timed out after 5000ms/);
            if (owner && heldPhase.startsWith('activation-')) {
                let successor = 0;
                await assert.rejects(
                    owner.choose(
                        f.input,
                        async () => {
                            successor++;
                        },
                        []
                    ),
                    /Only one chooser activation allowed/
                );
                assert.equal(successor, 0);
                await owner.dispose();
            }
            const completed = structuredClone(f.completed),
                events = evidence.events.length;
            const cleanup = JSON.stringify(evidence.cleanup);
            const enables = f.sent.filter(
                (call) =>
                    call.method === 'Page.setInterceptFileChooserDialog' &&
                    call.enabled
            ).length;
            release.resolve();
            if (heldPhase === 'acquisition') await lateCleanup.promise;
            await drainMicrotasks();
            assert.deepEqual(f.completed, completed);
            assert.equal(evidence.events.length, events);
            assert.equal(
                f.sent.filter(
                    (call) =>
                        call.method === 'Page.setInterceptFileChooserDialog' &&
                        call.enabled
                ).length,
                enables
            );
            if (heldPhase !== 'acquisition')
                assert.equal(
                    JSON.stringify(evidence.cleanup),
                    cleanup,
                    'Late completion preserves recorded cleanup outcome'
                );
            if (heldPhase === 'acquisition') {
                assert.equal(
                    f.sent.some((call) => call.method === 'Page.enable'),
                    false
                );
                assert.deepEqual(evidence.cleanup, {
                    listener: 'completed',
                    interception: 'completed',
                    session: 'completed',
                });
            }
            f.cleaned();
        } finally {
            release.resolve();
            if (owner) await owner.dispose().catch(() => {});
            if (pending) await pending;
        }
        groups.push(
            `exact 5000ms bound for held ${heldPhase} and late completion`
        );
    }
    {
        const clock = fakeClock(),
            evidence = {},
            reached = deferred(),
            release = deferred();
        const f = make(async (method, params) => {
            if (method === 'Page.enable')
                throw Error('controlled setup primary failure');
            if (
                method === 'Page.setInterceptFileChooserDialog' &&
                !params.enabled
            ) {
                reached.resolve();
                await release.promise;
            }
        });
        const pending = createFileChooserOwner(f.page, evidence, clock).catch(
            (error) => error
        );
        try {
            await reached.promise;
            clock.expire(5000);
            const error = await pending;
            assert(error instanceof AggregateError);
            assert.equal(
                error.errors[0].message,
                'controlled setup primary failure'
            );
            assert(error.errors[1] instanceof AggregateError);
            assert.match(
                error.errors[1].errors[0].message,
                /cleanup interception timed out after 5000ms/
            );
            f.cleaned();
            const cleanup = JSON.stringify(evidence.cleanup);
            release.resolve();
            await drainMicrotasks();
            assert.equal(JSON.stringify(evidence.cleanup), cleanup);
        } finally {
            release.resolve();
            await pending;
        }
        groups.push('setup primary error and cleanup timeout both surface');
    }
    {
        let owner, reentrant;
        const f = make();
        const off = f.session.off;
        f.session.off = (event, listener) => {
            reentrant = owner.dispose();
            off(event, listener);
        };
        owner = await createFileChooserOwner(f.page, {});
        const first = owner.dispose();
        await first;
        assert.equal(reentrant, first);
        assert.equal(owner.dispose(), first);
        f.cleaned();
        groups.push('synchronous cleanup reentry returns memoized disposal');
    }
    // Execute the actual page-evaluation callback against a tiny owned document;
    // a stub that always reports current would miss selector-adapter mistakes.
    const standalone = (onSend) => {
        const f = make(onSend);
        const selector = 'input[type=file]';
        const target = {
            nodeId: 2,
            tagName: 'INPUT',
            type: 'file',
            multiple: true,
            isConnected: true,
        };
        const decoy = { ...target, nodeId: 3 };
        let matches = [target];
        const queried = [];
        const document = {
            querySelectorAll(value) {
                queried.push(value);
                return value === selector ? matches : [decoy];
            },
        };
        target.ownerDocument = decoy.ownerDocument = document;
        f.input.evaluate = async (evaluate, value) => evaluate(target, value);
        const send = f.session.send;
        f.session.send = async (method, params = {}) => {
            const result = await send(method, params);
            if (method === 'DOM.querySelector')
                return {
                    nodeId:
                        document.querySelectorAll(params.selector)[0]?.nodeId ??
                        0,
                };
            if (method === 'DOM.describeNode')
                return { node: { backendNodeId: params.nodeId } };
            return result;
        };
        return {
            ...f,
            selector,
            target,
            decoy,
            queried,
            replace(nextMatches) {
                matches = nextMatches;
            },
        };
    };
    {
        const enabled = deferred(),
            release = deferred();
        let activations = 0;
        const f = standalone(async (method, params) => {
            if (
                method === 'Page.setInterceptFileChooserDialog' &&
                params.enabled
            ) {
                enabled.resolve();
                await release.promise;
            }
        });
        const owner = await createFileChooserOwner(
            f.page,
            {},
            undefined,
            f.selector
        );
        try {
            const pending = owner.choose(
                f.input,
                async () => {
                    activations++;
                    f.emit();
                },
                ['standalone']
            );
            await enabled.promise;
            assert.equal(activations, 0);
            assert.deepEqual(f.completed, []);
            release.resolve();
            await pending;
            assert.equal(activations, 1);
            assert.deepEqual(f.completed, [['standalone']]);
            assert(f.queried.length >= 2);
            assert(f.queried.every((value) => value === f.selector));
        } finally {
            release.resolve();
            await owner.dispose();
        }
        f.cleaned();
        groups.push(
            'standalone selector executes current-input checks and awaits acknowledgment'
        );
    }
    for (const scenario of [
        'missing',
        'decoy',
        'duplicate',
        'wrong-type',
        'disconnected',
    ]) {
        const f = standalone();
        if (scenario === 'missing') f.replace([]);
        if (scenario === 'decoy') f.replace([f.decoy]);
        if (scenario === 'duplicate') f.replace([f.target, f.decoy]);
        if (scenario === 'wrong-type') f.target.type = 'text';
        if (scenario === 'disconnected') f.target.isConnected = false;
        let activations = 0;
        const owner = await createFileChooserOwner(
            f.page,
            {},
            undefined,
            f.selector
        );
        try {
            await assert.rejects(
                owner.choose(
                    f.input,
                    async () => {
                        activations++;
                        f.emit();
                    },
                    ['refused']
                )
            );
            assert.equal(activations, 0);
            assert.deepEqual(f.completed, []);
            assert.equal(
                f.sent.some(
                    ({ method, enabled }) =>
                        method === 'Page.setInterceptFileChooserDialog' &&
                        enabled
                ),
                false
            );
        } finally {
            await owner.dispose();
        }
        f.cleaned();
        groups.push(
            `standalone selector refuses ${scenario} input before activation`
        );
    }
    for (const scenario of ['replacement', 'ambiguity']) {
        const f = standalone();
        let activations = 0;
        const owner = await createFileChooserOwner(
            f.page,
            {},
            undefined,
            f.selector
        );
        try {
            await assert.rejects(
                owner.choose(
                    f.input,
                    async () => {
                        activations++;
                        f.emit();
                        if (scenario === 'replacement') {
                            f.target.isConnected = false;
                            f.replace([f.decoy]);
                        } else f.replace([f.target, f.decoy]);
                    },
                    ['refused']
                )
            );
            assert.equal(activations, 1);
            assert.deepEqual(f.completed, []);
        } finally {
            await owner.dispose();
        }
        f.cleaned();
        groups.push(
            `standalone selector refuses post-event ${scenario} before completion`
        );
    }
    {
        const primaryError = new Error('controlled primary failure');
        const primaryFailure = { error: primaryError };
        const ownerError = new AggregateError([
            new Error('controlled owner cleanup'),
        ]);
        const traceError = new Error('controlled trace cleanup');
        const contextError = new Error('controlled context cleanup');
        const calls = [],
            boundedCalls = [],
            evidence = { cleanup: {} };
        const result = await cleanupAttachmentPresentation({
            evidence,
            primaryFailure,
            bounded: async (label, operation) => {
                boundedCalls.push(label);
                return operation();
            },
            steps: [
                [
                    'chooserOwner',
                    true,
                    async () => {
                        calls.push('owner');
                        throw ownerError;
                    },
                    true,
                ],
                [
                    'activationTrace',
                    true,
                    async () => {
                        calls.push('trace');
                        throw traceError;
                    },
                    false,
                ],
                [
                    'context',
                    true,
                    async () => {
                        calls.push('context');
                        throw contextError;
                    },
                    false,
                ],
                [
                    'server',
                    true,
                    async () => {
                        calls.push('server');
                    },
                    false,
                ],
                [
                    'unacquired',
                    false,
                    async () => {
                        assert.fail('Unacquired resource cleaned');
                    },
                    false,
                ],
            ],
        });
        assert(result.error instanceof AggregateError);
        assert.deepEqual(result.error.errors, [
            primaryError,
            ownerError,
            traceError,
            contextError,
        ]);
        assert.equal(result.error.errors[0], primaryError);
        assert.equal(result.error.errors[1], ownerError);
        assert.equal(result.error.errors[2], traceError);
        assert.equal(result.error.errors[3], contextError);
        assert.deepEqual(calls, ['owner', 'trace', 'context', 'server']);
        assert.deepEqual(boundedCalls, [
            'Attachment cleanup activationTrace',
            'Attachment cleanup context',
            'Attachment cleanup server',
        ]);
        assert.deepEqual(evidence, {
            status: 'failed',
            cleanup: {
                chooserOwner: { status: 'failed' },
                activationTrace: { status: 'failed' },
                context: { status: 'failed' },
                server: 'completed',
                unacquired: 'not-acquired',
            },
        });
        assert.equal(
            await cleanupAttachmentPresentation({
                evidence: { cleanup: {} },
                primaryFailure,
                bounded: async (_label, operation) => operation(),
                steps: [['server', true, async () => {}, false]],
            }),
            primaryFailure
        );
        assert.equal(
            await cleanupAttachmentPresentation({
                evidence: { cleanup: {} },
                bounded: async (_label, operation) => operation(),
                steps: [['server', true, async () => {}, false]],
            }),
            undefined
        );
        const cleanupOnly = await cleanupAttachmentPresentation({
            evidence: { cleanup: {} },
            bounded: async (_label, operation) => operation(),
            steps: [
                [
                    'server',
                    true,
                    async () => {
                        throw contextError;
                    },
                    false,
                ],
            ],
        });
        assert(cleanupOnly.error instanceof AggregateError);
        assert.equal(cleanupOnly.error.errors.length, 1);
        assert.equal(cleanupOnly.error.errors[0], contextError);
        groups.push(
            'presentation cleanup attempts every resource and preserves primary/cleanup causes'
        );
    }
    for (const [name, error] of [
        ['zero', 0],
        ['null', null],
        ['undefined', undefined],
        ['false', false],
        ['empty string', ''],
    ]) {
        const primaryFailure = { error };
        const cleanupError = new Error('controlled cleanup failure');
        const bounded = async (_label, operation) => operation();
        const preserved = await cleanupAttachmentPresentation({
            evidence: { cleanup: {} },
            primaryFailure,
            bounded,
            steps: [['server', true, async () => {}, false]],
        });
        assert.equal(preserved, primaryFailure);
        assert.equal(preserved.error, error);
        const aggregated = await cleanupAttachmentPresentation({
            evidence: { cleanup: {} },
            primaryFailure,
            bounded,
            steps: [
                [
                    'server',
                    true,
                    async () => {
                        throw cleanupError;
                    },
                    false,
                ],
            ],
        });
        assert(aggregated.error instanceof AggregateError);
        assert.equal(aggregated.error.errors.length, 2);
        assert.equal(aggregated.error.errors[0], error);
        assert.equal(aggregated.error.errors[1], cleanupError);
        groups.push(`presentation cleanup preserves ${name} primary rejection`);
    }
    for (const [name, primaryError] of [
        ['zero', 0],
        ['null', null],
        ['undefined', undefined],
        ['false', false],
        ['empty string', ''],
    ]) {
        for (const cleanupFails of [false, true]) {
            const cleanupError = new Error('controlled activation cleanup');
            const evidence = {};
            let disableCalls = 0,
                activations = 0;
            const f = make(async (method, params) => {
                if (
                    method === 'Page.setInterceptFileChooserDialog' &&
                    !params.enabled &&
                    ++disableCalls === 1 &&
                    cleanupFails
                )
                    throw cleanupError;
            });
            const owner = await createFileChooserOwner(f.page, evidence);
            try {
                const result = await owner
                    .choose(
                        f.input,
                        async () => {
                            activations++;
                            f.emit();
                            throw primaryError;
                        },
                        ['never-assigned']
                    )
                    .then(
                        () => ({ rejected: false }),
                        (error) => ({ rejected: true, error })
                    );
                assert.equal(result.rejected, true);
                if (cleanupFails) {
                    assert(result.error instanceof AggregateError);
                    assert.equal(result.error.errors.length, 2);
                    assert.equal(result.error.errors[0], primaryError);
                    assert.equal(result.error.errors[1], cleanupError);
                } else assert.equal(result.error, primaryError);
                assert.equal(activations, 1);
                assert.equal(evidence.events.length, 1);
                assert.equal(evidence.events[0].phase, 'activated');
                assert.equal(
                    evidence.events[0].backendNodeId,
                    expected.backendNodeId
                );
                assert.deepEqual(f.completed, []);
            } finally {
                await owner.dispose();
            }
            f.cleaned();
            assert.deepEqual(evidence.cleanup, {
                listener: 'completed',
                interception: 'completed',
                session: 'completed',
            });
        }
        groups.push(
            `chooser owner preserves ${name} activation rejection and cleanup causes`
        );
    }
    return {
        checks: groups.length,
        groups,
        limits: 'Controlled public-surface ownership checks; chooser events have no browser activation ID.',
    };
};
if (process.argv.includes('--check-file-chooser-owner')) {
    console.log(JSON.stringify(await checkFileChooserOwner(), null, 2));
    process.exit(0);
}

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const regular = (path) => {
    assert(lstatSync(path).isFile() && realpathSync(path) === resolve(path));
    return readFileSync(path);
};
const nativeReactVersion = process.env.SDK_NATIVE_REACT_VERSION ?? '19.2.0';
assert(
    ['18.3.1', '19.2.0'].includes(nativeReactVersion),
    'Unsupported native React matrix version'
);
const timePhase = (phase, format, operation) =>
    measureNativePhase({ react: nativeReactVersion, format, phase }, operation);
const packageDirectory = resolve(process.env.SDK_NATIVE_PACKAGE_DIR ?? '');
const proofDirectory = resolve(process.env.SDK_NATIVE_PROOF_DIR ?? '');
const output = resolve(process.env.SDK_NATIVE_RESULT_DIR ?? '');
assert(
    process.env.SDK_NATIVE_PACKAGE_DIR &&
        process.env.SDK_NATIVE_PROOF_DIR &&
        process.env.SDK_NATIVE_RESULT_DIR,
    'Explicit artifact/result directories required'
);
assert(!existsSync(output), 'Refuse existing result directory');
mkdirSync(output, { recursive: true });
try {
    const receipt = JSON.parse(
        regular(join(packageDirectory, 'artifact-receipt.json'))
    );
    const manifestBytes = regular(join(proofDirectory, 'manifest.json'));
    const manifest = JSON.parse(manifestBytes);
    const tgzs = readdirSync(packageDirectory).filter((name) =>
        name.endsWith('.tgz')
    );
    assert.equal(tgzs.length, 1);
    const archive = join(packageDirectory, tgzs[0]);
    assert.equal(hash(regular(archive)), manifest.package.sha256);
    const readArchiveMember = createArchiveMemberReader({
        archivePath: archive,
        expectedSha256: manifest.package.sha256,
    });
    const preparationStarted = performance.now();
    assert.deepEqual(receipt.source, manifest.source);
    const allowed = new Map();
    for (const entry of manifest.outputs) {
        assert(
            !entry.path.startsWith('/') && !entry.path.split('/').includes('..')
        );
        const bytes = regular(join(proofDirectory, entry.path));
        assert.equal(bytes.length, entry.bytes);
        assert.equal(hash(bytes), entry.sha256);
        allowed.set('/' + entry.path, bytes);
    }
    let temporary;
    const results = [];
    const network = [];
    let browser;
    let server;
    const report = {
        schemaVersion: 1,
        source: manifest.source,
        ci: manifest.ci,
        package: manifest.package,
        fixtureManifestSha256: hash(manifestBytes),
        harnessSha256: hash(regular('scripts/check-native-browser.mjs')),
        hostSha256: hash(regular('scripts/native-browser-fixture.mjs')),
        node: process.version,
        playwright: JSON.parse(
            regular(realpathSync('node_modules/playwright/package.json'))
        ).version,
        command: 'pnpm check:browser',
        fixtureSources: [
            'scripts/build-privacy-browser-proof.mjs',
            'scripts/attachment-review-recipe-checks.mjs',
            'scripts/attachment-presentation-browser-checks.mjs',
            'scripts/attachment-upload-progress-browser-checks.mjs',
            'scripts/attachment-slider-navigation-browser-checks.mjs',
            'scripts/multiple-attachments-consumer-checks.mjs',
            'scripts/multiple-attachments-held-remove-browser-checks.mjs',
            'scripts/multiple-attachments-held-remove-fixture.mjs',
            'scripts/portal-recipe-checks.mjs',
            'scripts/child-navigation-browser-checks.mjs',
            'scripts/browser-number-input-mask-checks.mjs',
            'scripts/browser-textarea-input-checks.mjs',
            'scripts/browser-complete-rich-text-checks.mjs',
            'scripts/browser-complete-localized-numeric-checks.mjs',
            'scripts/url-clear-browser-checks.mjs',
            'scripts/native-rating-fixture.css',
            'scripts/complete-readonly-text-consumer-checks.mjs',
            'scripts/complete-clearable-input-consumer-checks.mjs',
            'scripts/complete-multiline-consumer-checks.mjs',
            'scripts/field-presentation-consumer-checks.mjs',
            'scripts/printable-form-browser-checks.mjs',
            'scripts/portal-gallery-browser-checks.mjs',
            'scripts/readonly-portal-grid-browser-checks.mjs',
            'scripts/readonly-portal-list-browser-checks.mjs',
            'scripts/readonly-portal-list-fixture.mjs',
            'scripts/form-group-consumer-checks.mjs',
            'scripts/form-header-browser-checks.mjs',
            'scripts/controlled-lookup-consumer-checks.mjs',
            'scripts/controlled-lookup-browser-checks.mjs',
            'scripts/form-captcha-consumer-checks.mjs',
            'scripts/form-captcha-browser-checks.mjs',
            'scripts/csv-export-consumer-checks.mjs',
            'scripts/kanban-consumer-checks.mjs',
            'scripts/html-description-consumer-checks.mjs',
            'scripts/html-description-native-fixture.mjs',
            'scripts/complete-portal-chart-browser-checks.mjs',
            'scripts/signature-browser-checks.mjs',
            'scripts/complete-date-browser-checks.mjs',
            'scripts/calendar-browser-checks.mjs',
            'scripts/portal-map-browser-checks.mjs',
            'scripts/portal-map-browser-fixture.mjs',
            'scripts/portal-map-colocation-touch-checks.mjs',
            'scripts/portal-map-google-browser-boundary.mjs',
            'scripts/calendar-complete-style-assets.mjs',
            'scripts/created-time-controlled-browser-checks.mjs',
            'scripts/external-sync-source-controlled-browser-checks.mjs',
            'scripts/complete-record-comments-browser-checks.mjs',
            'scripts/portal-paging-controls-browser-checks.mjs',
            'scripts/portal-paging-controls-fixture.mjs',
        ].map((path) => ({ path, sha256: hash(regular(path)) })),
        channel: 'chrome',
        chromiumSandbox: true,
        results,
        network,
        cleanup: {},
        limits: [
            'Native Chromium with synthetic local responses only; no live auth/backend/persistence.',
            'File chooser interception/empty completion and browser-supplied events are not OS picker Cancel/Escape or focus certification.',
            'Default/off and remembered session cases use only fake opaque credentials.',
            'Representative bounded scenarios; not all manual-kit routes or full parity.',
        ],
    };
    try {
        report.fileChooserOwnerRegressions = await checkFileChooserOwner();
        temporary = mkdtempSync(join(tmpdir(), 'sdk-native-consumer-'));
        writeFileSync(
            join(temporary, 'package.json'),
            JSON.stringify({
                private: true,
                type: 'module',
                dependencies: {
                    '@miniextensions/sdk': `file:${archive}`,
                    react: nativeReactVersion,
                    'react-dom': nativeReactVersion,
                    '@types/react': '18.3.12',
                    '@types/react-dom': '18.3.1',
                },
            })
        );
        execPackageFileSync(
            'npm',
            [
                'install',
                '--ignore-scripts',
                '--strict-peer-deps',
                '--no-audit',
                '--no-fund',
                '--cache',
                join(temporary, 'npm-cache'),
            ],
            { cwd: temporary, stdio: 'pipe' }
        );
        report.reactVersion = JSON.parse(
            readFileSync(
                join(temporary, 'node_modules/react/package.json'),
                'utf8'
            )
        ).version;
        assert.equal(report.reactVersion, nativeReactVersion);
        const form = createReviewFixture('review-answers').page();
        addAttachmentReviewAnswers(form);
        // Reuse complete public verification envelopes; no new schema/operator authority.
        const authFixture = await import(
            'file://' + join(proofDirectory, 'fixture.js')
        );
        const auth = authFixture.createPrivacyFixture('password').loginPage();
        const portal = fixtures.makePortal();
        const data = {
            form,
            auth,
            portal,
            oldPage: fixtures.page(
                [fixtures.record('rec_old', 'Old result', 1)],
                'old_offset'
            ),
            newPage: fixtures.page([
                fixtures.record('rec_new', 'New result', 2),
            ]),
            criteria: {
                selectedCustomViewId: 'view_example',
                sortFieldsByEndUser: null,
                supportsEndUserSortCleanup: true,
                filtersByEndUser: null,
                supportsEndUserFilterCleanup: true,
                searchParamsMap: {},
                searchTerm: null,
            },
        };
        const entry = join(temporary, 'native-browser-fixture.mjs');
        writeFileSync(entry, regular('scripts/native-browser-fixture.mjs'));
        const globals = join(temporary, 'native-fixture-globals.d.ts');
        writeFileSync(
            globals,
            `declare const __FIXTURES__: {
            form: import('@miniextensions/sdk').FormLoadedResult;
            auth: import('@miniextensions/sdk').LoginPageResult;
            portal: import('@miniextensions/sdk').PortalLoadedResult;
            oldPage: import('@miniextensions/sdk').ListPortalLinkedRecordsResult;
            newPage: import('@miniextensions/sdk').ListPortalLinkedRecordsResult;
            criteria: import('@miniextensions/sdk/portals').PortalCollectionCriteria;
        };
        interface Window { __nativeProbe: { snapshot(): any }; }
`
        );
        const compiler = realpathSync('node_modules/typescript/bin/tsc');
        const checkFixture = (path) =>
            execFileSync(
                process.execPath,
                [
                    compiler,
                    '--allowJs',
                    '--checkJs',
                    '--noEmit',
                    '--skipLibCheck',
                    '--module',
                    'NodeNext',
                    '--moduleResolution',
                    'NodeNext',
                    '--target',
                    'ES2022',
                    path,
                    globals,
                ],
                { cwd: temporary, stdio: 'pipe' }
            );
        checkFixture(entry);
        const malformedEntry = join(
            temporary,
            'native-browser-fixture-missing-scope.mjs'
        );
        const source = regular(entry).toString();
        const scopeLine = '        getScope: () => ({ ...scope }),\n';
        assert.equal(
            source.split(scopeLine).length,
            2,
            'Exactly one Portal scope insertion expected'
        );
        writeFileSync(malformedEntry, source.replace(scopeLine, ''));
        let rejectedScope = false;
        try {
            checkFixture(malformedEntry);
        } catch (error) {
            rejectedScope = String(error.stdout).includes(
                "Property 'getScope' is missing"
            );
        }
        assert(
            rejectedScope,
            'Installed declaration check must reject missing Portal getScope'
        );
        report.fixtureDeclarationCheck = {
            status: 'passed',
            compilerVersion: JSON.parse(
                regular(realpathSync('node_modules/typescript/package.json'))
            ).version,
            compilerEntrySha256: hash(regular(compiler)),
            missingScopeRegression: 'rejected',
            globalsSha256: hash(regular(globals)),
        };
        console.log('Installed native fixture declaration check: passed');
        const bundled = await build({
            absWorkingDir: temporary,
            entryPoints: [entry],
            bundle: true,
            platform: 'browser',
            format: 'esm',
            target: 'es2022',
            outfile: join(temporary, 'native.js'),
            write: false,
            metafile: true,
            legalComments: 'none',
            define: {
                __FIXTURES__: JSON.stringify(data),
                'process.env.NODE_ENV': '"production"',
            },
        });
        const installed = realpathSync(
            join(temporary, 'node_modules/@miniextensions/sdk')
        );
        report.fixtureDataSha256 = hash(JSON.stringify(data));
        report.bundleInputs = [];
        for (const name of Object.keys(bundled.metafile.inputs)) {
            if (name === '<define:__FIXTURES__>') {
                report.bundleInputs.push({
                    path: name,
                    virtual: true,
                    sha256: report.fixtureDataSha256,
                });
                continue;
            }
            const path = realpathSync(resolve(temporary, name));
            assert(
                path.startsWith(temporary + '/'),
                'No source aliases or workspace dependency allowed'
            );
            const bytes = regular(path);
            const item = {
                path: relative(temporary, path),
                sha256: hash(bytes),
                bytes: bytes.length,
            };
            if (path.startsWith(installed + '/')) {
                const member =
                    'package/' +
                    relative(installed, path).replaceAll('\\', '/');
                const original = readArchiveMember(member);
                assert.deepEqual(
                    bytes,
                    original,
                    'Installed SDK input differs from original TGZ'
                );
                item.archiveMember = member;
            }
            report.bundleInputs.push(item);
        }
        const code = bundled.outputFiles[0].contents;
        report.bundleSha256 = hash(code);
        allowed.set('/native.js', code);
        allowed.set(
            '/native-rating.css',
            Buffer.concat([
                regular('scripts/native-rating-fixture.css'),
                regular(join(installed, 'dist/esm/react/rating.css')),
            ])
        );
        const html = Buffer.from(
            `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>Native synthetic SDK consumer</title><link rel="stylesheet" href="/native-rating.css"></head><body><main></main><script type="module" src="/native.js"></script></body></html>`
        );
        allowed.set('/native.html', html);
        const readOnlyTextEntry = join(temporary, 'complete-readonly-text.mjs');
        writeFileSync(readOnlyTextEntry, completeReadOnlyTextBrowserSource);
        const readOnlyTextBundle = await build({
            absWorkingDir: temporary,
            entryPoints: [readOnlyTextEntry],
            bundle: true,
            platform: 'browser',
            format: 'esm',
            target: 'es2022',
            outfile: join(temporary, 'complete-readonly-text.js'),
            write: false,
            metafile: true,
            legalComments: 'none',
            define: { 'process.env.NODE_ENV': '"production"' },
        });
        await assertBrowserInputs(readOnlyTextBundle.metafile, temporary);
        const readOnlyTextInputs = Object.keys(
            readOnlyTextBundle.metafile.inputs
        );
        assert(
            readOnlyTextInputs.some((name) =>
                name.endsWith('/react/CompleteReadOnlyTextField.js')
            )
        );
        const readOnlyTextProofInputs = [];
        for (const name of readOnlyTextInputs) {
            const path = realpathSync(resolve(temporary, name));
            const bytes = regular(path);
            const item = {
                path: relative(temporary, path),
                sha256: hash(bytes),
                bytes: bytes.length,
            };
            if (path.startsWith(installed + '/')) {
                const member =
                    'package/' +
                    relative(installed, path).replaceAll('\\', '/');
                assert.deepEqual(bytes, readArchiveMember(member));
                item.archiveMember = member;
            }
            readOnlyTextProofInputs.push(item);
        }
        const consumerRequire = createRequire(join(temporary, 'package.json'));
        const readOnlyTextCssPath = realpathSync(
            consumerRequire.resolve(
                '@miniextensions/sdk/react/complete-readonly-text.css'
            )
        );
        assert(readOnlyTextCssPath.startsWith(installed + '/'));
        const readOnlyTextCss = regular(readOnlyTextCssPath);
        const readOnlyTextCssMember =
            'package/' +
            relative(installed, readOnlyTextCssPath).replaceAll('\\', '/');
        assert.deepEqual(
            readOnlyTextCss,
            readArchiveMember(readOnlyTextCssMember)
        );
        const readOnlyTextCode = readOnlyTextBundle.outputFiles[0].contents;
        report.completeReadOnlyText = {
            sourceSha256: hash(completeReadOnlyTextBrowserSource),
            fixtureCssSha256: hash(completeReadOnlyTextBrowserStyle),
            packagedCssSha256: hash(readOnlyTextCss),
            packagedCssMember: readOnlyTextCssMember,
            bundleSha256: hash(readOnlyTextCode),
            bundleInputs: readOnlyTextProofInputs,
        };
        allowed.set('/complete-readonly-text.js', readOnlyTextCode);
        allowed.set('/complete-readonly-text.css', readOnlyTextCss);
        allowed.set(
            '/complete-readonly-text-fixture.css',
            Buffer.from(completeReadOnlyTextBrowserStyle)
        );
        allowed.set(
            '/complete-readonly-text.html',
            Buffer.from(
                `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>Standalone complete readonly text</title><link rel="stylesheet" href="/complete-readonly-text.css"><link rel="stylesheet" href="/complete-readonly-text-fixture.css"></head><body><div id="root"></div><script type="module" src="/complete-readonly-text.js"></script></body></html>`
            )
        );
        const clearableInputEntry = join(
            temporary,
            'complete-clearable-input.mjs'
        );
        writeFileSync(clearableInputEntry, completeClearableInputBrowserSource);
        const clearableInputBundle = await build({
            absWorkingDir: temporary,
            entryPoints: [clearableInputEntry],
            bundle: true,
            platform: 'browser',
            format: 'esm',
            target: 'es2022',
            outfile: join(temporary, 'complete-clearable-input.js'),
            write: false,
            metafile: true,
            legalComments: 'none',
            define: { 'process.env.NODE_ENV': '"production"' },
        });
        await assertBrowserInputs(clearableInputBundle.metafile, temporary);
        const clearableInputInputs = Object.keys(
            clearableInputBundle.metafile.inputs
        );
        assert(
            clearableInputInputs.some((name) =>
                name.endsWith('/react/CompleteClearableTextInput.js')
            )
        );
        const clearableInputProofInputs = [];
        for (const name of clearableInputInputs) {
            const path = realpathSync(resolve(temporary, name));
            const bytes = regular(path);
            const item = {
                path: relative(temporary, path),
                sha256: hash(bytes),
                bytes: bytes.length,
            };
            if (path.startsWith(installed + '/')) {
                const member =
                    'package/' +
                    relative(installed, path).replaceAll('\\', '/');
                assert.deepEqual(bytes, readArchiveMember(member));
                item.archiveMember = member;
            }
            clearableInputProofInputs.push(item);
        }
        const clearableConsumerRequire = createRequire(
            join(temporary, 'package.json')
        );
        const clearableInputCssPath = realpathSync(
            clearableConsumerRequire.resolve(
                '@miniextensions/sdk/react/complete-clearable-text-input.css'
            )
        );
        assert(clearableInputCssPath.startsWith(installed + '/'));
        const clearableInputCss = regular(clearableInputCssPath);
        const clearableInputCssMember =
            'package/' +
            relative(installed, clearableInputCssPath).replaceAll('\\', '/');
        assert.deepEqual(
            clearableInputCss,
            readArchiveMember(clearableInputCssMember)
        );
        const clearableInputCode = clearableInputBundle.outputFiles[0].contents;
        report.completeClearableInput = {
            sourceSha256: hash(completeClearableInputBrowserSource),
            fixtureCssSha256: hash(completeClearableInputBrowserStyle),
            packagedCssSha256: hash(clearableInputCss),
            packagedCssMember: clearableInputCssMember,
            bundleSha256: hash(clearableInputCode),
            bundleInputs: clearableInputProofInputs,
        };
        allowed.set('/complete-clearable-input.js', clearableInputCode);
        allowed.set('/complete-clearable-input.css', clearableInputCss);
        allowed.set(
            '/complete-clearable-input-fixture.css',
            Buffer.from(completeClearableInputBrowserStyle)
        );
        allowed.set(
            '/complete-clearable-input.html',
            Buffer.from(
                `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>Standalone complete clearable input</title><link rel="stylesheet" href="/complete-clearable-input.css"><link rel="stylesheet" href="/complete-clearable-input-fixture.css"></head><body><div id="root"></div><script type="module" src="/complete-clearable-input.js"></script></body></html>`
            )
        );
        const htmlDescriptionNative =
            await prepareHTMLDescriptionNativeFixtures({
                temporary,
                output,
                archive,
                readArchiveMember,
                installed,
                allowed,
                report,
                nativeReactVersion,
                build,
                assertBrowserInputs,
                regular,
                hash,
            });
        const portalChartFixtures = await prepareCompletePortalChartFixtures({
            temporary,
            archive,
            readArchiveMember,
            installed,
            allowed,
            report,
            build,
            assertBrowserInputs,
            regular,
            hash,
        });
        const collaboratorFixtures = await prepareCompleteCollaboratorFixtures({
            temporary,
            archive,
            readArchiveMember,
            installed,
            allowed,
            report,
            build,
            assertBrowserInputs,
            regular,
            hash,
        });
        await prepareFieldPresentationBrowserFixtures({
            temporary,
            archive,
            readArchiveMember,
            installed,
            allowed,
            report,
            build,
            assertBrowserInputs,
            regular,
            hash,
        });
        await prepareKanbanBrowserFixtures({
            temporary,
            archive,
            readArchiveMember,
            installed,
            allowed,
            report,
            build,
            assertBrowserInputs,
            regular,
            hash,
        });
        await preparePortalGalleryBrowserFixtures({
            temporary,
            readArchiveMember,
            installed,
            allowed,
            report,
            build,
            assertBrowserInputs,
            regular,
            hash,
        });
        await prepareReadonlyPortalGridBrowserFixtures({
            temporary,
            readArchiveMember,
            installed,
            allowed,
            report,
            build,
            assertBrowserInputs,
            regular,
            hash,
        });
        await preparePrintableFormBrowserFixtures({
            temporary,
            readArchiveMember,
            installed,
            allowed,
            report,
            build,
            assertBrowserInputs,
            regular,
            hash,
        });
        await prepareCSVExportBrowserFixtures({
            temporary,
            archive,
            readArchiveMember,
            installed,
            allowed,
            report,
            build,
            assertBrowserInputs,
            regular,
            hash,
        });
        await prepareFormGroupBrowserFixtures({
            temporary,
            archive,
            readArchiveMember,
            installed,
            allowed,
            report,
            build,
            assertBrowserInputs,
            regular,
            hash,
        });
        report.formHeader = await prepareFormHeaderBrowserFixture({
            temporary,
            readArchiveMember,
            installed,
            allowed,
            build,
            assertBrowserInputs,
            regular,
            hash,
        });
        const multilineEntry = join(temporary, 'complete-multiline.mjs');
        writeFileSync(multilineEntry, completeMultilineBrowserSource);
        const multilineBundle = await build({
            absWorkingDir: temporary,
            entryPoints: [multilineEntry],
            bundle: true,
            platform: 'browser',
            format: 'esm',
            target: 'es2022',
            outfile: join(temporary, 'complete-multiline.js'),
            write: false,
            metafile: true,
            legalComments: 'none',
            define: { 'process.env.NODE_ENV': '"production"' },
        });
        await assertBrowserInputs(multilineBundle.metafile, temporary);
        const multilineInputs = Object.keys(multilineBundle.metafile.inputs);
        assert(
            multilineInputs.some((name) =>
                name.endsWith('/react/CompleteMultilineTextField.js')
            )
        );
        const multilineProofInputs = [];
        for (const name of multilineInputs) {
            const path = realpathSync(resolve(temporary, name));
            const bytes = regular(path);
            const item = {
                path: relative(temporary, path),
                sha256: hash(bytes),
                bytes: bytes.length,
            };
            if (path.startsWith(installed + '/')) {
                const member =
                    'package/' +
                    relative(installed, path).replaceAll('\\', '/');
                assert.deepEqual(bytes, readArchiveMember(member));
                item.archiveMember = member;
            }
            multilineProofInputs.push(item);
        }
        const multilineConsumerRequire = createRequire(
            join(temporary, 'package.json')
        );
        const multilineCssPath = realpathSync(
            multilineConsumerRequire.resolve(
                '@miniextensions/sdk/react/complete-multiline.css'
            )
        );
        assert(multilineCssPath.startsWith(installed + '/'));
        const multilineCss = regular(multilineCssPath);
        const multilineCssMember =
            'package/' +
            relative(installed, multilineCssPath).replaceAll('\\', '/');
        assert.deepEqual(multilineCss, readArchiveMember(multilineCssMember));
        const multilineCode = multilineBundle.outputFiles[0].contents;
        // Exact Latin Inter bytes loaded by the native public Form.
        // https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2
        const multilineInter = regular('test/fixtures/inter/inter-latin.woff2');
        assert.equal(hash(multilineInter), completeMultilineInterSha256);
        report.completeMultiline = {
            sourceSha256: hash(completeMultilineBrowserSource),
            fixtureCssSha256: hash(completeMultilineBrowserStyle),
            packagedCssSha256: hash(multilineCss),
            packagedCssMember: multilineCssMember,
            bundleSha256: hash(multilineCode),
            bundleInputs: multilineProofInputs,
            interSha256: completeMultilineInterSha256,
        };
        allowed.set('/complete-multiline.js', multilineCode);
        allowed.set('/complete-multiline.css', multilineCss);
        allowed.set('/complete-multiline-inter.woff2', multilineInter);
        allowed.set(
            '/complete-multiline-fixture.css',
            Buffer.from(completeMultilineBrowserStyle)
        );
        allowed.set(
            '/complete-multiline.html',
            Buffer.from(
                `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>Standalone complete multiline</title><link rel="stylesheet" href="/complete-multiline.css"><link rel="stylesheet" href="/complete-multiline-fixture.css"></head><body><div id="root"></div><script type="module" src="/complete-multiline.js"></script></body></html>`
            )
        );
        allowed.set(
            completeReadOnlyTextBrowserTargetPath,
            Buffer.from(
                '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Readonly text synthetic target</title></head><body>Synthetic readonly-text destination</body></html>'
            )
        );
        // Image recovery uses a separate same-origin resource fixture. Keep the
        // original no-image CSP intact for every existing native case.
        allowed.set(
            '/native-image.html',
            Buffer.from(
                html
                    .toString()
                    .replace(
                        "default-src 'none';",
                        "default-src 'none'; img-src 'self';"
                    )
            )
        );
        allowed.set(
            '/native-image-good.svg',
            Buffer.from(
                '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="green"/></svg>'
            )
        );

        report.archiveMemberReads = readArchiveMember.stats();
        report.preparationDurationMs = performance.now() - preparationStarted;
        console.log(
            'Archive-bound browser preparation: ' +
                JSON.stringify({
                    durationMs: report.preparationDurationMs,
                    ...report.archiveMemberReads,
                })
        );
        server = createServer((request, response) => {
            const url = new URL(request.url, 'http://127.0.0.1');
            const bytes = allowed.get(url.pathname);
            if (!bytes || request.method !== 'GET') {
                response.writeHead(404);
                response.end();
                return;
            }
            response.setHeader(
                'Content-Type',
                url.pathname.endsWith('.js')
                    ? 'text/javascript'
                    : url.pathname.endsWith('.css')
                      ? 'text/css'
                      : url.pathname.endsWith('.svg')
                        ? 'image/svg+xml'
                        : url.pathname.endsWith('.woff2')
                          ? 'font/woff2'
                          : 'text/html'
            );
            response.end(bytes);
        });
        await new Promise((resolve, reject) => {
            server.once('error', reject);
            server.listen(0, '127.0.0.1', resolve);
        });
        const origin = `http://127.0.0.1:${server.address().port}`;
        const executablePath = realpathSync(
            process.env.SDK_NATIVE_CHROMIUM ?? '/opt/google/chrome/chrome'
        );
        report.browserExecutable = {
            path: executablePath,
            version: execFileSync(executablePath, ['--version'], {
                encoding: 'utf8',
            }).trim(),
        };
        browser = await timePhase('chromium.launch', 'shared', () =>
            chromium.launch({
                executablePath,
                headless: true,
                chromiumSandbox: true,
            })
        );
        report.chromium = browser.version();
        report.multipleAttachmentsHeldRemove = {};
        await timePhase(
            'checkMultipleAttachmentsHeldRemoveBrowser',
            'esm',
            () =>
                checkMultipleAttachmentsHeldRemoveBrowser({
                    browser,
                    consumer: temporary,
                    evidence: report.multipleAttachmentsHeldRemove,
                })
        );
        report.canonicalRichText = {};
        await timePhase('checkCanonicalRichTextBrowser', 'esm', () =>
            checkCanonicalRichTextBrowser({
                browser,
                consumer: temporary,
                evidence: report.canonicalRichText,
            })
        );
        report.completeRichText = {};
        await timePhase('checkCompleteRichTextBrowser', 'esm', () =>
            checkCompleteRichTextBrowser({
                browser,
                consumer: temporary,
                evidence: report.completeRichText,
                output,
            })
        );
        report.numberInputMask = {};
        await timePhase('checkNumberInputMaskBrowser', 'esm', () =>
            checkNumberInputMaskBrowser({
                browser,
                consumer: temporary,
                evidence: report.numberInputMask,
            })
        );
        report.textareaInput = {};
        await timePhase('checkTextareaInputBrowser', 'esm', () =>
            checkTextareaInputBrowser({
                browser,
                consumer: temporary,
                evidence: report.textareaInput,
            })
        );
        report.attachmentPresentation = {};
        report.completeLocalizedNumeric = {};
        await timePhase('checkCompleteLocalizedNumericBrowser', 'esm', () =>
            checkCompleteLocalizedNumericBrowser({
                browser,
                consumer: temporary,
                evidence: report.completeLocalizedNumeric,
                output,
            })
        );
        report.urlClear = {};
        await timePhase('checkUrlClearBrowser', 'esm', () =>
            checkUrlClearBrowser({
                browser,
                consumer: temporary,
                readArchiveMember,
                evidence: report.urlClear,
            })
        );
        report.completeDate = {};
        await timePhase('checkCompleteDateBrowser', 'esm', () =>
            checkCompleteDateBrowser({
                browser,
                consumer: temporary,
                evidence: report.completeDate,
                output,
            })
        );
        report.calendar = {};
        await timePhase('checkCalendarBrowser', 'esm', () =>
            checkCalendarBrowser({
                browser,
                consumer: temporary,
                evidence: report.calendar,
                output,
                readArchiveMember,
            })
        );
        report.archiveMemberReads = readArchiveMember.stats();
        report.createdTime = {};
        await timePhase(
            'checkCreatedTimeControlledBrowser:createdTime',
            'esm',
            () =>
                checkCreatedTimeControlledBrowser({
                    browser,
                    consumer: temporary,
                    evidence: report.createdTime,
                    output,
                })
        );
        report.lastModifiedTime = {};
        await timePhase(
            'checkCreatedTimeControlledBrowser:lastModifiedTime',
            'esm',
            () =>
                checkCreatedTimeControlledBrowser({
                    browser,
                    consumer: temporary,
                    evidence: report.lastModifiedTime,
                    output,
                    field: 'lastModifiedTime',
                })
        );
        report.lastModifiedTimeDocuments = {};
        await timePhase(
            'checkDocumentThumbnailBrowser:lastModifiedTime',
            'esm+cjs',
            () =>
                checkDocumentThumbnailBrowser({
                    browser,
                    consumer: temporary,
                    evidence: report.lastModifiedTimeDocuments,
                    output,
                    field: 'lastModifiedTime',
                })
        );
        report.createdTimeDocuments = {};
        await timePhase(
            'checkDocumentThumbnailBrowser:createdTime',
            'esm+cjs',
            () =>
                checkDocumentThumbnailBrowser({
                    browser,
                    consumer: temporary,
                    evidence: report.createdTimeDocuments,
                    output,
                })
        );
        report.controlledSelect = {};
        await timePhase('checkControlledSelectBrowser', 'esm+cjs', () =>
            checkControlledSelectBrowser({
                browser,
                consumer: temporary,
                evidence: report.controlledSelect,
                output,
            })
        );
        report.controlledLookup = {};
        await timePhase('checkControlledLookupBrowser', 'esm+cjs', () =>
            checkControlledLookupBrowser({
                browser,
                consumer: temporary,
                evidence: report.controlledLookup,
                output,
                readArchiveMember,
            })
        );
        report.externalSyncSourceControlled = {};
        report.computed = {};
        await timePhase('checkComputedBrowser', 'esm+cjs', () =>
            checkComputedBrowser({
                browser,
                consumer: temporary,
                evidence: report.computed,
                output,
                readArchiveMember,
            })
        );
        await timePhase(
            'checkExternalSyncSourceControlledBrowser',
            'esm+cjs',
            () =>
                checkExternalSyncSourceControlledBrowser({
                    browser,
                    consumer: temporary,
                    evidence: report.externalSyncSourceControlled,
                    output,
                })
        );
        report.aiTextControlled = {};
        await timePhase('checkAiTextControlledBrowser', 'esm+cjs', () =>
            checkAiTextControlledBrowser({
                browser,
                consumer: temporary,
                evidence: report.aiTextControlled,
                output,
            })
        );
        report.completeDuration = {};
        await timePhase('checkCompleteDurationBrowser', 'esm', () =>
            checkCompleteDurationBrowser({
                browser,
                consumer: temporary,
                evidence: report.completeDuration,
                output,
            })
        );
        report.attachmentUploadProgress = {};
        await timePhase('checkAttachmentUploadProgressBrowser', 'esm+cjs', () =>
            checkAttachmentUploadProgressBrowser({
                browser,
                consumer: temporary,
                evidence: report.attachmentUploadProgress,
            })
        );
        report.attachmentSliderNavigation = {};
        await timePhase(
            'checkAttachmentSliderNavigationBrowser',
            'esm+cjs',
            () =>
                checkAttachmentSliderNavigationBrowser({
                    browser,
                    consumer: temporary,
                    evidence: report.attachmentSliderNavigation,
                })
        );
        report.theme = {};
        await timePhase('checkThemeBrowser', 'esm+cjs', () =>
            checkThemeBrowser({
                browser,
                consumer: temporary,
                evidence: report.theme,
                output,
            })
        );
        report.searchGate = {};
        await timePhase('checkSearchGateBrowser', 'esm', () =>
            checkSearchGateBrowser({
                browser,
                consumer: temporary,
                evidence: report.searchGate,
                output,
            })
        );
        report.recordComments = {};
        await timePhase('checkRecordCommentsBrowser', 'esm', () =>
            checkRecordCommentsBrowser({
                browser,
                consumer: temporary,
                evidence: report.recordComments,
                output,
            })
        );
        report.completeCalendly = {};
        await timePhase('checkCompleteCalendlyBrowser', 'esm', () =>
            checkCompleteCalendlyBrowser({
                browser,
                consumer: temporary,
                evidence: report.completeCalendly,
                output,
            })
        );
        for (const control of ['complete', 'natural']) {
            for (const format of ['esm', 'cjs']) {
                const key =
                    control === 'natural'
                        ? format === 'esm'
                            ? 'addressField'
                            : 'addressFieldCommonJS'
                        : format === 'esm'
                          ? 'completeAddress'
                          : 'completeAddressCommonJS';
                report[key] = {};
                await timePhase(
                    `checkCompleteAddressBrowser:${control}`,
                    format,
                    () =>
                        checkCompleteAddressBrowser({
                            browser,
                            consumer: temporary,
                            evidence: report[key],
                            output,
                            format,
                            control,
                        })
                );
            }
        }
        for (const format of ['esm', 'cjs']) {
            const key = 'signature' + format;
            report[key] = {};
            await timePhase('checkSignatureBrowser', format, () =>
                checkSignatureBrowser({
                    browser,
                    consumer: temporary,
                    evidence: report[key],
                    output,
                    format,
                    reference: nativeReactVersion === '18.3.1',
                })
            );
        }
        report.formSubmit = {};
        report.formCaptcha = {};
        await timePhase('checkFormCaptchaBrowser', 'esm', () =>
            checkFormCaptchaBrowser({
                browser,
                consumer: temporary,
                evidence: report.formCaptcha,
                output,
            })
        );
        await timePhase('checkFormSubmitBrowser', 'esm', () =>
            checkFormSubmitBrowser({
                browser,
                consumer: temporary,
                evidence: report.formSubmit,
                output,
            })
        );
        report.formRecordActions = {};
        await timePhase('checkFormRecordActionsBrowser', 'esm', () =>
            checkFormRecordActionsBrowser({
                browser,
                consumer: temporary,
                evidence: report.formRecordActions,
                output,
            })
        );
        report.formTracking = {};
        await timePhase('checkFormTrackingBrowser', 'esm', () =>
            checkFormTrackingBrowser({
                browser,
                consumer: temporary,
                evidence: report.formTracking,
                output,
            })
        );
        report.completeBarcode = {};
        report.singleLineText = [];
        for (const format of ['esm', 'cjs']) {
            const evidence = {};
            report.singleLineText.push(evidence);
            await timePhase('checkSingleLineTextBrowser', format, () =>
                checkSingleLineTextBrowser({
                    browser,
                    consumer: temporary,
                    evidence,
                    output,
                    format,
                })
            );
        }
        await timePhase('checkCompleteBarcodeBrowser', 'esm+cjs', () =>
            checkCompleteBarcodeBrowser({
                browser,
                consumer: temporary,
                evidence: report.completeBarcode,
                output,
            })
        );
        report.completeVerification = {};
        await timePhase('checkCompleteVerificationBrowser', 'esm', () =>
            checkCompleteVerificationBrowser({
                browser,
                consumer: temporary,
                evidence: report.completeVerification,
                output,
            })
        );
        report.completeExtensionPassword = {};
        await timePhase(
            'checkCompleteExtensionPasswordBrowser',
            'esm+cjs',
            () =>
                checkCompleteExtensionPasswordBrowser({
                    browser,
                    consumer: temporary,
                    evidence: report.completeExtensionPassword,
                    output,
                    expectedReactVersion: nativeReactVersion,
                })
        );
        report.loginExistingValues = {};
        await timePhase('checkLoginExistingValuesBrowser', 'esm', () =>
            checkLoginExistingValuesBrowser({
                browser,
                consumer: temporary,
                evidence: report.loginExistingValues,
                output,
                expectedReactVersion: nativeReactVersion,
            })
        );
        assert.equal(report.loginExistingValues.passed, true);
        assert.equal(report.loginExistingValues.contextClosed, true);
        assert.equal(report.loginExistingValues.scratchRemoved, true);
        report.readonlyPortalList = {};
        await timePhase('checkReadonlyPortalListBrowser', 'esm', () =>
            checkReadonlyPortalListBrowser({
                browser,
                consumer: temporary,
                evidence: report.readonlyPortalList,
                output,
                expectedReactVersion: nativeReactVersion,
            })
        );
        assert.equal(report.readonlyPortalList.passed, true);
        assert.equal(report.readonlyPortalList.contextClosed, true);
        assert.equal(report.readonlyPortalList.serverClosed, true);
        assert.equal(report.readonlyPortalList.scratchRemoved, true);
        report.portalSidePanelNavigation = {};
        await timePhase('checkPortalSidePanelNavigationBrowser', 'esm', () =>
            checkPortalSidePanelNavigationBrowser({
                browser,
                consumer: temporary,
                evidence: report.portalSidePanelNavigation,
                expectedReactVersion: nativeReactVersion,
            })
        );
        assert.equal(report.portalSidePanelNavigation.passed, true);
        assert.equal(report.portalSidePanelNavigation.contextClosed, true);
        assert.equal(report.portalSidePanelNavigation.serverClosed, true);
        report.portalVisitorSort = {};
        await timePhase('checkPortalVisitorSortBrowser', 'esm', () =>
            checkPortalVisitorSortBrowser({
                browser,
                consumer: temporary,
                evidence: report.portalVisitorSort,
                expectedReactVersion: nativeReactVersion,
                includeSearch: true,
                includeViewButtons: true,
                includeFilter: true,
            })
        );
        assert.equal(report.portalVisitorSort.passed, true);
        assert.deepEqual(report.portalVisitorSort.viewButtons, {
            intents: 3,
            tabFocus: true,
            formSubmits: 0,
            cleanup: 'completed',
        });
        assert.deepEqual(report.portalVisitorSort.search, {
            commands: 5,
            staleScanRejected: true,
            transientReadRecovered: true,
            replacementNotificationRecovered: true,
            sameTermGenerationReported: true,
            cleanup: 'completed',
        });
        assert.deepEqual(report.portalVisitorSort.filter, {
            allocation: 'filter-1',
            editAndRevert: 'unchanged',
            activeGroupDepth: 2,
            staleDraft: 'refused',
            paddingIsInert: true,
            operandEnterSubmits: 0,
            backdropAllocation: 'filter-2',
            quick: {
                commands: 4,
                staleGestureRefused: true,
                priorTreeRestored: true,
                clearFocus: true,
                formSubmits: 0,
            },
            heldQuick: {
                freshAndRepeatedCommands: 3,
                retiredRepeatRefused: true,
                trustedKeys: true,
            },
            date: {
                commands: 1,
                calendarEscapeKeptFilterOpen: true,
                unchangedReopen: true,
            },
            textOperatorRetainedOperand: true,
            choiceOperatorRetainedOperand: true,
            focusRestored: true,
            cleanup: 'completed',
        });
        report.portalPagingControls = {};
        await timePhase('checkPortalPagingControlsBrowser', 'esm', () =>
            checkPortalPagingControlsBrowser({
                browser,
                consumer: temporary,
                evidence: report.portalPagingControls,
                expectedReactVersion: nativeReactVersion,
            })
        );
        assert.equal(report.portalPagingControls.passed, true);
        assert.equal(report.portalPagingControls.contextClosed, true);
        assert.equal(report.portalPagingControls.serverClosed, true);
        assert.equal(report.portalPagingControls.scratchRemoved, true);
        report.imageAnnotation = {};
        await timePhase('checkImageAnnotationBrowser', 'esm+cjs', () =>
            checkImageAnnotationBrowser({
                browser,
                consumer: temporary,
                evidence: report.imageAnnotation,
                output,
            })
        );
        report.portalMap = {};
        await timePhase('checkPortalMapBrowser', 'esm+cjs', () =>
            checkPortalMapBrowser({
                browser,
                consumer: temporary,
                evidence: report.portalMap,
                output,
            })
        );
        assert.equal(report.portalMap.status, 'passed');
        assert.deepEqual(
            report.portalMap.profiles.map(({ format }) => format),
            ['esm', 'cjs']
        );
        for (const profile of report.portalMap.profiles) {
            assert.equal(profile.cases.length, 12);
            assert.equal(
                profile.cases.filter(
                    ({ name }) => name === 'held-open-owner-replacement'
                ).length,
                1
            );
        }
        assert.equal(report.portalMap.externalProviderEgress, 0);
        assert.equal(report.portalMap.cleanup.context, 'completed');
        assert.equal(report.portalMap.cleanup.server, 'completed');
        assert.equal(report.portalMap.cleanup.directory, 'completed');
        report.radioInput = {};
        await timePhase('checkRadioInputBrowser', 'esm', () =>
            checkRadioInputBrowser({
                browser,
                consumer: temporary,
                evidence: report.radioInput,
                output,
            })
        );
        await timePhase('checkAttachmentPresentationBrowser', 'esm', () =>
            checkAttachmentPresentationBrowser({
                browser,
                consumer: temporary,
                fixture: form,
                output,
                evidence: report.attachmentPresentation,
                createChooserOwner: (page, evidence) =>
                    createFileChooserOwner(
                        page,
                        evidence,
                        undefined,
                        'input[type=file]'
                    ),
            })
        );
        const run = async (name, exercise) => {
            const context = await browser.newContext({
                serviceWorkers: 'block',
            });
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', (error) => errors.push(error.message));
            await context.route('**/*', async (route) => {
                if (new URL(route.request().url()).origin === origin)
                    await route.continue();
                else {
                    network.push({
                        case: name,
                        url: new URL(route.request().url()).origin,
                    });
                    await route.abort();
                }
            });
            const item = { name, status: 'running' };
            results.push(item);
            try {
                await exercise(page, origin);
                assert.deepEqual(errors, []);
                const state = await page.evaluate(
                    () =>
                        window.__nativeProbe?.snapshot() ??
                        window.__privacyBrowserProof?.snapshot()
                );
                assert.deepEqual(state.errors ?? state.unexpected, []);
                item.state = state;
                item.ax = await page.locator('body').ariaSnapshot();
                await page.screenshot({
                    path: join(output, name + '.png'),
                    fullPage: true,
                });
                item.status = 'passed';
                console.log(`Native Chromium ${name}: passed`);
            } catch (error) {
                item.status = 'failed';
                item.url = page.url();
                item.error = error.message;
                item.pageErrors = errors;
                try {
                    item.state = await page.evaluate(
                        () =>
                            window.__nativeProbe?.snapshot() ??
                            window.__privacyBrowserProof?.snapshot()
                    );
                } catch (captureError) {
                    item.stateCaptureError = captureError.message;
                }
                try {
                    item.ax = await page.locator('body').ariaSnapshot();
                } catch (captureError) {
                    item.axCaptureError = captureError.message;
                }
                await page
                    .screenshot({
                        path: join(output, name + '-failed.png'),
                        fullPage: true,
                    })
                    .catch(() => {});
                throw error;
            } finally {
                await context.close();
            }
        };
        const idle = (page) =>
            page.waitForFunction(
                () =>
                    document
                        .querySelector('#screen')
                        ?.getAttribute('aria-busy') === 'false'
            );
        const connect = async (page, origin, scenario) => {
            await page.goto(
                `${origin}/starter/index.html?scenario=${scenario}`
            );
            // Dynamic main-module evaluation installs the submit handler before
            // setting idle. An enabled form alone is not application readiness.
            await idle(page);
            await page
                .getByRole('button', { name: 'Connect and load', exact: true })
                .click();
            await idle(page);
        };
        await run('native-file-selection', async (page, origin) => {
            await page.goto(`${origin}/native.html?mode=file-selection`);
            const picker = page.getByRole('button', {
                name: 'Toggle file intake',
                exact: true,
            });
            await picker.waitFor();
            const input = page.getByLabel('Choose synthetic files', {
                exact: true,
            });
            const file = {
                name: 'retry-native.txt',
                mimeType: 'text/plain',
                buffer: Buffer.from('synthetic file'),
            };
            const state = () =>
                page.evaluate(() => window.__nativeProbe.snapshot());
            await input.setInputFiles(file);
            await input.setInputFiles(file);
            assert.equal((await state()).received.length, 2);
            assert.equal(await input.inputValue(), '');
            for (const files of (await state()).received)
                assert.deepEqual(files, [
                    { name: 'retry-native.txt', size: 14, type: 'text/plain' },
                ]);
            const drag = async (selector, type, withFile = false) =>
                page.evaluate(
                    ({ selector, type, withFile }) => {
                        const transfer = new DataTransfer();
                        if (withFile)
                            transfer.items.add(
                                new File(['drop'], 'drop-native.txt', {
                                    type: 'text/plain',
                                })
                            );
                        const event = new DragEvent(type, {
                            bubbles: true,
                            cancelable: true,
                            dataTransfer: transfer,
                        });
                        document.querySelector(selector).dispatchEvent(event);
                        return event.defaultPrevented;
                    },
                    { selector, type, withFile }
                );
            assert.equal(await drag('[data-file-target]', 'dragenter'), true);
            await drag('[data-file-child]', 'dragenter');
            await drag('[data-file-child]', 'dragleave');
            assert.equal(
                await page
                    .getByRole('status', { name: 'Drag status', exact: true })
                    .textContent(),
                'active'
            );
            await drag('[data-file-target]', 'dragleave');
            assert.equal(
                await page
                    .getByRole('status', { name: 'Drag status', exact: true })
                    .textContent(),
                'idle'
            );
            await drag('[data-file-target]', 'drop', true);
            assert.deepEqual((await state()).received[2], [
                { name: 'drop-native.txt', size: 4, type: 'text/plain' },
            ]);
            await picker.click();
            assert.equal(await input.isDisabled(), true);
            await drag('[data-file-target]', 'drop', true);
            assert.equal((await state()).received.length, 3);
            await picker.click();
            await input.setInputFiles(file);
            assert.equal((await state()).received.length, 4);
            assert.equal((await state()).parentDrops, 0);
            assert.deepEqual((await state()).errors, []);
            assert.deepEqual((await state()).calls, []);
        });
        await run('recoverable-native-image', async (page, origin) => {
            await page.goto(
                `${origin}/native-image.html?mode=recoverable-image`
            );
            const state = () =>
                page.evaluate(() => window.__nativeProbe.snapshot());
            await page.waitForFunction(
                () => window.__nativeProbe.snapshot().naturalWidth > 0
            );
            const first = await state();
            assert.equal(first.reactVersion, nativeReactVersion);
            assert(first.imageId > 0 && first.seen >= 2);
            await page
                .getByRole('button', {
                    name: 'Equivalent image sources',
                    exact: true,
                })
                .click();
            assert.equal((await state()).imageId, first.imageId);
            await page
                .getByRole('button', {
                    name: 'All broken image sources',
                    exact: true,
                })
                .click();
            await page
                .getByRole('status', { name: 'Image failed', exact: true })
                .waitFor();
            const broken = await state();
            assert.equal(broken.imageId, null);
            await page
                .getByRole('button', {
                    name: 'Retry synthetic image',
                    exact: true,
                })
                .click();
            await page.waitForFunction(
                (old) => window.__nativeProbe.snapshot().seen > old,
                broken.seen
            );
            await page
                .getByRole('status', { name: 'Image failed', exact: true })
                .waitFor();
            assert.equal((await state()).retries, 1);
            assert.equal((await state()).submits, 0);
            assert.equal((await state()).parentClicks, 0);
            await page
                .getByRole('button', {
                    name: 'Replacement image source',
                    exact: true,
                })
                .click();
            await page.waitForFunction(
                () => window.__nativeProbe.snapshot().naturalWidth > 0
            );
            assert((await state()).source.endsWith('#replacement'));
            assert.deepEqual((await state()).errors, []);
            assert.deepEqual((await state()).calls, []);
        });
        await run('native-rich-editor-slot-abi', async (page, origin) => {
            await page.goto(
                `${origin}/native.html?mode=native-rich-editor-slot`
            );
            const state = () =>
                page.evaluate(() => window.__nativeProbe.snapshot());
            const click = (name) =>
                page.getByRole('button', { name, exact: true }).click();
            await page
                .getByRole('button', {
                    name: 'Commit native serialization',
                    exact: true,
                })
                .waitFor();
            const first = await state();
            assert(first.instanceId > 0);
            assert.equal(first.reactVersion, nativeReactVersion);
            assert.equal(first.staleRoots, 0);
            assert.equal(first.defaultValue, 'Alpha');
            await click('Commit native serialization');
            assert.equal((await state()).value, '[x] typed  \n\n');
            assert.deepEqual((await state()).writes, ['[x] typed  \n\n']);
            assert.equal((await state()).instanceId, first.instanceId);
            await click('Cosmetic external newline');
            assert.equal((await state()).instanceId, first.instanceId);
            assert.equal((await state()).writes.length, 1);
            await click('Focus slot signal');
            assert.equal((await state()).focused, true);
            assert.equal((await state()).instanceId, first.instanceId);
            await click('Blur slot signal');
            assert.equal((await state()).focused, false);
            await click('Semantic external replacement');
            await page.waitForFunction(
                (old) => window.__nativeProbe.snapshot().instanceId !== old,
                first.instanceId
            );
            assert.equal((await state()).defaultValue, 'Replacement');
            assert.equal((await state()).writes.length, 1);
            assert.equal((await state()).slotRoots, 1);
            await click('Read-only null');
            assert.equal((await state()).instanceId, null);
            assert.equal((await state()).slotRoots, 0);
            await page.getByText('Localized empty', { exact: true }).waitFor();
            await click('Read-only empty document');
            assert((await state()).instanceId > 0);
            assert.equal((await state()).defaultValue, '');
            assert.equal((await state()).writes.length, 1);
            await page
                .getByRole('button', {
                    name: 'Commit native serialization',
                    exact: true,
                })
                .isDisabled()
                .then((value) => assert(value));
            assert.equal((await state()).staleRoots, 0);
            for (const name of [
                'Read-only null',
                'Editable null',
                'Editable empty document',
                'Read-only null',
                'Read-only empty document',
                'Editable empty document',
            ]) {
                await click(name);
                assert.equal(
                    (await state()).staleRoots,
                    0,
                    `stale roots after ${name}`
                );
                assert.equal(
                    (await state()).slotRoots,
                    name === 'Read-only null' ? 0 : 1
                );
            }
            await click('Use first cleanup ref');
            await click('Use second cleanup ref');
            let callbacks = (await state()).callbackEntries;
            assert(callbacks.some((x) => x.owner === 'first'));
            assert(
                callbacks
                    .filter((x) => x.owner === 'first')
                    .every((x) => x.released === 1)
            );
            await click('Semantic external replacement');
            await click('Unmount native editor');
            callbacks = (await state()).callbackEntries;
            assert(callbacks.filter((x) => x.owner === 'second').length >= 2);
            assert(callbacks.every((x) => x.released === 1));
            assert.equal((await state()).callbackNulls, 0);
            assert.equal((await state()).instanceId, null);
            assert.deepEqual((await state()).errors, []);
        });
        await run('native-select-choice-projection', async (page, origin) => {
            await page.goto(
                `${origin}/native.html?mode=native-select-projection`
            );
            const state = () =>
                page.evaluate(() => window.__nativeProbe.snapshot());
            const click = (name) =>
                page.getByRole('button', { name, exact: true }).click();
            await page
                .getByRole('checkbox', { name: 'Draft Beta', exact: true })
                .waitFor();
            assert.deepEqual((await state()).eligible, [
                'Alpha',
                'Draft Beta',
                'Draft Gamma',
            ]);
            assert.deepEqual((await state()).nativeIds, ['opt_alpha', '', '']);
            await page
                .getByRole('checkbox', { name: 'Draft Gamma', exact: true })
                .click();
            assert.deepEqual((await state()).selected, [
                'Draft Beta',
                'Draft Gamma',
            ]);
            assert.equal((await state()).writes, 1);
            await click('Toggle native limits');
            await click('Change linked hydration');
            assert.deepEqual((await state()).eligible, [
                'Draft Beta',
                'Draft Gamma',
            ]);
            assert.equal((await state()).writes, 1);
            await click('Toggle native layout');
            assert.deepEqual((await state()).eligible, []);
            assert.equal(
                await page
                    .getByRole('status', { name: 'Current native selections' })
                    .textContent(),
                'Draft Beta|Draft Gamma'
            );
            await click('Toggle unavailable context');
            assert.equal((await state()).status, 'retained-selected');
            assert.deepEqual((await state()).eligible, [
                'Draft Beta',
                'Draft Gamma',
            ]);
            await click('Toggle unavailable context');
            await click('Change linked hydration');
            assert.deepEqual((await state()).eligible, ['Alpha']);
            await click('Toggle evaluator failure');
            assert.equal((await state()).status, 'retained-selected');
            assert.deepEqual((await state()).eligible, [
                'Draft Beta',
                'Draft Gamma',
            ]);
            assert.equal((await state()).writes, 1);
            assert.equal((await state()).submissions, 0);
            assert.deepEqual((await state()).nativeIds, ['opt_alpha', '', '']);
            assert.deepEqual((await state()).calls, []);
            assert.deepEqual((await state()).errors, []);
        });
        await run('person-badge-native-presentation', async (page, origin) => {
            await page.goto(`${origin}/native.html?mode=person-badge`);
            const click = (name) =>
                page.getByRole('button', { name, exact: true }).click();
            const state = () =>
                page.evaluate(() => window.__nativeProbe.snapshot());
            await page.getByRole('listitem').waitFor();
            assert.equal(
                await page.locator('.person-label').textContent(),
                '<b>Resolved person</b>'
            );
            assert.equal(await page.locator('b').count(), 0);
            assert.equal(
                await page.getByRole('img', { name: 'Caller avatar' }).count(),
                1
            );
            const remove = () => page.getByRole('listitem').getByRole('button');
            assert.equal(await remove().getAttribute('type'), 'button');
            const iconBox = await remove().locator('svg').boundingBox();
            assert(
                iconBox &&
                    iconBox.width > 0 &&
                    iconBox.width <= 16 &&
                    iconBox.height > 0 &&
                    iconBox.height <= 16,
                'Default removal glyph must stay compact without host theme CSS'
            );
            await remove().click();
            await click('Replace person');
            await remove().focus();
            await page.keyboard.press('Enter');
            assert.deepEqual((await state()).removed, ['A', 'B']);
            assert.equal((await state()).submissions, 0);
            await click('Toggle person disabled');
            await remove().evaluate((node) => node.click());
            assert.deepEqual((await state()).removed, ['A', 'B']);
            await click('Toggle person readonly');
            assert.equal(await remove().count(), 0);
            assert.equal(
                await page.locator('.person-label').textContent(),
                'Current email fallback'
            );
            await click('Unmount person');
            assert.equal((await state()).refConnected, false);
            assert.deepEqual((await state()).calls, []);
            assert.deepEqual((await state()).errors, []);
        });
        await run('calendly-frame-lifecycle', async (page, origin) => {
            await page.goto(`${origin}/native.html?mode=calendly-booking`);
            const click = (name) =>
                page.getByRole('button', { name, exact: true }).click();
            const frame = page.locator('#calendly-frame');
            const state = () =>
                page.evaluate(() => window.__nativeProbe.snapshot());
            await click('Open synthetic schedule');
            assert.equal(await frame.getAttribute('src'), 'about:blank');
            const url = new URL((await state()).url);
            assert.equal(
                url.searchParams.get('email'),
                'synthetic+qa&team@example.invalid'
            );
            assert.equal(url.searchParams.get('name'), 'Synthetic & Team');
            assert.equal(url.searchParams.get('keep'), 'yes');
            await click('Capture old frame');
            await click('Send wrong origin');
            await click('Send wrong source');
            assert.deepEqual((await state()).writes, []);
            await click('Cancel schedule');
            await click('Send old event');
            await click('Open synthetic schedule');
            await click('Cancel old session');
            await click('Send old event');
            assert.equal(await frame.count(), 1);
            assert.deepEqual((await state()).writes, []);
            await click('Change owner');
            assert.equal(await frame.count(), 0);
            await click('Send old event');
            await click('Open synthetic schedule');
            await click('Send current event');
            assert.deepEqual((await state()).writes, ['B']);
            assert.equal(await frame.count(), 0);
            await click('Open synthetic schedule');
            await click('Capture old frame');
            await click('Toggle booked');
            await click('Send old event');
            assert.equal(await frame.count(), 0);
            await click('Open synthetic schedule');
            assert.equal(await frame.count(), 0);
            await click('Toggle booked');
            await click('Open synthetic schedule');
            await click('Toggle enabled');
            assert.equal(await frame.count(), 0);
            await click('Toggle enabled');
            await click('Open synthetic schedule');
            await click('Capture old frame');
            await click('Unmount schedule');
            await click('Send old event');
            assert.deepEqual((await state()).writes, ['B']);
            assert.equal((await state()).submissions, 0);
            assert.deepEqual((await state()).calls, []);
            assert.deepEqual((await state()).errors, []);
            // A fresh real React root exercises reentrant opening with no provider I/O.
            await page.reload();
            await click('Enable reentrant');
            await click('Open synthetic schedule');
            await click('Capture old frame');
            await click('Send current event');
            assert.deepEqual((await state()).writes, ['A']);
            assert.equal(await frame.count(), 1);
            await click('Cancel old session');
            await click('Send old event');
            assert.equal(await frame.count(), 1);
            await click('Send current event');
            assert.deepEqual((await state()).writes, ['A', 'A']);
            assert.equal(await frame.count(), 0);
            assert.deepEqual((await state()).errors, []);
        });
        await run('action-button-native-form', async (page, origin) => {
            await page.goto(`${origin}/native.html?mode=action-button`);
            const action = page.locator('#shared-action');
            const state = () =>
                page.evaluate(() => window.__nativeProbe.snapshot());
            await action.waitFor();
            assert.equal(await action.getAttribute('type'), 'button');
            await page
                .getByRole('textbox', { name: 'Adjacent draft' })
                .fill('  keep raw draft  ');
            await action.click();
            assert.equal((await state()).activations, 1);
            assert.equal(await action.isDisabled(), true);
            assert.equal(await action.getAttribute('aria-busy'), 'true');
            assert.equal(await action.textContent(), 'Running action');
            await action.evaluate((node) => node.click());
            assert.equal((await state()).activations, 1);
            await page
                .getByRole('button', { name: 'Finish action', exact: true })
                .click();
            await action.focus();
            await page.keyboard.press('Enter');
            assert.equal((await state()).activations, 2);
            await page
                .getByRole('button', { name: 'Finish action', exact: true })
                .click();
            await action.focus();
            await page.keyboard.press('Space');
            assert.equal((await state()).activations, 3);
            await page
                .getByRole('button', { name: 'Finish action', exact: true })
                .click();
            await page
                .getByRole('button', { name: 'Disable action', exact: true })
                .click();
            await action.evaluate((node) => node.click());
            assert.equal((await state()).activations, 3);
            assert.equal(await action.textContent(), 'Run action');
            await page
                .getByRole('button', { name: 'Enable action', exact: true })
                .click();
            await action.click();
            assert.equal((await state()).activations, 4);
            assert.equal((await state()).submissions, 0);
            assert.equal((await state()).rowClicks, 0);
            assert.equal(
                await page
                    .getByRole('textbox', { name: 'Adjacent draft' })
                    .inputValue(),
                '  keep raw draft  '
            );
            await page
                .getByRole('button', { name: 'Unmount action', exact: true })
                .click();
            assert.equal((await state()).refConnected, false);
            assert.deepEqual((await state()).calls, []);
            assert.deepEqual((await state()).errors, []);
        });
        await run('complete-readonly-text', async (page, origin) => {
            await page.goto(origin + '/complete-readonly-text.html');
            await checkCompleteReadOnlyTextBrowser({
                page,
                evidence: report.completeReadOnlyText,
            });
        });
        await run('complete-clearable-input', async (page, origin) => {
            await page.goto(origin + '/complete-clearable-input.html');
            await checkCompleteClearableInputBrowser({
                page,
                evidence: report.completeClearableInput,
            });
        });
        await run('complete-multiline', async (page, origin) => {
            await page.goto(origin + '/complete-multiline.html');
            await checkCompleteMultilineBrowser({
                page,
                evidence: report.completeMultiline,
            });
        });
        await run('complete-multiline-counter', async (page, origin) => {
            await checkCompleteMultilineCounterBrowser({
                page,
                origin,
                evidence: report.completeMultiline,
                output,
            });
        });
        await run('field-presentation', async (page, origin) => {
            await page.goto(origin + '/field-presentation.html');
            await checkFieldPresentationBrowser({
                page,
                evidence: report.fieldPresentation,
            });
        });
        await run('kanban', async (page, origin) => {
            await checkKanbanBrowser({ page, origin, evidence: report.kanban });
        });
        await run('readonly-portal-grid', async (page, origin) => {
            await page.goto(origin + '/readonly-portal-grid.html');
            await checkReadonlyPortalGridBrowser({
                page,
                evidence: report.readonlyPortalGrid,
                output,
            });
            await checkReadonlyPortalGridDateBrowser({
                browser,
                origin,
                evidence: report.readonlyPortalGrid,
            });
            await checkReadonlyPortalGridRichTextBrowser({
                browser,
                origin,
                evidence: report.readonlyPortalGrid,
                output,
            });
        });
        await run('portal-gallery-layout', async (page, origin) => {
            await page.goto(origin + '/portal-gallery-layout.html');
            await checkPortalGalleryBrowser({
                page,
                evidence: report.portalGallery,
                output,
            });
            await checkPortalGalleryPagingAppearance({
                browser,
                origin,
                evidence: report.portalGallery,
                output,
            });
        });
        await run('printable-form-layout', async (page, origin) => {
            await page.goto(origin + '/printable-form-layout.html');
            await checkPrintableFormBrowser({
                page,
                evidence: report.printableForm,
            });
        });
        await run('csv-export', async (page, origin) => {
            await page.goto(origin + '/csv-export.html');
            await checkCSVExportBrowser({ page, evidence: report.csvExport });
        });
        await run('form-group', async (page, origin) => {
            await page.goto(origin + '/form-group.html');
            await checkFormGroupBrowser({ page, evidence: report.formGroup });
        });
        await run('form-header-title-hover', async (page, origin) => {
            await checkFormHeaderBrowser({
                page,
                origin,
                output,
                evidence: report.formHeader,
            });
        });
        for (const format of portalChartFixtures.formats) {
            await run(
                'complete-portal-chart-' + format,
                async (page, origin) => {
                    await page.goto(
                        origin + portalChartFixtures.routes[format]
                    );
                    await checkCompletePortalChartBrowser({
                        page,
                        evidence: report.completePortalChart[format],
                        format,
                    });
                }
            );
        }
        for (const format of collaboratorFixtures.formats) {
            await run(
                'complete-collaborators-' + format,
                async (page, origin) => {
                    await page.goto(
                        origin + collaboratorFixtures.routes[format]
                    );
                    await checkCompleteCollaboratorBrowser({
                        page,
                        evidence: report.completeCollaborators[format],
                        format,
                        output,
                    });
                }
            );
            await run(
                'complete-collaborator-chevron-' + format,
                async (page, origin) => {
                    await page.goto(
                        origin + collaboratorFixtures.routes[format]
                    );
                    await checkCompleteCollaboratorChevronBrowser({
                        page,
                        evidence: report.completeCollaborators[format],
                        output,
                    });
                }
            );
        }
        await run('html-descriptions', async (page, origin) => {
            await page.goto(origin + '/html-description.html');
            await checkHTMLDescriptionBrowser({
                page,
                evidence: report.htmlDescription,
            });
        });
        if (htmlDescriptionNative.referenceEnabled) {
            await run(
                'html-description-editor-coexistence',
                async (page, origin) => {
                    await page.goto(origin + '/html-editor-reference.html');
                    await checkHTMLDescriptionEditorStyleCoexistence({
                        page,
                        evidence: report.htmlEditorReference,
                    });
                    report.htmlEditorReference.status = 'passed';
                }
            );
        }
        await run('literal-text-display', async (page, origin) => {
            await page.goto(`${origin}/native.html?mode=literal-text`);
            const display = page.locator('.literal-display');
            await display.waitFor();
            const state = () =>
                page.evaluate(() => window.__nativeProbe.snapshot());
            assert.equal(
                await display.evaluate((node) => node.tagName),
                'OUTPUT'
            );
            assert.equal(await display.textContent(), (await state()).value);
            assert.equal(await page.locator('img').count(), 0);
            assert.equal(
                await display.evaluate(
                    (node) => getComputedStyle(node).whiteSpace
                ),
                'pre-wrap'
            );
            assert.equal(
                await display.evaluate(
                    (node) => getComputedStyle(node).overflowWrap
                ),
                'anywhere'
            );
            assert.equal(
                await display.evaluate((node) => {
                    const range = document.createRange();
                    range.selectNodeContents(node);
                    const selection = window.getSelection();
                    selection.removeAllRanges();
                    selection.addRange(range);
                    return selection.toString();
                }),
                (await state()).value
            );
            await page
                .getByRole('button', { name: 'Show literal zero', exact: true })
                .click();
            assert.equal(await display.textContent(), '0');
            assert.equal(await page.locator('#literal-empty').count(), 0);
            await page
                .getByRole('button', {
                    name: 'Show literal empty',
                    exact: true,
                })
                .click();
            assert.equal(
                await page.locator('#literal-empty').textContent(),
                'Localized empty'
            );
            assert.equal(await display.count(), 0);
            assert.equal((await state()).refConnected, false);
            await page
                .getByRole('button', {
                    name: 'Use caller container',
                    exact: true,
                })
                .click();
            assert.equal(await display.evaluate((node) => node.tagName), 'DIV');
            assert.equal(await display.getAttribute('style'), null);
            assert.equal(
                await display.locator('p').textContent(),
                'Caller URL https://synthetic.invalid'
            );
            await page
                .getByRole('button', {
                    name: 'Unmount literal display',
                    exact: true,
                })
                .click();
            assert.equal(await display.count(), 0);
            assert.equal((await state()).refConnected, false);
            assert.deepEqual((await state()).calls, []);
            assert.deepEqual((await state()).errors, []);
        });
        await run('uncontrolled-text-ref-reset', async (page, origin) => {
            await page.goto(`${origin}/native.html?mode=uncontrolled-text`);
            const sdk = page.getByRole('textbox', {
                name: 'SDK native search',
                exact: true,
            });
            const native = page.getByRole('textbox', {
                name: 'Reference native search',
                exact: true,
            });
            await sdk.waitFor();
            assert.equal(await sdk.inputValue(), 'seed text');
            await sdk.fill('raw  draft');
            await native.fill('raw  draft');
            const state = () =>
                page.evaluate(() => window.__nativeProbe.snapshot());
            assert.deepEqual((await state()).changes, [
                { owner: 'sdk', value: 'raw  draft' },
                { owner: 'native', value: 'raw  draft' },
            ]);
            await page
                .getByRole('button', {
                    name: 'Set controller text',
                    exact: true,
                })
                .click();
            assert(
                await sdk.evaluate((node) => document.activeElement === node)
            );
            await page
                .getByRole('button', { name: 'Rerender owner', exact: true })
                .click();
            for (const input of [sdk, native]) {
                assert.equal(await input.inputValue(), 'controller text');
                assert.deepEqual(
                    await input.evaluate((node) => [
                        node.selectionStart,
                        node.selectionEnd,
                        node.selectionDirection,
                    ]),
                    [2, 7, 'backward']
                );
            }
            assert.equal(
                await sdk.getAttribute('aria-describedby'),
                'revision-1'
            );
            assert.equal((await state()).changes.length, 2);
            await page
                .getByRole('button', { name: 'Native reset', exact: true })
                .click();
            assert.equal(await sdk.inputValue(), 'seed text');
            assert.equal(await native.inputValue(), 'seed text');
            assert.equal((await state()).changes.length, 2);
            await page
                .getByRole('button', {
                    name: 'Unmount native search',
                    exact: true,
                })
                .click();
            assert.equal((await state()).refConnected, false);
            assert.equal(await sdk.count(), 0);
            assert.deepEqual((await state()).calls, []);
            assert.deepEqual((await state()).errors, []);
        });
        const openRating = async (page, origin) => {
            await page.goto(`${origin}/native.html?mode=rating`);
            await page
                .getByRole('slider', { name: 'Synthetic rating' })
                .waitFor();
        };
        const ratingState = (page) =>
            page.evaluate(() => window.__nativeProbe.snapshot());
        await run('rating-trusted-keyboard-clear', async (page, origin) => {
            for (const key of ['Backspace', 'Delete']) {
                await openRating(page, origin);
                await page
                    .getByRole('button', {
                        name: 'Submit synthetic rating',
                        exact: true,
                    })
                    .click();
                assert.deepEqual((await ratingState(page)).submitClicks, [
                    true,
                ]);
                assert.equal((await ratingState(page)).submits, 1);

                // A fresh document separates the positive submit witness from
                // each no-submit assertion.
                await openRating(page, origin);
                const slider = page.getByRole('slider', {
                    name: 'Synthetic rating',
                });
                await slider.focus();
                assert(
                    await slider.evaluate(
                        (node) => node === document.activeElement
                    )
                );
                await page.keyboard.press(key);
                let state = await ratingState(page);
                assert.equal(state.value, null);
                assert.deepEqual(state.changes, [null]);
                assert.deepEqual(state.keys, [
                    { key, trusted: true, repeat: false },
                ]);
                assert.deepEqual(state.bubbledKeys, [
                    { key, trusted: true, repeat: false, prevented: true },
                ]);
                assert.equal(state.submits, 0);
                assert.deepEqual(state.submitClicks, []);
                assert(
                    await slider.evaluate(
                        (node) => node === document.activeElement
                    )
                );
                await page.keyboard.press(key);
                state = await ratingState(page);
                assert.deepEqual(state.changes, [null]);
                assert.deepEqual(state.keys[1], {
                    key,
                    trusted: true,
                    repeat: false,
                });
                assert.deepEqual(state.bubbledKeys[1], {
                    key,
                    trusted: true,
                    repeat: false,
                    prevented: false,
                });
                assert.equal(state.submits, 0);

                await openRating(page, origin);
                await page
                    .getByRole('button', {
                        name: 'Toggle key cancellation',
                        exact: true,
                    })
                    .click();
                await slider.focus();
                await page.keyboard.press(key);
                state = await ratingState(page);
                assert.equal(state.value, 2);
                assert.deepEqual(state.changes, []);
                assert.deepEqual(state.keys, [
                    { key, trusted: true, repeat: false },
                ]);
                assert.deepEqual(state.bubbledKeys, [
                    { key, trusted: true, repeat: false, prevented: true },
                ]);
                assert.equal(state.submits, 0);

                await openRating(page, origin);
                await page
                    .getByRole('button', {
                        name: 'Toggle value refusal',
                        exact: true,
                    })
                    .click();
                await slider.focus();
                await page.keyboard.down(key);
                await page.keyboard.down(key);
                await page.keyboard.up(key);
                state = await ratingState(page);
                assert.equal(state.value, 2);
                assert.deepEqual(state.changes, [null]);
                assert.deepEqual(state.keys, [
                    { key, trusted: true, repeat: false },
                    { key, trusted: true, repeat: true },
                ]);
                assert.deepEqual(state.bubbledKeys, [
                    { key, trusted: true, repeat: false, prevented: true },
                    { key, trusted: true, repeat: true, prevented: true },
                ]);
                assert.equal(state.submits, 0);
                assert(
                    await slider.evaluate(
                        (node) => node === document.activeElement
                    )
                );

                await openRating(page, origin);
                await page
                    .getByRole('button', {
                        name: 'Toggle readonly',
                        exact: true,
                    })
                    .click();
                assert(await slider.isDisabled());
                await slider.focus();
                assert(
                    !(await slider.evaluate(
                        (node) => node === document.activeElement
                    ))
                );
                await page.keyboard.press(key);
                state = await ratingState(page);
                assert.equal(state.value, 2);
                assert.deepEqual(state.changes, []);
                assert.deepEqual(state.keys, []);
                assert.deepEqual(state.bubbledKeys, []);
                assert.equal(state.submits, 0);
            }
        });
        await run('rating-keyboard-icons-grid', async (page, origin) => {
            await openRating(page, origin);
            const slider = page.getByRole('slider', {
                name: 'Synthetic rating',
            });
            assert.equal(await slider.getAttribute('form'), 'rating-form');
            assert.equal(
                await slider.getAttribute('aria-describedby'),
                'rating-help'
            );
            assert.equal(await page.locator('[data-rating-index]').count(), 5);
            assert.equal((await ratingState(page)).changes.length, 0);
            await slider.focus();
            await page.keyboard.press('ArrowRight');
            assert.equal((await ratingState(page)).value, 3);
            assert.equal(
                await page
                    .locator('[data-rating-index="3"]')
                    .getAttribute('data-focused'),
                'true'
            );
            await page.locator('[data-rating-index="4"]').click();
            assert.equal((await ratingState(page)).value, 4);
            assert(
                await slider.evaluate((node) => node === document.activeElement)
            );
            await page.locator('[data-rating-index="4"]').click();
            assert.equal((await ratingState(page)).value, null);
            await page.locator('[data-rating-index="2"]').click();
            await page
                .getByRole('button', { name: 'Theme heart', exact: true })
                .click();
            assert.equal(
                await page
                    .locator('[data-rating-index="1"]')
                    .getAttribute('data-shape'),
                'heart'
            );
            assert.equal(
                await page
                    .locator('[data-rating-index="1"] path')
                    .getAttribute('fill'),
                '#DC043B'
            );
            assert.equal(
                await page
                    .locator('[data-rating-index="3"] path')
                    .getAttribute('fill'),
                '#e5e7eb'
            );
            await page
                .getByRole('button', { name: 'Toggle readonly', exact: true })
                .click();
            assert(await slider.isDisabled());
            await page.locator('[data-rating-index="1"]').click();
            await page
                .getByRole('button', {
                    name: 'Invoke captured icon',
                    exact: true,
                })
                .click();
            assert.deepEqual((await ratingState(page)).changes, [
                3,
                4,
                null,
                2,
            ]);
            await page
                .getByRole('button', { name: 'Toggle grid', exact: true })
                .click();
            assert.equal(await page.getByRole('slider').count(), 0);
            assert.equal(
                await page.locator('.rating-grid-summary').textContent(),
                '(2/5)'
            );
            assert.equal(
                await page.locator('.rating-print-summary').count(),
                0
            );
            assert.equal((await ratingState(page)).refConnected, false);
            assert.equal((await ratingState(page)).submits, 0);
        });
        await run('rating-readonly-localized', async (page, origin) => {
            await page.goto(
                `${origin}/native.html?mode=rating-readonly-localized`
            );
            const blank = page.getByRole('group', { name: 'Blank rating' });
            await blank.getByTestId('no-value-test-id').waitFor();
            const blankSnapshot = await blank.ariaSnapshot();
            assert.equal(blankSnapshot.match(/Keine Bewertung/g)?.length, 1);
            assert.doesNotMatch(blankSnapshot, /\(null\/5\)/);
            assert.equal(
                await blank.getByTestId('no-value-test-id').innerText(),
                'Keine Bewertung'
            );
            const zero = page.getByRole('group', {
                name: 'Stored zero rating',
            });
            const three = page.getByRole('group', {
                name: 'Stored three rating',
            });
            assert.match(await zero.ariaSnapshot(), /\(0\/5\)/);
            assert.match(await three.ariaSnapshot(), /\(3\/5\)/);
            assert.equal(
                await page
                    .locator('form input,form button,form [tabindex="0"]')
                    .count(),
                0
            );
            await three.locator('.mx-sdk-rating-icon').first().click();
            await page.keyboard.press('Tab');
            await page.keyboard.press('Enter');
            const state = await ratingState(page);
            assert.deepEqual(state.changes, []);
            assert.equal(state.submits, 0);
        });
        await run('rating-explicit-repair-print', async (page, origin) => {
            await openRating(page, origin);
            await page
                .getByRole('button', { name: 'Lower maximum', exact: true })
                .click();
            await page
                .getByRole('button', { name: 'Set stale value', exact: true })
                .click();
            assert.equal(await page.locator('[data-rating-index]').count(), 3);
            assert.equal((await ratingState(page)).value, 8);
            assert.equal((await ratingState(page)).changes.length, 0);
            assert.match(
                await page.locator('.rating-warning').textContent(),
                /8\/3/
            );
            const repair = page.getByRole('button', {
                name: 'Repair rating',
                exact: true,
            });
            assert.equal(await repair.getAttribute('type'), 'button');
            await repair.click();
            assert.deepEqual((await ratingState(page)).changes, [3]);
            assert.equal((await ratingState(page)).submits, 0);
            await page.emulateMedia({ media: 'print' });
            assert(await page.locator('.rating-print-summary').isVisible());
            assert.equal(
                await page.locator('.rating-print-summary').textContent(),
                '(3/3)'
            );
            await page.emulateMedia({ media: 'screen' });
            assert(!(await page.locator('.rating-print-summary').isVisible()));
            await page
                .getByRole('button', { name: 'Toggle readonly', exact: true })
                .click();
            await page
                .getByRole('button', { name: 'Set stale value', exact: true })
                .click();
            assert.equal(
                await page
                    .getByRole('button', { name: 'Repair rating', exact: true })
                    .count(),
                0
            );
            assert.equal((await ratingState(page)).value, 8);
            assert.deepEqual((await ratingState(page)).changes, [3]);
        });
        await run('rating-callback-retirement-empty', async (page, origin) => {
            await openRating(page, origin);
            await page
                .getByRole('button', { name: 'Clear externally', exact: true })
                .click();
            assert.equal((await ratingState(page)).value, null);
            assert.equal((await ratingState(page)).changes.length, 0);
            await page
                .getByRole('button', { name: 'Toggle readonly', exact: true })
                .click();
            await page
                .getByRole('button', { name: 'Toggle readonly', exact: true })
                .click();
            await page
                .getByRole('button', {
                    name: 'Invoke captured icon',
                    exact: true,
                })
                .click();
            assert.equal((await ratingState(page)).changes.length, 0);
            await page
                .getByRole('button', { name: 'Toggle readonly', exact: true })
                .click();
            await page
                .getByRole('button', { name: 'Clear externally', exact: true })
                .click();
            assert.equal(await page.locator('[data-rating-index]').count(), 0);
            assert.equal(
                await page.locator('[data-empty-rating]').textContent(),
                'No rating'
            );
            await page
                .getByRole('button', { name: 'Unmount rating', exact: true })
                .click();
            await page
                .getByRole('button', {
                    name: 'Invoke captured icon',
                    exact: true,
                })
                .click();
            assert.equal((await ratingState(page)).refConnected, false);
            assert.equal((await ratingState(page)).changes.length, 0);
            assert.equal(await page.getByRole('slider').count(), 0);
            assert.equal((await ratingState(page)).calls.length, 0);
        });
        for (const scenario of ['teardown-logout', 'teardown-disconnect'])
            await run(scenario, async (page, origin) => {
                await connect(page, origin, scenario);
                await page
                    .locator('[data-field-id="fld_title"]')
                    .fill('Previous visitor private narrative');
                await page
                    .getByRole('button', { name: 'Save', exact: true })
                    .click();
                await idle(page);
                await page
                    .getByRole('button', { name: 'Reload', exact: true })
                    .click();
                await idle(page);
                if (scenario.endsWith('logout')) {
                    await page
                        .getByRole('button', {
                            name: "Clear this visitor's session",
                            exact: true,
                        })
                        .click();
                    await page
                        .getByRole('button', { name: 'Reload', exact: true })
                        .click();
                } else {
                    await page
                        .getByRole('button', {
                            name: 'Disconnect',
                            exact: true,
                        })
                        .click();
                    await page
                        .getByRole('button', {
                            name: 'Connect and load',
                            exact: true,
                        })
                        .click();
                }
                await idle(page);
                assert.equal(
                    await page
                        .locator('[data-field-id="fld_title"]')
                        .inputValue(),
                    'Fresh public baseline'
                );
                const html = await page
                    .locator('#screen')
                    .evaluate((node) => node.outerHTML);
                for (const secret of [
                    'Previous visitor private narrative',
                    'Previous visitor private field label',
                    'previous-visitor-private-attachment.pdf',
                ])
                    assert(!html.includes(secret));
                const state = await page.evaluate(() =>
                    window.__privacyBrowserProof.snapshot()
                );
                assert.equal(
                    state.calls.filter((c) => c.route === 'saveForm').length,
                    1
                );
                assert.equal(
                    await page
                        .getByRole('button', { name: 'Save', exact: true })
                        .isDisabled(),
                    true
                );
            });
        await run('form-linked-search-enter', async (page, origin) => {
            await connect(page, origin, 'linked-filters');
            await page
                .getByRole('button', {
                    name: 'Load conditional filters',
                    exact: true,
                })
                .click();
            await idle(page);
            const driver = page.locator('[data-field-id="fld_driver"]');
            const projects = page.locator('[data-field-id="fld_projects"]');
            const search = page.getByPlaceholder(
                'Search available linked records',
                { exact: true }
            );
            const save = page.getByRole('button', {
                name: 'Save',
                exact: true,
            });
            const draft = 'keep this draft';
            const selected = ['rec_retained'];
            await driver.fill(draft);
            await search.fill('Page two');
            assert.equal(await save.isEnabled(), true);
            assert.deepEqual(JSON.parse(await projects.inputValue()), selected);
            await page.evaluate(() => {
                const observed = { submits: 0, keys: [] };
                window.__linkedSearchEnter = observed;
                document.addEventListener(
                    'submit',
                    () => observed.submits++,
                    true
                );
                document.addEventListener('keydown', (event) => {
                    if (
                        event.target.placeholder ===
                            'Search available linked records' &&
                        event.key === 'Enter'
                    )
                        observed.keys.push({
                            trusted: event.isTrusted,
                            composing: event.isComposing,
                            prevented: event.defaultPrevented,
                        });
                });
            });
            const read = () =>
                page.evaluate(() => ({
                    calls: window.__privacyBrowserProof.snapshot().calls,
                    ...window.__linkedSearchEnter,
                }));
            const before = await read();
            await search.dispatchEvent('keydown', {
                key: 'Enter',
                bubbles: true,
                cancelable: true,
                isComposing: true,
            });
            const composing = await read();
            assert.deepEqual(composing, {
                ...before,
                keys: [{ trusted: false, composing: true, prevented: false }],
            });
            const url = page.url();
            await search.press('Enter');
            await idle(page);
            const searched = await read();
            assert.deepEqual(searched.keys, [
                ...composing.keys,
                { trusted: true, composing: false, prevented: true },
            ]);
            assert.equal(searched.submits, 0);
            const searchCalls = searched.calls.slice(before.calls.length);
            assert.equal(searchCalls.length, 1);
            const [searchCall] = searchCalls;
            assert.equal(
                searchCall.route,
                'fetchRecordsForFormLinkedRecordsSelector'
            );
            assert.equal(searchCall.input.linkedRecordFieldId, 'fld_projects');
            assert.equal(searchCall.input.filter.searchTerm, 'Page two');
            assert.equal(searchCall.input.offset, null);
            assert.equal(page.url(), url);
            assert.equal(await driver.inputValue(), draft);
            assert.deepEqual(JSON.parse(await projects.inputValue()), selected);
            assert.equal(
                await search.evaluate(
                    (input) => input === document.activeElement
                ),
                true
            );

            await save.click();
            await idle(page);
            const saved = await read();
            assert.equal(saved.submits, 1);
            const saveCalls = saved.calls.slice(searched.calls.length);
            assert.equal(saveCalls.length, 1);
            const [saveCall] = saveCalls;
            assert.equal(saveCall.route, 'saveForm');
            assert.equal(saveCall.input.formRecord.data.fld_driver, draft);
            assert.deepEqual(
                saveCall.input.formRecord.data.fld_projects,
                selected
            );
        });
        await run('invalid-number', async (page, origin) => {
            await connect(page, origin, 'review-answers');
            const input = page.locator('[data-field-id="fld_review_number"]');
            await input.fill('7');
            await input.press('ControlOrMeta+A');
            await input.press('-');
            assert.equal(await input.getAttribute('type'), 'text');
            assert.equal(await input.inputValue(), '-');
            assert.equal(await input.getAttribute('aria-invalid'), 'true');
            await page
                .getByRole('button', { name: 'Save', exact: true })
                .click();
            await idle(page);
            assert.equal(await page.locator('dialog[open]').count(), 0);
            assert.equal(await input.inputValue(), '-');
            assert.equal(await input.getAttribute('aria-invalid'), 'true');
            let state = await page.evaluate(() =>
                window.__privacyBrowserProof.snapshot()
            );
            assert.equal(
                state.calls.filter((c) => c.route === 'saveForm').length,
                0
            );
            await page.locator('#visitor').selectOption('B');
            await page.locator('#visitor').selectOption('A');
            await input.waitFor();
            assert.equal(
                await input.inputValue(),
                '7',
                'Invalid native buffer must not replace the retained draft across a visitor remount'
            );
            await input.fill('9');
            await page
                .getByRole('button', { name: 'Save', exact: true })
                .click();
            await page
                .getByRole('button', { name: 'Confirm', exact: true })
                .click();
            await idle(page);
            state = await page.evaluate(() =>
                window.__privacyBrowserProof.snapshot()
            );
            const calls = state.calls.filter((c) => c.route === 'saveForm');
            assert.equal(calls.length, 1);
            assert.equal(calls[0].input.formRecord.data.fld_review_number, 9);
            assert(
                calls[0].input.formFieldIdsWithUnsavedChanges.includes(
                    'fld_review_number'
                )
            );
        });
        const nativeSetup = async (page, origin, mode) => {
            await page.goto(`${origin}/native.html?mode=${mode}`);
            await page.waitForFunction(
                () => window.__nativeProbe !== undefined
            );
            assert.deepEqual(
                (await page.evaluate(() => window.__nativeProbe.snapshot()))
                    .errors,
                []
            );
        };
        await run('attachment-picker', async (page, origin) => {
            const chooserEvidence = {};
            report.fileChooser = chooserEvidence;
            const chooserOwner = await createFileChooserOwner(
                page,
                chooserEvidence
            );
            let exerciseError;
            try {
                await nativeSetup(page, origin, 'attachment');
                await page.locator('dialog[open]').waitFor();
                const text = page.locator('dialog input[type=password]');
                await text.fill('Retained dirty text');
                const choose = page.getByRole('button', {
                    name: 'Choose files',
                    exact: true,
                });
                await choose.focus();
                const fileInput = page.locator('dialog input[type=file]');
                await chooserOwner.choose(
                    fileInput,
                    () => page.keyboard.press('Enter'),
                    {
                        name: 'FAKE_QUEUED.txt',
                        mimeType: 'text/plain',
                        buffer: Buffer.from('fake'),
                    }
                );
                const before = await page.evaluate(() =>
                    window.__nativeProbe.snapshot()
                );
                await chooserOwner.choose(
                    fileInput,
                    () => choose.press('Enter'),
                    []
                );
                assert.equal(await page.locator('dialog[open]').count(), 1);
                let state = await page.evaluate(() =>
                    window.__nativeProbe.snapshot()
                );
                assert.deepEqual(state.draft, before.draft);
                assert.deepEqual(state.pending, ['FAKE_QUEUED.txt']);
                assert.equal(state.calls.length, 0);
                // Explicitly supplied cancel event tests bubbling target guard only.
                await page
                    .locator('dialog input[type=file]')
                    .dispatchEvent('cancel', {
                        bubbles: true,
                        cancelable: true,
                    });
                state = await page.evaluate(() =>
                    window.__nativeProbe.snapshot()
                );
                assert.deepEqual(state.draft, before.draft);
                assert.deepEqual(state.pending, before.pending);
                assert.equal(await page.locator('dialog[open]').count(), 1);
                await page.keyboard.press('Escape');
                await page.locator('dialog').waitFor({ state: 'detached' });
                await page
                    .getByRole('button', { name: 'Open attachment editor' })
                    .click();
                await page.locator('dialog[open]').waitFor();
                assert.deepEqual(
                    (await page.evaluate(() => window.__nativeProbe.snapshot()))
                        .pending,
                    before.pending
                );
                await page
                    .getByRole('button', { name: 'Clear pending files' })
                    .click();
                await page
                    .getByRole('button', { name: 'Save synthetic Form' })
                    .click();
                await page.waitForFunction(
                    () => window.__nativeProbe.snapshot().calls.length === 1
                );
                state = await page.evaluate(() =>
                    window.__nativeProbe.snapshot()
                );
                assert.deepEqual(
                    state.calls[0].input.formRecord.data,
                    before.draft.data
                );
                assert.equal(chooserEvidence.events.length, 2);
            } catch (error) {
                exerciseError = error;
                throw error;
            } finally {
                try {
                    await chooserOwner.dispose();
                } catch (cleanupError) {
                    throw exerciseError
                        ? new AggregateError(
                              [exerciseError, cleanupError],
                              'Attachment proof and chooser cleanup failed'
                          )
                        : cleanupError;
                }
            }
        });
        await run('portal-late-criteria', async (page, origin) => {
            await nativeSetup(page, origin, 'portal');
            await page.getByRole('button', { name: 'Load records' }).click();
            await page.waitForFunction(
                () => window.__nativeProbe.snapshot().calls.length === 1
            );
            await page
                .getByRole('button', { name: 'Apply new search' })
                .click();
            assert.equal(
                (await page.evaluate(() => window.__nativeProbe.snapshot()))
                    .calls.length,
                1
            );
            await page
                .getByRole('button', { name: 'Release old response' })
                .click();
            await page.waitForFunction(() =>
                window.__nativeProbe
                    .snapshot()
                    .events.some((event) => event.type === 'read-settled')
            );
            assert.equal(
                (
                    await page.evaluate(() => window.__nativeProbe.snapshot())
                ).events.find((event) => event.type === 'read-settled')
                    .accepted,
                false
            );
            assert.equal(await page.locator('li').count(), 0);
            await page.getByRole('button', { name: 'Load records' }).click();
            await page.getByText('rec_new', { exact: true }).waitFor();
            let state = await page.evaluate(() =>
                window.__nativeProbe.snapshot()
            );
            assert.equal(state.calls.length, 2);
            assert.equal(state.calls[1].input.searchTerm, 'new query');
            assert.equal(state.calls[1].input.airtableOffset, null);
            for (const key of Object.keys(data.criteria).filter(
                (key) => key !== 'searchTerm'
            ))
                assert.deepEqual(state.calls[1].input[key], data.criteria[key]);
            assert.deepEqual(state.state.page.recordIds, ['rec_new']);
            await page.getByRole('button', { name: 'Replace visitor' }).click();
            await page.getByRole('button', { name: 'Load records' }).click();
            state = await page.evaluate(() => window.__nativeProbe.snapshot());
            assert.equal(state.calls.length, 2);
            assert.equal(state.state.phase, 'retired');
        });
        // Preserve checkpoints across reloads; each document's diagnostic ring resets.
        const sessionCheckpoint = async (page, label) => {
            const state = await page.evaluate(() =>
                window.__nativeProbe.snapshot()
            );
            report.sessionCheckpoints ??= [];
            report.sessionCheckpoints.push({
                label,
                phase: state.phase,
                sessionEntries: state.sessionEntries,
                storageEntries: state.storageEntries,
                calls: state.calls.length,
                events: state.events,
            });
            return state;
        };
        for (const mode of ['session-off', 'session-on'])
            await run(mode, async (page, origin) => {
                await nativeSetup(page, origin, mode);
                await page
                    .getByRole('button', { name: 'Login fake visitor' })
                    .click();
                await page
                    .getByRole('status')
                    .getByText('Fake session applied', { exact: true })
                    .waitFor();
                let state = await sessionCheckpoint(
                    page,
                    mode + ':after-login'
                );
                assert.equal(state.sessionEntries, 1);
                assert.equal(state.calls.length, 0);
                assert.equal(
                    state.storageEntries,
                    mode === 'session-on' ? 1 : 0
                );
                assert(
                    !(
                        await page.evaluate(() => JSON.stringify(localStorage))
                    ).includes('FAKE_RAW_NOT_PERSISTED')
                );
                await page.reload();
                await page
                    .getByRole('button', { name: 'Restore fake visitor' })
                    .waitFor();
                state = await sessionCheckpoint(page, mode + ':after-reload');
                assert.equal(state.sessionEntries, 0);
                assert.equal(state.calls.length, 0);
                assert.equal(
                    state.phase,
                    mode === 'session-on' ? 'idle' : 'memory-only',
                    'A fresh document must own an idle restoration adapter.'
                );
                await page
                    .getByRole('button', { name: 'Restore fake visitor' })
                    .click();
                await page
                    .getByRole('status')
                    .getByText(
                        mode === 'session-on'
                            ? 'Fresh fake load accepted'
                            : 'No remembered session',
                        { exact: true }
                    )
                    .waitFor();
                state = await sessionCheckpoint(page, mode + ':after-restore');
                assert.equal(state.calls.length, mode === 'session-on' ? 1 : 0);
                if (mode === 'session-on') {
                    assert.equal(state.calls[0].credentialMatched, true);
                    assert.equal(state.sessionEntries, 1);
                }
                await page
                    .getByRole('button', { name: 'Logout fake visitor' })
                    .click();
                await page
                    .getByRole('status')
                    .getByText('Logged out', { exact: true })
                    .waitFor();
                assert.equal(
                    (await page.evaluate(() => window.__nativeProbe.snapshot()))
                        .storageEntries,
                    0
                );
                await page.reload();
                await page
                    .getByRole('button', { name: 'Restore fake visitor' })
                    .click();
                await page
                    .getByRole('status')
                    .getByText('No remembered session', { exact: true })
                    .waitFor();
                assert.equal(
                    (await page.evaluate(() => window.__nativeProbe.snapshot()))
                        .calls.length,
                    0
                );
            });
        // Deliberately untrusted notifications test adapter routing, not native
        // cross-document event delivery or the unexplained original CI failure.
        const storageEventCases = [
            {
                name: 'session-event-session-clear',
                area: 'session',
                clear: true,
            },
            {
                name: 'session-event-session-key',
                area: 'session',
                clear: false,
            },
            { name: 'session-event-local-clear', area: 'local', clear: true },
            { name: 'session-event-local-key', area: 'local', clear: false },
        ];
        for (const testCase of storageEventCases)
            await run(testCase.name, async (page, origin) => {
                await nativeSetup(page, origin, 'session-on');
                await page
                    .getByRole('button', { name: 'Login fake visitor' })
                    .click();
                await page
                    .getByRole('status')
                    .getByText('Fake session applied', { exact: true })
                    .waitFor();
                await page.reload();
                await page
                    .getByRole('button', { name: 'Restore fake visitor' })
                    .waitFor();
                let state = await sessionCheckpoint(
                    page,
                    testCase.name + ':before-event'
                );
                assert.equal(state.phase, 'idle');
                assert.equal(state.sessionEntries, 0);
                assert.equal(state.storageEntries, 1);
                assert.equal(state.calls.length, 0);
                await page.evaluate(({ area, clear }) => {
                    const key = localStorage.key(0);
                    if (key === null)
                        throw Error('Missing synthetic remembered entry');
                    window.dispatchEvent(
                        new StorageEvent('storage', {
                            key: clear ? null : key,
                            storageArea:
                                area === 'local'
                                    ? localStorage
                                    : sessionStorage,
                        })
                    );
                }, testCase);
                const retires = testCase.area === 'local';
                state = await sessionCheckpoint(
                    page,
                    testCase.name + ':after-event'
                );
                assert.equal(state.phase, retires ? 'retired' : 'idle');
                assert.equal(state.sessionEntries, 0);
                assert.equal(state.storageEntries, 1);
                assert.equal(state.calls.length, 0);
                const notifications = state.events.filter(
                    (event) => event.type === 'storage-event'
                );
                assert.equal(notifications.length, 1);
                assert.equal(notifications[0].area, testCase.area);
                assert.equal(notifications[0].clear, testCase.clear);
                assert.equal(
                    notifications[0].matchesStoredKey,
                    !testCase.clear
                );
                assert.equal(notifications[0].trusted, false);
                await page
                    .getByRole('button', { name: 'Restore fake visitor' })
                    .click();
                await page
                    .getByRole('status')
                    .getByText(
                        retires
                            ? 'No remembered session'
                            : 'Fresh fake load accepted',
                        { exact: true }
                    )
                    .waitFor();
                state = await sessionCheckpoint(
                    page,
                    testCase.name + ':after-restore'
                );
                assert.equal(state.calls.length, retires ? 0 : 1);
                assert.equal(state.sessionEntries, retires ? 0 : 1);
                assert.equal(state.storageEntries, 1);
                assert.equal(state.phase, retires ? 'retired' : 'restored');
                if (!retires)
                    assert.equal(state.calls[0].credentialMatched, true);
            });
        assert.equal(
            results.length,
            // Include complete fields, localized readonly Rating, layouts, CSV, section groups and the Form header.
            35 +
                portalChartFixtures.formats.length +
                2 * collaboratorFixtures.formats.length +
                storageEventCases.length +
                Number(htmlDescriptionNative.referenceEnabled)
        );
        assert.deepEqual(network, []);
        report.status = 'passed';
    } catch (error) {
        report.status = 'failed';
        report.error = error.message;
        if (error.stdout) report.validationOutput = String(error.stdout);
        process.exitCode = 1;
        console.error(error);
    } finally {
        for (const [name, cleanup] of [
            [
                'browser',
                async () => {
                    if (browser) await browser.close();
                },
            ],
            [
                'server',
                async () => {
                    if (server) {
                        server.closeAllConnections();
                        await new Promise((resolve, reject) =>
                            server.close((error) =>
                                error ? reject(error) : resolve()
                            )
                        );
                    }
                },
            ],
            [
                'consumer',
                async () => {
                    if (temporary) {
                        rmSync(temporary, { recursive: true, force: true });
                        assert(!existsSync(temporary));
                    }
                },
            ],
        ]) {
            try {
                await cleanup();
                report.cleanup[name] =
                    (name === 'browser' && !browser) ||
                    (name === 'server' && !server) ||
                    (name === 'consumer' && !temporary)
                        ? 'not-started'
                        : 'completed';
            } catch (error) {
                report.cleanup[name] = { error: error.message };
                report.status = 'failed';
                process.exitCode = 1;
            }
        }
        writeFileSync(
            join(output, 'native-receipt.json'),
            JSON.stringify(report, null, 2) + '\n'
        );
        const members = readdirSync(output).sort();
        writeFileSync(
            join(output, 'SHA256SUMS'),
            members
                .map((name) => `${hash(regular(join(output, name)))}  ${name}`)
                .join('\n') + '\n'
        );
    }
} catch (error) {
    // Artifact validation failures have no consumer/browser/server to clean up.
    const failure = {
        schemaVersion: 1,
        status: 'failed',
        stage: 'artifact-preflight',
        node: process.version,
        error: error.message,
        cleanup: {
            consumer: 'not-started',
            browser: 'not-started',
            server: 'not-started',
        },
    };
    writeFileSync(
        join(output, 'native-receipt.json'),
        JSON.stringify(failure, null, 2) + '\n'
    );
    writeFileSync(
        join(output, 'SHA256SUMS'),
        `${hash(regular(join(output, 'native-receipt.json')))}  native-receipt.json\n`
    );
    console.error(error);
    process.exitCode = 1;
}
