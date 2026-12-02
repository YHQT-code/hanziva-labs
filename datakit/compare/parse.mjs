export const MAX_CSV_CHARS = 2 * 1024 * 1024;
export const MAX_CSV_ROWS = 20_000;
export const MAX_CSV_COLUMNS = 100;

const isLineBreak = character => character === '\r' || character === '\n';

export function parseCSV(text, locale = 'en') {
  const error = (english, chinese) => new Error(locale === 'zh-CN' ? chinese : english);
  if (typeof text !== 'string') throw error('Expected CSV text.', '需要 CSV 文本。');
  if (text.length > MAX_CSV_CHARS) {
    throw error('This CSV exceeds the 2,097,152-character limit.', '此 CSV 超过 2,097,152 个字符的上限。');
  }

  let offset = text.charCodeAt(0) === 0xFEFF ? 1 : 0;
  let line = 1;
  let headers;
  const rows = [];

  function readLineBreak() {
    if (text[offset] === '\r' && text[offset + 1] === '\n') offset += 1;
    offset += 1;
    line += 1;
  }

  function readQuotedField() {
    const firstLine = line;
    offset += 1;
    const start = offset;
    let hasDoubledQuote = false;

    while (offset < text.length) {
      if (text[offset] === '"') {
        if (text[offset + 1] === '"') {
          hasDoubledQuote = true;
          offset += 2;
          continue;
        }
        const field = text.slice(start, offset);
        offset += 1;
        return hasDoubledQuote ? field.replaceAll('""', '"') : field;
      }
      if (isLineBreak(text[offset])) readLineBreak();
      else offset += 1;
    }
    throw error(`A quoted CSV field on line ${firstLine} has no closing quote.`, `CSV 第 ${firstLine} 行的字段缺少结束引号。`);
  }

  function readUnquotedField() {
    const start = offset;
    while (offset < text.length && text[offset] !== ',' && !isLineBreak(text[offset])) {
      if (text[offset] === '"') {
        throw error(`Unexpected quote in a CSV field on line ${line}.`, `CSV 第 ${line} 行的字段中出现了意外的引号。`);
      }
      offset += 1;
    }
    return text.slice(start, offset);
  }

  function readRecord(firstLine) {
    const fields = [];
    const maxColumns = headers?.length ?? MAX_CSV_COLUMNS;

    for (;;) {
      if (fields.length === maxColumns) {
        if (headers) {
          throw error(`CSV row on line ${firstLine} has more than ${maxColumns} fields.`, `CSV 第 ${firstLine} 行超过 ${maxColumns} 个字段。`);
        }
        throw error(`The CSV header has more than ${MAX_CSV_COLUMNS} columns.`, `CSV 表头超过 ${MAX_CSV_COLUMNS} 列。`);
      }

      fields.push(text[offset] === '"' ? readQuotedField() : readUnquotedField());
      const delimiter = text[offset];

      if (delimiter === ',') {
        offset += 1;
        continue;
      }
      if (isLineBreak(delimiter)) readLineBreak();
      else if (offset < text.length) {
        throw error(`Unexpected text after a closing quote on line ${line}.`, `CSV 第 ${line} 行的结束引号后出现了意外的文本。`);
      }
      return fields;
    }
  }

  while (offset < text.length) {
    if (isLineBreak(text[offset])) {
      readLineBreak();
      continue;
    }
    if (rows.length === MAX_CSV_ROWS) {
      throw error('This CSV exceeds the 20,000-data-row limit.', '此 CSV 超过 20,000 条数据行的上限。');
    }

    const firstLine = line;
    const fields = readRecord(firstLine);
    if (!headers) {
      if (fields.some(field => !field.trim())) {
        throw error('The CSV header contains a blank column name.', 'CSV 表头含有空白列名。');
      }
      if (new Set(fields).size !== fields.length) {
        throw error('The CSV header contains duplicate column names.', 'CSV 表头含有重复列名。');
      }
      headers = fields;
    } else {
      if (fields.length !== headers.length) {
        throw error(
          `CSV row on line ${firstLine} has ${fields.length} fields. The header defines ${headers.length}.`,
          `CSV 第 ${firstLine} 行有 ${fields.length} 个字段，表头定义了 ${headers.length} 列。`,
        );
      }
      rows.push(fields);
    }
  }

  if (!headers) throw error('The CSV needs a header row.', 'CSV 缺少表头行。');
  return { headers, rows };
}
