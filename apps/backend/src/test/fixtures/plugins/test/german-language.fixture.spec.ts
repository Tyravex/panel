import * as yauzl from 'yauzl';

import { inspectPluginZip } from '@/modules/plugins/package/plugin-zip-reader';
import { createTestZip } from '@/test/helpers/create-test-zip';
import { createGermanLanguageZip } from '../german-language.fixture';

function readArchive(archive: Buffer): Promise<Map<string, Buffer>> {
    return new Promise((resolve, reject) => {
        yauzl.fromBuffer(archive, { lazyEntries: true }, (error, zip) => {
            if (error || !zip) {
                reject(error ?? new Error('Missing ZIP reader.'));
                return;
            }

            const files = new Map<string, Buffer>();
            const fail = (reason: Error) => {
                zip.close();
                reject(reason);
            };

            zip.on('error', fail);
            zip.on('end', () => resolve(files));
            zip.on('entry', (entry: yauzl.Entry) => {
                zip.openReadStream(entry, (streamError, stream) => {
                    if (streamError || !stream) {
                        fail(streamError ?? new Error('Missing ZIP entry stream.'));
                        return;
                    }

                    const chunks: Buffer[] = [];
                    stream.on('error', fail);
                    stream.on('data', (chunk: Buffer) => chunks.push(chunk));
                    stream.on('end', () => {
                        files.set(entry.fileName, Buffer.concat(chunks));
                        zip.readEntry();
                    });
                });
            });
            zip.readEntry();
        });
    });
}

describe('German language package fixture', () => {
    it('passes the real package validator with all 19 declared translation files', async () => {
        const { manifest, entries } = await inspectPluginZip(createGermanLanguageZip());

        expect(manifest).toMatchObject({
            id: 'tyravex.language.german',
            type: 'language',
            version: '1.0.0',
            language: { code: 'de', name: 'German', nativeName: 'Deutsch' },
        });
        if (manifest.type !== 'language') throw new Error('Expected language fixture.');

        expect(manifest.translations.files).toHaveLength(19);
        expect(entries).toHaveLength(20);
        expect(entries.map((entry) => entry.path).sort()).toEqual([
            'manifest.json',
            ...manifest.translations.files!.map((path) => path.slice(2)),
        ].sort());
        expect(entries.every((entry) => entry.kind === 'file')).toBe(true);
    });

    it('preserves German UTF-8 values and case-sensitive legacy section names', async () => {
        const files = await readArchive(createGermanLanguageZip());
        const decoder = new TextDecoder('utf-8', { fatal: true });

        for (const [path, content] of files) {
            if (path === 'manifest.json') continue;
            const section = path.slice('locales/'.length, -'.json'.length);
            expect(Object.keys(JSON.parse(decoder.decode(content)))).toEqual([section]);
        }

        expect(JSON.parse(decoder.decode(files.get('locales/common.json')))).toMatchObject({
            common: { back: 'Zurück', close: 'Schließen', confirm: 'Bestätigen' },
        });
        expect(files.has('locales/Navbar.json')).toBe(true);
        expect(files.has('locales/navbar.json')).toBe(false);
        expect(files.has('locales/servers.json')).toBe(true);
    });

    it('produces reproducible archives regardless of input insertion order', async () => {
        expect(createGermanLanguageZip()).toEqual(createGermanLanguageZip());

        const files = { 'z.json': '{"value":"Zurück"}', 'a.json': '{}' };
        const reversed = Object.fromEntries(Object.entries(files).reverse());
        const archive = createTestZip(files);

        expect(archive).toEqual(createTestZip(reversed));
        expect(await readArchive(archive)).toEqual(new Map([
            ['a.json', Buffer.from(files['a.json'], 'utf8')],
            ['z.json', Buffer.from(files['z.json'], 'utf8')],
        ]));
    });
});
