import type { RuntimeLanguage } from '../runtime/types.js';

const disclosureLabels: Record<RuntimeLanguage, [string, string]> = {
    en: ['Read more', 'Show less'],
    es: ['Leer más', 'Mostrar menos'],
    fr: ['Lire la suite', 'Afficher moins'],
    vi: ['Đọc thêm', 'Hiển thị ít hơn'],
    nl: ['Lees meer', 'Minder weergeven'],
    de: ['Mehr lesen', 'Weniger anzeigen'],
    ja: ['続きを読む', 'もっと少なく表示'],
    ko: ['더 읽기', '덜 보이기'],
    pt: ['Leia mais', 'Mostrar menos'],
    cs: ['Číst více', 'Zobrazit méně'],
    he: ['קרא עוד', 'הצג פחות'],
    it: ['Leggi di più', 'Mostra meno'],
    ka: ['მეტის წაკითხვა', 'ნაკლები ჩვენება'],
    'zh-Hans': ['阅读更多', '显示较少'],
    ca: ['Llegeix més', 'Mostra menys'],
};
export const formDescriptionLabels = (
    language: RuntimeLanguage = 'en'
): readonly [string, string] => [...disclosureLabels[language]];

export const collapsedFormDescriptionHeight = '4.5rem';

/** Zero layout metrics cannot establish overflow (for example, before mount). */
export function measureFormDescriptionOverflow(
    viewport: HTMLElement
): boolean | null {
    const { clientHeight, scrollHeight } = viewport;
    return clientHeight === 0 && scrollHeight === 0
        ? null
        : scrollHeight > clientHeight;
}

type InteractiveAttributes = {
    ariaHidden: string | null;
    tabIndex: string | null;
};

const interactiveSelector =
    'a[href], button, input, select, textarea, iframe, [tabindex]';

export function createFormDescriptionClipping() {
    const clippedInteractiveAttributes = new Map<
        HTMLElement,
        InteractiveAttributes
    >();

    const restoreInteractiveElement = (element: HTMLElement) => {
        const attributes = clippedInteractiveAttributes.get(element);
        if (attributes == null) return;
        if (attributes.tabIndex == null) element.removeAttribute('tabindex');
        else element.setAttribute('tabindex', attributes.tabIndex);
        if (attributes.ariaHidden == null)
            element.removeAttribute('aria-hidden');
        else element.setAttribute('aria-hidden', attributes.ariaHidden);
        clippedInteractiveAttributes.delete(element);
    };

    const restoreAll = () => {
        for (const element of clippedInteractiveAttributes.keys())
            restoreInteractiveElement(element);
    };

    const synchronize = (viewport: HTMLElement, expanded: boolean) => {
        if (expanded) {
            restoreAll();
            return;
        }
        const viewportBounds = viewport.getBoundingClientRect();
        if (viewportBounds.height === 0) return;

        const interactiveElements = Array.from(
            viewport.querySelectorAll<HTMLElement>(interactiveSelector)
        );
        const currentElements = new Set(interactiveElements);
        for (const trackedElement of clippedInteractiveAttributes.keys()) {
            if (!currentElements.has(trackedElement)) {
                clippedInteractiveAttributes.delete(trackedElement);
            }
        }

        for (const element of interactiveElements) {
            const elementBounds = element.getBoundingClientRect();
            const attributes = clippedInteractiveAttributes.get(element);
            const originalTabIndex = attributes
                ? attributes.tabIndex
                : element.getAttribute('tabindex');
            // A frame newly admitted to this pass may still expose an inner
            // control when it intersects the visible area.
            const isClipped =
                element.localName === 'iframe' && originalTabIndex === null
                    ? elementBounds.top >= viewportBounds.bottom
                    : elementBounds.bottom > viewportBounds.bottom;
            if (!isClipped) {
                restoreInteractiveElement(element);
                continue;
            }

            if (!attributes) {
                clippedInteractiveAttributes.set(element, {
                    ariaHidden: element.getAttribute('aria-hidden'),
                    tabIndex: originalTabIndex,
                });
            }
            element.setAttribute('tabindex', '-1');
            element.setAttribute('aria-hidden', 'true');
        }
    };

    return { synchronize, restoreAll };
}
