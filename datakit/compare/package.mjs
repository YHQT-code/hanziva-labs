import { csvParserExports, packageStandalone } from '../package-standalone.mjs';

await packageStandalone({
  sourceURL: import.meta.url,
  usage: 'Usage: node datakit/compare/package.mjs OUTPUT.html',
  cssName: 'compare.css',
  filename: 'datakit-csv-compare.html',
  modules: [
    { path: 'parse.mjs', from: './parse.mjs', exports: csvParserExports, entry: 'parseCSV' },
    { path: 'compare.mjs', from: './compare.mjs', exports: [['function', 'compareCSV']], entry: 'compareCSV' },
    { path: 'messages.mjs', from: './messages.mjs', exports: [['const', 'compareMessages']], entry: 'compareMessages' },
  ],
});
