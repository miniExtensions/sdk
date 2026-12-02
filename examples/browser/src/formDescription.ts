import type { RuntimeLanguage } from '@miniextensions/sdk';
import {
    collapsedFormDescriptionHeight,
    createFormDescriptionClipping,
    formDescriptionLabels,
    measureFormDescriptionOverflow,
    projectFormHeader,
    sanitizeQuillHTML,
    type FormDisplayField,
} from '@miniextensions/sdk/forms';
import { element } from './dom.js';

type DescriptionSource = {
    field: Extract<FormDisplayField, { status: 'resolved' }>;
    truncate: boolean;
};

let nextDescriptionId = 0;

export function createFormDescription(
    language: RuntimeLanguage,
    read: () => DescriptionSource | null,
    interactive: () => boolean
) {
    const section = element('section', undefined, 'starter-form-description');
    const viewport = element('div');
    viewport.id = `starter-form-description-${++nextDescriptionId}`;
    const content = element(
        'div',
        undefined,
        'starter-form-description-content'
    );
    const toggle = element('button', undefined, 'secondary');
    toggle.type = 'button';
    toggle.setAttribute('aria-controls', viewport.id);
    viewport.append(content);
    section.append(viewport, toggle);
    section.hidden = true;
    const [readMore, showLess] = formDescriptionLabels(language);
    const clipping = createFormDescriptionClipping();
    const view = section.ownerDocument.defaultView;
    let expanded = false;
    let rendered: { fieldId: string; html: string; truncate: boolean } | null =
        null;
    let stopObserving: (() => void) | undefined;

    const measure = () => {
        if (!rendered?.truncate) return;
        if (!expanded) {
            const overflowing = measureFormDescriptionOverflow(viewport);
            if (overflowing != null) toggle.hidden = !overflowing;
        }
        clipping.synchronize(viewport, expanded);
    };
    const renderDisclosure = () => {
        const truncate = rendered?.truncate === true;
        viewport.style.maxHeight = truncate
            ? expanded
                ? 'none'
                : collapsedFormDescriptionHeight
            : '';
        viewport.style.overflow = truncate ? 'hidden' : '';
        toggle.hidden = !truncate;
        toggle.textContent = expanded ? showLess : readMore;
        toggle.setAttribute('aria-expanded', String(expanded));
        measure();
    };
    const reset = () => {
        stopObserving?.();
        stopObserving = undefined;
        clipping.restoreAll();
        expanded = false;
        rendered = null;
        content.replaceChildren();
        section.hidden = true;
        renderDisclosure();
    };
    const refresh = () => {
        const source = read();
        if (source != null) {
            try {
                const { description: html } = projectFormHeader({
                    title: { type: 'none' },
                    extensionName: null,
                    isRootPublicForm: true,
                    description: {
                        enabled: true,
                        source: { type: 'field', field: source.field },
                    },
                });
                if (html != null) {
                    const { id: fieldId } = source.field.field;
                    const { truncate } = source;
                    if (
                        rendered?.fieldId === fieldId &&
                        rendered.html === html &&
                        rendered.truncate === truncate
                    )
                        return;
                    const sanitized = sanitizeQuillHTML(html);
                    if (sanitized !== '') {
                        reset();
                        content.innerHTML = sanitized;
                        rendered = { fieldId, html, truncate };
                        section.hidden = false;
                        renderDisclosure();
                        if (truncate && view) {
                            const observer = view.ResizeObserver
                                ? new view.ResizeObserver(measure)
                                : null;
                            observer?.observe(viewport);
                            observer?.observe(content);
                            view.addEventListener('resize', measure);
                            content.addEventListener('load', measure, true);
                            content.addEventListener('error', measure, true);
                            stopObserving = () => {
                                observer?.disconnect();
                                view.removeEventListener('resize', measure);
                                content.removeEventListener(
                                    'load',
                                    measure,
                                    true
                                );
                                content.removeEventListener(
                                    'error',
                                    measure,
                                    true
                                );
                            };
                        }
                        return;
                    }
                }
            } catch {
                // Unreadable field metadata must not prevent using the Form.
            }
        }
        if (rendered != null) reset();
    };
    const activate = () => {
        const before = rendered;
        if (before == null || toggle.hidden || !interactive()) return;
        refresh();
        if (before !== rendered) return;
        expanded = !expanded;
        renderDisclosure();
    };
    toggle.addEventListener('click', activate);
    return {
        node: section,
        refresh,
        destroy() {
            toggle.removeEventListener('click', activate);
            reset();
        },
    };
}
