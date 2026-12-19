export class CsvSyntaxError extends Error {
  readonly line: number;

  constructor(line: number, message: string) {
    super(message);
    this.line = line;
  }
}

export function parseCsv(contents: string) {
  const rows: { line: number; cells: string[] }[] = [];
  let line = 1;
  let rowLine = 1;
  let cells: string[] = [];
  let cell = "";
  let state: "plain" | "quoted" | "closed" = "plain";
  const text = contents.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");

  function finishCell() {
    cells.push(cell);
    state = "plain";
    cell = "";
  }

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (state === "quoted") {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        state = "closed";
      } else {
        cell += char;
        if (char === "\n") line++;
      }
    } else if (char === ",") {
      finishCell();
    } else if (char === "\n") {
      finishCell();
      rows.push({ line: rowLine, cells });
      cells = [];
      rowLine = ++line;
    } else if (state === "closed" || (char === '"' && cell)) {
      throw new CsvSyntaxError(line, "Unexpected character in quoted CSV field.");
    } else if (char === '"') {
      state = "quoted";
    } else if (char === "\r") {
      throw new CsvSyntaxError(line, "Use LF or CRLF line endings.");
    } else {
      cell += char;
    }
  }
  if (state === "quoted") throw new CsvSyntaxError(rowLine, "Unclosed quoted CSV field.");
  if (cells.length || cell || state === "closed") {
    finishCell();
    rows.push({ line: rowLine, cells });
  }
  return rows;
}
