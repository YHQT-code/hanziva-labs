import { csvParserExports, packageStandalone } from '../package-standalone.mjs';

await packageStandalone({
  sourceURL: import.meta.url,
  usage: 'Usage: node datakit/join/package.mjs OUTPUT.html',
  cssName: 'join.css',
  filename: 'datakit-csv-join-audit.html',
  modules: [
    { path: '../compare/parse.mjs', from: '../compare/parse.mjs', exports: csvParserExports, entry: 'parseCSV' },
    { path: 'audit.mjs', from: './audit.mjs', exports: [['function', 'auditCSVJoin']], entry: 'auditCSVJoin' },
    { path: 'messages.mjs', from: './messages.mjs', exports: [['const', 'joinMessages']], entry: 'joinMessages' },
  ],
});
