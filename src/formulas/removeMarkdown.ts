/**
 * We have to disable this rule because markdown contains characters like [] and () which need to be escaped
 */
/* eslint-disable no-useless-escape */

/**
 * @param markdown
 * @returns a new string containing only the readable parts of the markdown input.
 * based on https://github.com/stiang/remove-markdown
 */

const markdownCache = new Map<string, string>();
const formTitleCache = new Map<string, string>();
const richTextTitleCache = new Map<string, string>();
const portalCSVRichTextCache = new Map<string, string>();
const markup = /<[^>]+>/g;
// A Form title can use angle brackets as comparison signs in plain text.
const formTitleMarkup =
    /<!--.*?-->|<!doctype\s+[^<>]*>|<\/?[a-z][\w:-]*(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/gi;
// Recognize standard and legacy HTML element names without treating unknown
// identifiers in comparisons as tags.
const portalCSVTagNames = new Set(
    `
    a abbr address area article aside audio b base bdi bdo blockquote body br
    button canvas caption cite code col colgroup data datalist dd del details
    dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2
    h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label
    legend li link main map mark menu meta meter nav noscript object ol optgroup
    option output p picture pre progress q rp rt ruby s samp script search
    section select slot small source span strong style sub summary sup table
    tbody td template textarea tfoot th thead time title tr track u ul var
    video wbr acronym applet basefont bgsound big blink center dir font frame
    frameset isindex keygen listing marquee menuitem multicol nextid nobr
    noembed noframes param plaintext rb rtc spacer strike tt xmp
`
        .trim()
        .split(/\s+/)
);
const portalCSVVoidTags = new Set(
    'area base basefont bgsound br col embed frame hr img input keygen link meta param source track wbr'.split(
        ' '
    )
);
// HTML permits these end tags to be omitted, so a missing closer is not
// evidence that the opener is comparison text.
const portalCSVOptionalEndTags = new Set(
    'html head body li dt dd p rt rp optgroup option colgroup caption thead tbody tfoot tr td th'.split(
        ' '
    )
);
const portalCSVTagName = String.raw`[a-z][\w.:-]*`;
const portalCSVMarkup = new RegExp(
    [
        // Preserve the CSV behavior for Markdown URL and email autolinks.
        String.raw`<[a-z][a-z0-9+.-]{1,31}:[^<>\x00-\x20]*>`,
        String.raw`<[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*>`,
        String.raw`<!--.*?-->|<!doctype[ \t\r\f]+[a-z][^<>\n]*>`,
        String.raw`</(${portalCSVTagName})[ \t\r\f]*>`,
        // Attributes require complete values. Quoted values may contain >.
        String.raw`<(${portalCSVTagName})((?:[ \t\r\f]+[a-z_:][\w.:-]*(?:[ \t\r\f]*=[ \t\r\f]*(?:"[^"\n]*"|'[^'\n]*'|[^\s"'=<>\x60]+))?)*[ \t\r\f]*)(/)?>`,
    ].join('|'),
    'gi'
);
// Underscores within an identifier do not open or close Markdown emphasis.
const emphasis =
    /(\*){1,3}(.+?)\1{1,3}|(?<![\p{L}\p{M}\p{N}_])(_{1,3})(?![_\s])(.+?)(?<![_\s])\3(?![\p{L}\p{M}\p{N}_])/gu;

function stripPortalCSVMarkup(text: string): string {
    const tokens = Array.from(text.matchAll(portalCSVMarkup));
    const followingClosers = new Map<string, number>();
    for (const [, closing] of tokens) {
        if (!closing) continue;
        const name = closing.toLowerCase();
        followingClosers.set(name, (followingClosers.get(name) ?? 0) + 1);
    }

    const knownOpeners = new Map<string, number>();
    const possibleComparisons = new Map<string, number[]>();
    const pending: { name: string; index: number }[] = [];
    const removed = new Set<number>();
    for (const token of tokens) {
        const [tag, closing, opening, attributes, selfClosing] = token;
        const name = (closing ?? opening)?.toLowerCase();
        if (!name || selfClosing || portalCSVOptionalEndTags.has(name)) {
            removed.add(token.index);
            continue;
        }
        if (portalCSVTagNames.has(name)) {
            const openers = knownOpeners.get(name) ?? 0;
            if (closing && !portalCSVVoidTags.has(name)) {
                // Give unambiguous opens first claim on a closer. A weak
                // opener inside a real tag may be a literal comparison.
                if (openers > 0) {
                    knownOpeners.set(name, openers - 1);
                } else {
                    const opener = possibleComparisons.get(name)?.pop();
                    if (opener !== undefined) removed.add(opener);
                }
            }
            const end = token.index + tag.length;
            // A known non-void name with only bare attributes can be prose
            // when it has no closer and abuts identifier characters.
            const ambiguous =
                opening &&
                !portalCSVVoidTags.has(name) &&
                attributes.trim() !== '' &&
                !attributes.includes('=') &&
                /[\p{L}\p{M}\p{N}_]$/u.test(
                    text.slice(Math.max(0, token.index - 2), token.index)
                ) &&
                /^[\p{L}\p{M}\p{N}_]/u.test(text.slice(end, end + 2));
            if (ambiguous) {
                const indices = possibleComparisons.get(name) ?? [];
                indices.push(token.index);
                possibleComparisons.set(name, indices);
            } else {
                removed.add(token.index);
                if (opening && !portalCSVVoidTags.has(name))
                    knownOpeners.set(name, openers + 1);
            }
            continue;
        }
        if (closing) {
            followingClosers.set(name, (followingClosers.get(name) ?? 0) - 1);
            const opener = pending.pop();
            if (opener?.name === name) {
                removed.add(opener.index);
                removed.add(token.index);
            } else {
                // Leave crossed or mismatched tags in the text.
                pending.length = 0;
            }
        } else if ((followingClosers.get(name) ?? 0) > 0) {
            // An unmatched operand cannot block a real enclosing pair.
            pending.push({ name, index: token.index });
        }
    }
    return text.replace(
        portalCSVMarkup,
        (tag, _closing, _opening, _attributes, _selfClosing, index: number) =>
            removed.has(index) ? '' : tag
    );
}

const portalCSVLinkLabel = /\[(?:\\.|[^[\]\\\n])*\]\(/g;
const portalCSVAngleDestination = /<(?:\\.|[^<>\\\n])*>/y;
const portalCSVLinkTail =
    /(?:[ \t]+(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\((?:\\.|[^()\\\n])*\)))?[ \t]*\)/y;
const portalCSVInlineEvents = new RegExp(
    [portalCSVMarkup.source, String.raw`\]\(`, '`+'].join('|'),
    'gi'
);
const csvEscapedAt = (line: string, index: number): number => {
    let start = index;
    while (line[start - 1] === '\\') start--;
    return (index - start) % 2;
};

function portalCSVLinkEnd(line: string, offset: number): number | undefined {
    while (line[offset] === ' ' || line[offset] === '\t') offset++;
    if (line[offset] === '<') {
        portalCSVAngleDestination.lastIndex = offset;
        if (!portalCSVAngleDestination.test(line)) return undefined;
        offset = portalCSVAngleDestination.lastIndex;
    } else {
        let depth = 0;
        for (; offset < line.length; offset++) {
            const character = line[offset];
            if (/\s/.test(character)) break;
            if (character === '\\') {
                offset++;
            } else if (character === '(') {
                depth++;
            } else if (character === ')') {
                if (depth === 0) break;
                depth--;
            } else if (character === '<' || character === '>') {
                return undefined;
            }
        }
        if (depth !== 0) return undefined;
    }
    portalCSVLinkTail.lastIndex = offset;
    return portalCSVLinkTail.test(line)
        ? portalCSVLinkTail.lastIndex
        : undefined;
}

// Escape input markers, then hide only angles so the existing Markdown
// handling of the rest of the code span still applies.
function protectPortalCSVCodeAngles(line: string): string {
    line = line.replace(/\uE000/g, '\uE000\uE000');
    const runs = Array.from(line.matchAll(/`+/g), (run) => ({
        start: run.index,
        length: run[0].length,
        escaped: csvEscapedAt(line, run.index),
    }));
    if (runs.length < 2) return line;
    const linkEnds = new Map<number, number>();
    for (const label of line.matchAll(portalCSVLinkLabel)) {
        if (csvEscapedAt(line, label.index)) continue;
        const destination = label.index + label[0].length;
        const end = portalCSVLinkEnd(line, destination);
        if (end !== undefined) linkEnds.set(destination - 2, end);
    }
    const nextRunOfLength = new Map<number, number>();
    const closers: (number | undefined)[] = [];
    for (let index = runs.length - 1; index >= 0; index--) {
        const { length, escaped } = runs[index];
        closers[index] = nextRunOfLength.get(length - escaped);
        nextRunOfLength.set(length, index);
    }

    let offset = 0;
    let protectedLine = '';
    let index = 0;
    const events = new RegExp(portalCSVInlineEvents);
    for (let event = events.exec(line); event; event = events.exec(line)) {
        if (event[0] === '](') {
            events.lastIndex = linkEnds.get(event.index) ?? events.lastIndex;
            continue;
        }
        // Outside a code span, complete markup consumes its attribute ticks.
        if (event[0][0] !== '`') continue;
        while (runs[index].start < event.index) index++;
        const closer = closers[index];
        if (closer === undefined) continue;
        const { start, length, escaped } = runs[index];
        const end = runs[closer];
        protectedLine += line.slice(offset, start + escaped);
        protectedLine += line
            .slice(start + length, end.start)
            .replace(/[<>]/g, (angle) =>
                angle === '<' ? '\uE000\uE001' : '\uE000\uE002'
            );
        offset = end.start + end.length;
        // Once in code, the next matching raw run closes it, even inside
        // text that would otherwise resemble a tag or link.
        events.lastIndex = offset;
        index = closer + 1;
    }
    return protectedLine + line.slice(offset);
}

const portalCSVCodeCharacters: Record<string, string> = {
    '\uE000': '\uE000',
    '\uE001': '<',
    '\uE002': '>',
};
const restorePortalCSVCodeAngles = (line: string): string =>
    line.replace(
        /\uE000([\uE000-\uE002])/g,
        (_match, code: string) => portalCSVCodeCharacters[code]
    );

function plainTextFromMarkdown(
    markdown: string,
    tags: RegExp | ((text: string) => string),
    cache: Map<string, string>,
    literalMode?: 'code' | 'escapedAsterisks'
): string {
    if (cache.has(markdown)) {
        return cache.get(markdown)!;
    }
    const lines = markdown.split('\n');
    const processedLines: string[] = [];
    const pendingTagLines: string[] = [];
    const flushTagLines = () => {
        if (typeof tags !== 'function' || pendingTagLines.length === 0) return;
        // Close pairs across prose lines, but never across a code fence.
        for (const line of tags(pendingTagLines.join('\n')).split('\n')) {
            const restored = restorePortalCSVCodeAngles(line);
            if (restored.trim() !== '') processedLines.push(restored);
        }
        pendingTagLines.length = 0;
    };
    let insideFencedCodeBlock = false;

    for (const rawLine of lines) {
        // Trim whitespace from the line
        let line = rawLine.trim();

        // Handle fenced code blocks (e.g., ``` or ~~~)
        if (line.startsWith('```') || line.startsWith('~~~')) {
            flushTagLines();
            insideFencedCodeBlock = !insideFencedCodeBlock;
            if (!insideFencedCodeBlock) {
                processedLines.push(''); // Add a blank line after closing a code block
            }
            continue; // Skip opening/closing markers
        }
        if (insideFencedCodeBlock) {
            processedLines.push(line); // Preserve content inside fenced code blocks
            continue;
        }

        // Remove horizontal rules
        if (
            /^(-{3,}|\*{3,}|_{3,})$/.test(line) ||
            /^(\* \* \*|\- \- \-)$/.test(line)
        ) {
            continue;
        }

        // Only a valid heading opener and a whitespace-separated closer are formatting.
        const heading = /^ {0,3}#{1,6}(?=[ \t]|\r?$)/.exec(rawLine);
        if (heading) {
            line = rawLine
                .slice(heading[0].length)
                .replace(/[ \t]#+[ \t]*\r?$/, '')
                .trim();
        }
        if (/^[=\-]{2,}\s*$/.test(line)) {
            continue;
        }

        // Remove blockquotes (but preserve content)
        if (/^\s{0,3}>\s?/.test(line)) {
            line = line.replace(/^\s{0,3}>\s?/, '');
        }

        // Remove list syntax (unordered and ordered)
        line = line.replace(/^(\s*)[\*\-\+]\s+/, '$1'); // Unordered
        line = line.replace(/^(\s*)(\d+\.)\s+/, '$1'); // Ordered

        const literals: string[] | undefined = literalMode ? [] : undefined;
        if (typeof tags === 'function') {
            line = protectPortalCSVCodeAngles(line);
        } else if (literals) {
            const protect = (value: string) => {
                const index = literals.push(value) - 1;
                return `\uE000${index}\uE000`;
            };
            // Read escapes outside code spans. Keep Formula title code opaque,
            // and keep existing inline-code formatting for Rich Text titles.
            line = line.replace(
                /`([^`]+)`|\uE000|(\\+)\*/g,
                (match, code: string | undefined, slashes?: string) => {
                    if (
                        literalMode === 'escapedAsterisks' &&
                        code !== undefined
                    )
                        return code.replace(/\uE000/g, protect);
                    if (slashes === undefined) return protect(code ?? match);
                    if (literalMode !== 'escapedAsterisks') return match;
                    const paired = '\\'.repeat(Math.floor(slashes.length / 2));
                    return paired + (slashes.length % 2 ? protect('*') : '*');
                }
            );
        } else {
            line = line.replace(/`([^`]+)`/g, '$1');
        }

        // Remove bold/italic and nested emphasis
        const MAX_EMPHASIS_ITERATIONS = 10; // Limit the number of iterations
        for (
            let iteration = 1;
            iteration <= MAX_EMPHASIS_ITERATIONS;
            iteration++
        ) {
            const stripped = line.replace(
                emphasis,
                (
                    _match,
                    _asterisk,
                    asteriskText,
                    _underscore,
                    underscoreText
                ) => asteriskText ?? underscoreText
            );
            if (stripped === line) break;
            line = stripped;
            if (iteration === MAX_EMPHASIS_ITERATIONS) {
                console.warn(
                    'Exceeded emphasis processing limit, skipping further replacements.'
                );
            }
        }

        // Remove strikethrough (e.g., ~~text~~)
        line = line.replace(/~~(.+?)~~/g, '$1');

        // Preserve links and images as-is
        line = line.replace(/!\[.*?\]\(.*?\)/g, (match) => match); // Preserve images
        line = line.replace(/\[.*?\]\(.*?\)/g, (match) => match); // Preserve links

        // Remove HTML tags
        if (typeof tags === 'function') {
            pendingTagLines.push(line);
            continue;
        }
        line = line.replace(tags, '');
        if (literals?.length) {
            line = line.replace(/\uE000(\d+)\uE000/g, (_match, index) => {
                return literals[Number(index)];
            });
        }

        // Skip empty lines after processing
        if (line.trim() === '') {
            continue;
        }

        // Add the cleaned-up line to the result
        processedLines.push(line);
    }

    // Join processed lines with double newlines for consistency
    flushTagLines();
    const res = processedLines
        .join('\n\n')
        .replace(/\n{3,}/g, '\n\n') // Limit consecutive newlines
        .trim();

    cache.set(markdown, res);
    return res;
}

export const removeMarkdown = (markdown: string): string =>
    plainTextFromMarkdown(markdown, markup, markdownCache);

export const removePortalCSVRichTextMarkdown = (markdown: string): string =>
    plainTextFromMarkdown(
        markdown,
        stripPortalCSVMarkup,
        portalCSVRichTextCache
    );

export const removeFormTitleMarkdown = (markdown: string): string =>
    plainTextFromMarkdown(markdown, formTitleMarkup, formTitleCache, 'code');

export const removeRichTextTitleMarkdown = (markdown: string): string =>
    markdown.includes('\\*')
        ? plainTextFromMarkdown(
              markdown,
              markup,
              richTextTitleCache,
              'escapedAsterisks'
          )
        : removeMarkdown(markdown);
