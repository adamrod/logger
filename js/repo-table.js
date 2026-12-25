import { parseCsv } from './csv.js';
import { readFile } from './github.js';
import { getSettings } from './settings.js';

export function createRepoTable({ path, numbers = [], key }) {
  const parse = (text) => parseCsv(text, numbers);
  let rows = parse(localStorage.getItem(key) ?? '');

  return {
    getRows: () => rows,
    async load() {
      const file = await readFile(getSettings(), path);
      if (!file) return;
      localStorage.setItem(key, file.text);
      rows = parse(file.text);
    },
  };
}
