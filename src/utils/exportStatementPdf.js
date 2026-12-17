import { formatPKR, formatDate } from '../data/store';

const toPdfSafeString = (val) =>
  String(val ?? '')
    .replace(/[^\x20-\x7E]/g, (ch) => {
      if (ch === '—' || ch === '–' || ch === '−') return '-';
      if (ch === '×') return 'x';
      if (ch === '’' || ch === '‘') return "'";
      if (ch === '“' || ch === '”') return '"';
      if (ch === '•') return '-';
      return ' ';
    });

const escapeForPdfLiteral = (cleanStr) =>
  cleanStr
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

const measureText = (rawText, size, bold = false) => {
  const s = toPdfSafeString(rawText);
  const factor = bold ? 0.51 : 0.47;
  return s.length * size * factor;
};

const wrapLineByWidth = (rawText, maxWidth, size, bold = false) => {
  const clean = toPdfSafeString(rawText).trim();
  if (!clean) return [''];
  if (measureText(clean, size, bold) <= maxWidth) return [clean];

  const words = clean.split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measureText(candidate, size, bold) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (measureText(word, size, bold) > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          const nextChunk = chunk + ch;
          if (measureText(nextChunk, size, bold) <= maxWidth) {
            chunk = nextChunk;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }

  if (current) lines.push(current);
  return lines;
};

function buildLandscapeStatementPdfBlob({
  title,
  companyName,
  companyAddress,
  companyPhone,
  partyLabel,
  partyName,
  partyAddress,
  partyPhone,
  accountCode,
  startDate,
  endDate,
  summaryBoxes,
  aging,
  columns,
  openingRow,
  rows,
  totalsRow
}) {
  // Landscape A4 (842 x 595 pt) with clean outer page margins
  const pageWidth = 842;
  const pageHeight = 595;
  const marginX = 36;
  const marginTop = 34;
  const marginBottom = 36;

  const contentX = marginX;
  const contentTopY = pageHeight - marginTop;
  const contentBottomY = marginBottom;
  const contentWidth = pageWidth - marginX * 2; // 770 pt

  const totalColW = columns.reduce((sum, c) => sum + c.width, 0);
  const tableCols = columns.map((c) => ({
    ...c,
    width: c.width * (contentWidth / totalColW)
  }));

  const pagesOps = [];

  const createPage = (pageIndex) => {
    const ops = [];
    let y = contentTopY;

    const setFill = ([r, g, b]) => ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    const setStroke = ([r, g, b]) => ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
    const setLineW = (w) => ops.push(`${w.toFixed(2)} w`);

    const rect = (x, topY, w, h, { fill = null, stroke = null, lineW = 0.65 } = {}) => {
      const bottomY = topY - h;
      setLineW(lineW);
      if (fill) {
        setFill(fill);
        ops.push(`${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
      }
      if (stroke) {
        setStroke(stroke);
        ops.push(`${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
      }
    };

    const hLine = (x1, x2, lineY, color = [0.78, 0.82, 0.88], lineW = 0.7) => {
      setStroke(color);
      setLineW(lineW);
      ops.push(`${x1.toFixed(2)} ${lineY.toFixed(2)} m ${x2.toFixed(2)} ${lineY.toFixed(2)} l S`);
    };

    const text = (
      raw,
      x,
      baselineY,
      {
        size = 8.5,
        bold = false,
        align = 'left',
        width = 0,
        color = [0.06, 0.09, 0.16]
      } = {}
    ) => {
      const clean = toPdfSafeString(raw);
      const font = bold ? '/F2' : '/F1';
      const w = measureText(clean, size, bold);
      let tx = x;
      if (align === 'right' && width > 0) {
        tx = x + width - w;
      } else if (align === 'center' && width > 0) {
        tx = x + (width - w) / 2;
      }
      const escaped = escapeForPdfLiteral(clean);
      setFill(color);
      ops.push(`BT ${font} ${size.toFixed(1)} Tf ${tx.toFixed(2)} ${baselineY.toFixed(2)} Td (${escaped}) Tj ET`);
    };

    // Left: Company Letterhead
    text(companyName, contentX, y - 10, { size: 12, bold: true, color: [0.06, 0.09, 0.16] });
    text(companyAddress, contentX, y - 22, { size: 8.2, color: [0.39, 0.45, 0.55] });
    if (companyPhone) {
      text(companyPhone, contentX, y - 33, { size: 8.2, color: [0.39, 0.45, 0.55] });
    }

    // Center: Statement Title, Date Range & Account ID
    const centerX = contentX + contentWidth * 0.28;
    const centerW = contentWidth * 0.34;
    text(title, centerX, y - 11, {
      size: 13.5,
      bold: true,
      align: 'center',
      width: centerW,
      color: [0.06, 0.09, 0.16]
    });
    text(`${formatDate(startDate)} - ${formatDate(endDate)}`, centerX, y - 24, {
      size: 8.5,
      bold: true,
      align: 'center',
      width: centerW,
      color: [0.28, 0.34, 0.44]
    });
    text(`Account: ${accountCode || '-'}`, centerX, y - 35, {
      size: 7.8,
      align: 'center',
      width: centerW,
      color: [0.45, 0.51, 0.6]
    });

    // Right: Bordered Summary Boxes
    const sumBoxW = 92;
    const sumStartX = contentX + contentWidth - sumBoxW * summaryBoxes.length;
    summaryBoxes.forEach((box, idx) => {
      const bx = sumStartX + idx * sumBoxW;
      rect(bx, y, sumBoxW, 18, {
        fill: [0.89, 0.91, 0.95],
        stroke: [0.62, 0.67, 0.75],
        lineW: 0.7
      });
      text(box.label, bx + 4, y - 12, {
        size: 7.5,
        bold: true,
        align: 'center',
        width: sumBoxW - 8,
        color: [0.15, 0.2, 0.28]
      });

      rect(bx, y - 18, sumBoxW, 23, {
        fill: [1, 1, 1],
        stroke: [0.62, 0.67, 0.75],
        lineW: 0.7
      });
      text(box.value, bx + 4, y - 32.5, {
        size: 8.6,
        bold: true,
        align: 'center',
        width: sumBoxW - 8,
        color: box.color || [0.06, 0.09, 0.16]
      });
    });

    y -= 50;
    hLine(contentX, contentX + contentWidth, y, [0.78, 0.82, 0.88], 0.75);
    y -= 13;

    // Left: Party Info
    text(partyLabel, contentX, y - 7, {
      size: 7.2,
      bold: true,
      color: [0.42, 0.48, 0.57]
    });
    text(partyName, contentX, y - 19, {
      size: 10.5,
      bold: true,
      color: [0.06, 0.09, 0.16]
    });
    let pY = y - 30;
    if (partyAddress) {
      text(partyAddress, contentX, pY, { size: 8, color: [0.39, 0.45, 0.55] });
      pY -= 10;
    }
    if (partyPhone) {
      text(partyPhone, contentX, pY, { size: 8, color: [0.39, 0.45, 0.55] });
    }

    // Right: Bordered Aging Grid
    const agingW = 68;
    const agingStartX = contentX + contentWidth - agingW * 4;
    const agingItems = [
      { label: '0-30', val: formatPKR(aging.d0_30) },
      { label: '31-60', val: formatPKR(aging.d31_60) },
      { label: '61-90', val: formatPKR(aging.d61_90) },
      { label: 'Over 90', val: formatPKR(aging.d90_plus) }
    ];
    agingItems.forEach((ag, idx) => {
      const ax = agingStartX + idx * agingW;
      rect(ax, y, agingW, 16, {
        fill: [0.89, 0.91, 0.95],
        stroke: [0.62, 0.67, 0.75],
        lineW: 0.7
      });
      text(ag.label, ax + 3, y - 11, {
        size: 7.5,
        bold: true,
        align: 'center',
        width: agingW - 6,
        color: [0.15, 0.2, 0.28]
      });

      rect(ax, y - 16, agingW, 19, {
        fill: [1, 1, 1],
        stroke: [0.62, 0.67, 0.75],
        lineW: 0.7
      });
      text(ag.val, ax + 3, y - 28.5, {
        size: 8.1,
        bold: true,
        align: 'center',
        width: agingW - 6,
        color: [0.06, 0.09, 0.16]
      });
    });

    y -= 48;

    const drawTableHeader = () => {
      const headerH = 22;
      rect(contentX, y, contentWidth, headerH, {
        fill: [0.89, 0.91, 0.95],
        stroke: [0.62, 0.67, 0.75],
        lineW: 0.75
      });
      let cx = contentX;
      tableCols.forEach((col) => {
        rect(cx, y, col.width, headerH, {
          fill: null,
          stroke: [0.62, 0.67, 0.75],
          lineW: 0.7
        });
        text(col.label, cx + 6, y - 14, {
          size: 8,
          bold: true,
          align: col.align || 'left',
          width: col.width - 12,
          color: [0.09, 0.13, 0.2]
        });
        cx += col.width;
      });
      y -= headerH;
    };

    const drawRow = (cells, { isOpening = false, isTotal = false } = {}) => {
      const lineLeading = 12;
      const cellLinesList = tableCols.map((col, idx) => {
        const raw = cells[idx] ?? '';
        const usableW = Math.max(20, col.width - 12);
        if (Array.isArray(raw)) {
          return raw.flatMap((line, lIdx) => {
            const isSub = idx === 3 && lIdx > 0;
            const sz = isSub ? 7.8 : 8.4;
            const bld = isSub ? false : true;
            const indentW = isSub ? usableW - 12 : usableW;
            return wrapLineByWidth(line, indentW, sz, bld).map((wrapped) => ({
              text: wrapped,
              isSub,
              size: sz,
              bold: bld
            }));
          });
        }
        const sz = isTotal ? 8.5 : 8.4;
        const bld = isOpening || isTotal || idx === 1 || idx === 6;
        return wrapLineByWidth(raw, usableW, sz, bld).map((wrapped) => ({
          text: wrapped,
          isSub: false,
          size: sz,
          bold: bld
        }));
      });

      const maxLines = Math.max(1, ...cellLinesList.map((arr) => arr.length));
      const rowH = maxLines * lineLeading + 9;

      if (y - rowH < contentBottomY + 18) {
        return false;
      }

      const bg = isTotal
        ? [0.94, 0.95, 0.98]
        : isOpening
        ? [0.985, 0.99, 0.996]
        : [1, 1, 1];

      rect(contentX, y, contentWidth, rowH, {
        fill: bg,
        stroke: [0.68, 0.72, 0.79],
        lineW: isTotal ? 0.8 : 0.65
      });

      let cx = contentX;
      tableCols.forEach((col, cIdx) => {
        rect(cx, y, col.width, rowH, {
          fill: null,
          stroke: [0.68, 0.72, 0.79],
          lineW: 0.65
        });

        const lines = cellLinesList[cIdx];
        lines.forEach((ln, lIdx) => {
          let color = [0.1, 0.14, 0.21];
          if (ln.isSub) {
            color = [0.39, 0.45, 0.55];
          } else if (cIdx === 2) {
            color = [0.35, 0.41, 0.5];
          } else if (col.accentColor) {
            const valStr = String(cells[cIdx] ?? '').trim();
            if (valStr && valStr !== '-') {
              color = col.accentColor;
            }
          }
          if (isTotal) {
            color = [0.06, 0.09, 0.16];
          }

          const leftPad = ln.isSub ? 15 : 6;
          const boxW = ln.isSub ? col.width - 21 : col.width - 12;

          text(ln.text, cx + leftPad, y - 12 - lIdx * lineLeading, {
            size: ln.size,
            bold: ln.bold,
            align: col.align || 'left',
            width: boxW,
            color
          });
        });

        cx += col.width;
      });

      y -= rowH;
      return true;
    };

    const drawFooter = (totalPages) => {
      const fy = contentBottomY - 12;
      text(`Page ${pageIndex + 1} of ${totalPages}`, contentX, fy, {
        size: 7.5,
        align: 'right',
        width: contentWidth,
        color: [0.45, 0.51, 0.6]
      });
    };

    drawTableHeader();
    return { ops, drawRow, drawFooter };
  };

  let pages = [createPage(0)];
  let currentPage = pages[pages.length - 1];

  const ensureSpaceAndDraw = (cells, opts) => {
    if (!currentPage.drawRow(cells, opts)) {
      currentPage = createPage(pages.length);
      pages.push(currentPage);
      currentPage.drawRow(cells, opts);
    }
  };

  if (openingRow) {
    ensureSpaceAndDraw(openingRow, { isOpening: true });
  }

  rows.forEach((r) => {
    ensureSpaceAndDraw(r, {});
  });

  if (totalsRow) {
    ensureSpaceAndDraw(totalsRow, { isTotal: true });
  }

  const totalPages = pages.length;
  pages.forEach((p) => p.drawFooter(totalPages));

  const streamStrings = pages.map((p) => p.ops.join('\n'));

  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj('');
  const pagesId = addObj('');
  const fontRegId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageObjIds = streamStrings.map((st) => {
    const contentId = addObj(`<< /Length ${st.length} >>\nstream\n${st}\nendstream`);
    return addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontRegId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
  });

  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`;
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];

  objects.forEach((objBody, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objBody}\nendobj\n`;
  });

  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

export function downloadStatementPdf(options) {
  const blob = buildLandscapeStatementPdfBlob(options);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = options.fileName || 'statement.pdf';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}