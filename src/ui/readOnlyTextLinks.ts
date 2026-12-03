import { Options as LinkifyOptions, tokenize } from 'linkifyjs';

type ReadOnlyTextPart =
    | string
    | { text: string; href: string; target?: string; rel?: string };

const identity = (text: string) => text;

/** Tokenize already-admitted literal text using the native read-only policy. */
export function getReadOnlyTextParts(text: string): ReadOnlyTextPart[] {
    // Presentation-local options keep shared Linkify defaults untouched.
    const options = new LinkifyOptions({
        attributes: null,
        className: null,
        defaultProtocol: 'http',
        format: identity,
        formatHref: identity,
        nl2br: false,
        rel: null,
        target: '_blank',
        tagName: 'a',
        truncate: 0,
        validate: true,
    });
    return tokenize(text).map((token) => {
        if (!token.isLink || !options.check(token)) return token.toString();
        const link = options.resolve(token);
        // A generated recipient is data. An authored mailto URI already
        // carries its own structure and escaping.
        const href =
            token.t === 'email' &&
            link.formattedHref === `mailto:${link.formatted}`
                ? `mailto:${link.formatted.replace(/[%/?#[\]&;=]/g, encodeURIComponent)}`
                : link.formattedHref;
        return {
            text: link.formatted,
            href,
            target: link.target || undefined,
            rel: link.rel || undefined,
        };
    });
}
