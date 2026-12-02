import { build } from 'esbuild';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = new URL('./', import.meta.url);
const output = new URL('.generated/', root);
mkdirSync(output, { recursive: true });
const entries = [
    ['src/main.ts', 'main', 'metafile.json'],
    [
        'src/richTextEditor.ts',
        'rich-text-editor',
        'rich-text-editor.metafile.json',
    ],
];
await Promise.all(
    entries.map(async ([entry, name, metadata]) => {
        const result = await build({
            absWorkingDir: fileURLToPath(root),
            entryPoints: [entry],
            bundle: true,
            format: 'esm',
            platform: 'browser',
            target: 'es2022',
            outfile: fileURLToPath(new URL(name + '.js', output)),
            sourcemap: true,
            metafile: true,
        });
        writeFileSync(
            new URL(metadata, output),
            JSON.stringify(result.metafile, null, 4) + '\n'
        );
    })
);
for (const filename of ['index.html', 'styles.css']) {
    copyFileSync(new URL(filename, root), new URL(filename, output));
}
const require = createRequire(import.meta.url);
copyFileSync(
    require.resolve('@miniextensions/sdk/react/rich-text.css'),
    new URL('rich-text-editor.css', output)
);
