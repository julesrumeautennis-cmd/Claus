import { unzipSync } from './vendor/fflate.js';

export async function readExport(file) {
  const limit = 12 * 1024 * 1024;
  if (file.size > limit)
    throw Error(
      'Le fichier dépasse 12 Mo. Exportez la discussion sans médias ou collez un extrait.',
    );
  if (/\.txt$/i.test(file.name)) return file.text();
  if (!/\.zip$/i.test(file.name))
    throw Error('Choisissez un fichier TXT ou ZIP, ou utilisez « Coller ».');
  const data = new Uint8Array(await file.arrayBuffer());
  let entries;
  try {
    let bytes = 0,
      count = 0;
    entries = unzipSync(data, {
      filter: (e) => {
        if (!/\.txt$/i.test(e.name) || /(?:^|\/)__MACOSX\/|(?:^|\/)\._/.test(e.name)) return false;
        bytes += e.originalSize;
        if (bytes > limit || ++count > 12) throw Error();
        return true;
      },
    });
  } catch {
    throw Error(
      'Archive illisible ou trop volumineuse. Sélectionnez directement le fichier TXT de la discussion.',
    );
  }
  const names = Object.keys(entries),
    preferred = names.filter((n) => /(?:^|\/)_chat\.txt$/i.test(n));
  const selected = preferred.length === 1 ? preferred[0] : names.length === 1 ? names[0] : '';
  if (!selected)
    throw Error('Sélectionnez un ZIP contenant une discussion ou extrayez son fichier TXT.');
  return new TextDecoder().decode(entries[selected]);
}
