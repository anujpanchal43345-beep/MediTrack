function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Prevent CSV formula injection in spreadsheet tools
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const headerLine = headers.map((h) => sanitizeCsvCell(h.label)).join(',');
  const dataLines = rows.map((row) =>
    headers.map((h) => sanitizeCsvCell(row[h.key])).join(',')
  );
  return [headerLine, ...dataLines].join('\r\n');
}

module.exports = { sanitizeCsvCell, toCsv };
