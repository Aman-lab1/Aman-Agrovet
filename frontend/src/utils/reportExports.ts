import type {
  EggProductionRecord,
  EggSaleRecord,
  EggSalesSummary,
  FeedConsumptionRecord,
  FlockBatch,
  MortalityRecord,
} from '../types';
import {
  computeBatchPerformanceKpis,
  formatNumber,
  formatPercent,
  getTodayIsoDate,
} from './flockMath';

export type ReportTab = 'eggs' | 'feed' | 'mortality';

export interface FeedReportRow {
  houseId: number;
  houseName: string;
  birdSex: 'female' | 'male';
  feedReceivedKg: number;
  feedGivenKg: number;
  remainingStockKg: number | null;
  hasInwardEntries: boolean;
  isClosedBatch: boolean;
  gramsPerBird: number;
}

export interface ReportExportContext {
  rangeLabel: string;
  startDateLabel: string;
  endDateLabel: string;
  houseLabel: string;
  batchLabel: string;
  batchSlug?: string;
  initialHousedFemales?: number;
  eggRecords: EggProductionRecord[];
  eggSales: EggSaleRecord[];
  eggSalesSummary: EggSalesSummary | null;
  feedReportRows: FeedReportRow[];
  feedConsumption: FeedConsumptionRecord[];
  mortalityRecords: MortalityRecord[];
  batchMap: Map<number, FlockBatch>;
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) on non-numeric strings.
 */
export function sanitizeFormulaCell(value: string | number | null | undefined): string | number {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return value;
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str) && !/^-?\d+(\.\d+)?$/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const safe = String(sanitizeFormulaCell(value));
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function triggerCsvDownload(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportReportCsv(activeTab: ReportTab, ctx: ReportExportContext): void {
  const dateStamp = getTodayIsoDate();
  const prefix = ctx.batchSlug ? `aman-agrovet-${ctx.batchSlug}` : 'aman-agrovet';

  if (activeTab === 'eggs') {
    triggerCsvDownload(
      `${prefix}-eggs-report-${dateStamp}.csv`,
      [
        'Date',
        'House',
        'Batch',
        'Hatching (HE)',
        'Commercial',
        'Jumbo',
        'Crack',
        'Kacha',
        'Total Eggs',
        'HE %',
        'HD %',
      ],
      ctx.eggRecords.map((r) => [
        r.collectionDate,
        r.houseName,
        r.batchCode,
        r.hatchingEggs,
        r.commercialEggs,
        r.jumboEggs,
        r.crackEggs,
        r.kachaEggs,
        r.totalEggs,
        formatPercent(r.hatchingEggs, r.totalEggs),
        formatPercent(r.totalEggs, r.openingLiveFemales),
      ]),
    );
    return;
  }

  if (activeTab === 'feed') {
    triggerCsvDownload(
      `${prefix}-feed-report-${dateStamp}.csv`,
      [
        'House',
        'Bird Sex',
        'Feed Received (kg)',
        'Feed Given (kg)',
        'Remaining Stock (kg)',
        'Avg g/bird',
      ],
      ctx.feedReportRows.map((r) => [
        r.houseName,
        r.birdSex === 'female' ? 'Female' : 'Male',
        r.feedReceivedKg.toFixed(2),
        r.feedGivenKg.toFixed(2),
        r.remainingStockKg === null ? 'No inward logged' : r.remainingStockKg.toFixed(2),
        r.gramsPerBird.toFixed(2),
      ]),
    );
    return;
  }

  triggerCsvDownload(
    `${prefix}-mortality-report-${dateStamp}.csv`,
    [
      'Date',
      'House',
      'Batch',
      'Female Mortality',
      'Female Culls',
      'Male Mortality',
      'Male Culls',
      'Total Depletion',
      'Depletion %',
    ],
    ctx.mortalityRecords.map((r) => {
      const batch = ctx.batchMap.get(r.batchId);
      const totalInitial = batch ? batch.initialFemales + batch.initialMales : 0;
      const totalDepletion = r.totalFemaleDepletion + r.totalMaleDepletion;
      return [
        r.mortalityDate,
        r.houseName,
        r.batchCode,
        r.femaleMortality,
        r.femaleCulls,
        r.maleMortality,
        r.maleCulls,
        totalDepletion,
        formatPercent(totalDepletion, totalInitial),
      ];
    }),
  );
}

/**
 * Dynamically imports SheetJS (`xlsx`) and builds a sanitized multi-sheet Excel workbook.
 */
export async function exportReportExcel(ctx: ReportExportContext): Promise<void> {
  const XLSX = await import('xlsx');

  const sanitizeMatrix = (rows: (string | number | null | undefined)[][]) =>
    rows.map((row) => row.map((cell) => sanitizeFormulaCell(cell)));

  const eggTotals = ctx.eggRecords.reduce(
    (acc, r) => ({
      hatching: acc.hatching + r.hatchingEggs,
      commercial: acc.commercial + r.commercialEggs,
      jumbo: acc.jumbo + r.jumboEggs,
      crack: acc.crack + r.crackEggs,
      kacha: acc.kacha + r.kachaEggs,
      total: acc.total + r.totalEggs,
    }),
    { hatching: 0, commercial: 0, jumbo: 0, crack: 0, kacha: 0, total: 0 },
  );

  const totalFeedReceived = ctx.feedReportRows.reduce((a, r) => a + r.feedReceivedKg, 0);
  const totalFeedGiven = ctx.feedReportRows.reduce((a, r) => a + r.feedGivenKg, 0);
  const hasAnyRemaining = ctx.feedReportRows.some((r) => r.remainingStockKg !== null);
  const totalFeedRemaining = ctx.feedReportRows.reduce(
    (a, r) => a + (r.remainingStockKg ?? 0),
    0,
  );
  const totalDepletion = ctx.mortalityRecords.reduce(
    (a, r) => a + r.totalFemaleDepletion + r.totalMaleDepletion,
    0,
  );

  const femaleFeedKg = ctx.feedConsumption
    .filter((c) => c.birdSex === 'female')
    .reduce((a, c) => a + Number(c.quantityKg), 0);
  const maleFeedKg = ctx.feedConsumption
    .filter((c) => c.birdSex === 'male')
    .reduce((a, c) => a + Number(c.quantityKg), 0);
  const performanceKpis = computeBatchPerformanceKpis({
    femaleFeedKg,
    maleFeedKg,
    totalEggs: eggTotals.total,
    totalHe: eggTotals.hatching,
    initialHousedFemales: ctx.initialHousedFemales ?? 0,
  });

  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary
  const summaryRows = sanitizeMatrix([
    ['AMAN Agrovet — Operations Report Summary'],
    ['Generated On', getTodayIsoDate()],
    ['Batch Filter', ctx.batchLabel],
    ['House Filter', ctx.houseLabel],
    ['Date Range', `${ctx.rangeLabel} (${ctx.startDateLabel} to ${ctx.endDateLabel})`],
    [],
    ['KPI Metric', 'Value'],
    ['Hatching Eggs (HE)', eggTotals.hatching],
    ['Total Eggs Collected', eggTotals.total],
    ['Commercial + Jumbo Eggs', eggTotals.commercial + eggTotals.jumbo],
    ['Reject (Crack + Kacha) Eggs', eggTotals.crack + eggTotals.kacha],
    ['HE % (Period)', formatPercent(eggTotals.hatching, eggTotals.total)],
    ['HE Produced (Period)', ctx.eggSalesSummary?.periodHeProduced ?? eggTotals.hatching],
    ['HE Dispatched (Period)', ctx.eggSalesSummary?.periodHeDispatched ?? 0],
    ['Remaining HE Stock', ctx.eggSalesSummary?.remainingHeStock ?? 0],
    ['Feed Received in Period (kg)', Number(totalFeedReceived.toFixed(2))],
    ['Feed Given in Period (kg)', Number(totalFeedGiven.toFixed(2))],
    [
      'Remaining Feed Stock (kg)',
      hasAnyRemaining ? Number(totalFeedRemaining.toFixed(2)) : 'No inward logged',
    ],
    ['Total Mortality & Culls (Period)', totalDepletion],
    [],
    ['Batch Performance Summary', 'Value'],
    ...performanceKpis.map((k) => [k.label, k.value]),
  ]);
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 32 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Sheet 2: Eggs
  const eggsRows = sanitizeMatrix([
    [
      'Date',
      'House',
      'Batch',
      'Hatching (HE)',
      'Commercial',
      'Jumbo',
      'Crack',
      'Kacha',
      'Total Eggs',
      'HE %',
      'HD %',
    ],
    ...ctx.eggRecords.map((r) => [
      r.collectionDate,
      r.houseName,
      r.batchCode,
      r.hatchingEggs,
      r.commercialEggs,
      r.jumboEggs,
      r.crackEggs,
      r.kachaEggs,
      r.totalEggs,
      formatPercent(r.hatchingEggs, r.totalEggs),
      formatPercent(r.totalEggs, r.openingLiveFemales),
    ]),
  ]);
  const wsEggs = XLSX.utils.aoa_to_sheet(eggsRows);
  wsEggs['!cols'] = [
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(wb, wsEggs, 'Eggs');

  // Sheet 3: HE Dispatches
  const salesRows = sanitizeMatrix([
    ['Total HE Produced', ctx.eggSalesSummary?.totalHeProduced ?? 0],
    ['Total HE Dispatched', ctx.eggSalesSummary?.totalHeDispatched ?? 0],
    ['Remaining HE Stock', ctx.eggSalesSummary?.remainingHeStock ?? 0],
    [],
    ['Date', 'House', 'Quantity (HE)', 'Vehicle Number', 'Buyer / Party', 'Notes'],
    ...ctx.eggSales.map((s) => [
      s.saleDate,
      s.houseName || 'Farm-Wide',
      s.quantity,
      s.vehicleNumber || '',
      s.buyerParty || '',
      s.notes || '',
    ]),
  ]);
  const wsSales = XLSX.utils.aoa_to_sheet(salesRows);
  wsSales['!cols'] = [
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 22 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSales, 'HE Dispatches');

  // Sheet 4: Feed
  const feedRows = sanitizeMatrix([
    [
      'House',
      'Bird Sex',
      'Feed Received (kg)',
      'Feed Given (kg)',
      'Remaining Stock (kg)',
      'Avg g/bird',
    ],
    ...ctx.feedReportRows.map((r) => [
      r.houseName,
      r.birdSex === 'female' ? 'Female' : 'Male',
      Number(r.feedReceivedKg.toFixed(2)),
      Number(r.feedGivenKg.toFixed(2)),
      r.remainingStockKg === null ? 'No inward logged' : Number(r.remainingStockKg.toFixed(2)),
      Number(r.gramsPerBird.toFixed(2)),
    ]),
  ]);
  const wsFeed = XLSX.utils.aoa_to_sheet(feedRows);
  wsFeed['!cols'] = [
    { wch: 16 },
    { wch: 12 },
    { wch: 18 },
    { wch: 16 },
    { wch: 20 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFeed, 'Feed');

  // Sheet 5: Mortality & Culls
  const mortRows = sanitizeMatrix([
    [
      'Date',
      'House',
      'Batch',
      'Female Mortality',
      'Female Culls',
      'Male Mortality',
      'Male Culls',
      'Total Depletion',
      'Depletion %',
    ],
    ...ctx.mortalityRecords.map((r) => {
      const batch = ctx.batchMap.get(r.batchId);
      const initialTotal = batch ? batch.initialFemales + batch.initialMales : 0;
      const dep = r.totalFemaleDepletion + r.totalMaleDepletion;
      return [
        r.mortalityDate,
        r.houseName,
        r.batchCode,
        r.femaleMortality,
        r.femaleCulls,
        r.maleMortality,
        r.maleCulls,
        dep,
        formatPercent(dep, initialTotal),
      ];
    }),
  ]);
  const wsMort = XLSX.utils.aoa_to_sheet(mortRows);
  wsMort['!cols'] = [
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 15 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMort, 'Mortality & Culls');

  const safeStart = ctx.startDateLabel.replace(/[^0-9A-Za-z-]/g, '');
  const safeEnd = ctx.endDateLabel.replace(/[^0-9A-Za-z-]/g, '');
  const filename = ctx.batchSlug
    ? `aman-agrovet-${ctx.batchSlug}-report.xlsx`
    : `aman-agrovet-report-${safeStart}-to-${safeEnd}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * Dynamically imports `jspdf` and `jspdf-autotable` to generate a branded AMAN Agrovet PDF
 * for the currently active report tab.
 */
export async function exportReportPdf(
  activeTab: ReportTab,
  ctx: ReportExportContext,
): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({
    orientation: activeTab === 'eggs' ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const forestGreen: [number, number, number] = [22, 101, 52]; // #166534
  const slateText: [number, number, number] = [15, 23, 42];
  const mutedText: [number, number, number] = [71, 85, 105];

  const tabTitles: Record<ReportTab, string> = {
    eggs: 'Eggs & HE Dispatches Report',
    feed: 'Feed Balance & Consumption (kg) Report',
    mortality: 'Mortality & Culls Report',
  };

  // Top Brand Header
  doc.setFillColor(...forestGreen);
  doc.rect(0, 0, pageWidth, 58, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('AMAN AGROVET', 36, 26);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(tabTitles[activeTab], 36, 43);

  doc.setFontSize(9);
  doc.text(`Generated: ${getTodayIsoDate()} | ${ctx.batchLabel}`, pageWidth - 36, 26, {
    align: 'right',
  });
  doc.text(
    `${ctx.rangeLabel} (${ctx.startDateLabel} to ${ctx.endDateLabel}) | ${ctx.houseLabel}`,
    pageWidth - 36,
    43,
    { align: 'right' },
  );

  // KPI Summary Strip
  doc.setTextColor(...slateText);
  let startY = 76;

  if (activeTab === 'eggs') {
    const totals = ctx.eggRecords.reduce(
      (acc, r) => ({
        he: acc.he + r.hatchingEggs,
        com: acc.com + r.commercialEggs + r.jumboEggs,
        rej: acc.rej + r.crackEggs + r.kachaEggs,
        total: acc.total + r.totalEggs,
      }),
      { he: 0, com: 0, rej: 0, total: 0 },
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      `Hatching (HE): ${formatNumber(totals.he)} (${formatPercent(totals.he, totals.total)})   |   Total Eggs: ${formatNumber(totals.total)}   |   Com+Jumbo: ${formatNumber(totals.com)}   |   Reject: ${formatNumber(totals.rej)}   |   Remaining HE Stock: ${formatNumber(ctx.eggSalesSummary?.remainingHeStock ?? 0)}`,
      36,
      startY,
    );
    startY += 16;

    autoTable(doc, {
      startY,
      head: [
        [
          'Date',
          'House / Batch',
          'HE',
          'Commercial',
          'Jumbo',
          'Crack',
          'Kacha',
          'Total',
          'HE %',
          'HD %',
        ],
      ],
      body:
        ctx.eggRecords.length === 0
          ? [['—', 'No egg production records in selected range', '', '', '', '', '', '', '', '']]
          : ctx.eggRecords.map((r) => [
              r.collectionDate,
              `${r.houseName} (${r.batchCode})`,
              formatNumber(r.hatchingEggs),
              formatNumber(r.commercialEggs),
              formatNumber(r.jumboEggs),
              formatNumber(r.crackEggs),
              formatNumber(r.kachaEggs),
              formatNumber(r.totalEggs),
              formatPercent(r.hatchingEggs, r.totalEggs),
              formatPercent(r.totalEggs, r.openingLiveFemales),
            ]),
      headStyles: { fillColor: forestGreen, textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8, textColor: slateText },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 36, right: 36, bottom: 40 },
    });

    const afterEggsY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY + 40;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...slateText);
    doc.text('HE Dispatches (Egg Sell)', 36, afterEggsY + 22);

    autoTable(doc, {
      startY: afterEggsY + 30,
      head: [['Date', 'House', 'Quantity (HE)', 'Vehicle', 'Buyer / Party', 'Notes']],
      body:
        ctx.eggSales.length === 0
          ? [['—', 'No HE dispatches in selected range', '', '', '', '']]
          : ctx.eggSales.map((s) => [
              s.saleDate,
              s.houseName || 'Farm-Wide',
              formatNumber(s.quantity),
              s.vehicleNumber || '—',
              s.buyerParty || '—',
              s.notes || '—',
            ]),
      headStyles: { fillColor: forestGreen, textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8, textColor: slateText },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 36, right: 36, bottom: 40 },
    });
    const afterSalesY =
      (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ??
      afterEggsY + 60;
    const pdfFemaleFeed = ctx.feedConsumption
      .filter((c) => c.birdSex === 'female')
      .reduce((a, c) => a + Number(c.quantityKg), 0);
    const pdfMaleFeed = ctx.feedConsumption
      .filter((c) => c.birdSex === 'male')
      .reduce((a, c) => a + Number(c.quantityKg), 0);
    const pdfPerfKpis = computeBatchPerformanceKpis({
      femaleFeedKg: pdfFemaleFeed,
      maleFeedKg: pdfMaleFeed,
      totalEggs: totals.total,
      totalHe: totals.he,
      initialHousedFemales: ctx.initialHousedFemales ?? 0,
    });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...forestGreen);
    doc.text('Batch Performance Summary', 36, afterSalesY + 22);

    autoTable(doc, {
      startY: afterSalesY + 30,
      head: [['Performance KPI', 'Value']],
      body: pdfPerfKpis.map((k) => [k.label, k.value]),
      headStyles: { fillColor: forestGreen, textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8, textColor: slateText },
      alternateRowStyles: { fillColor: [240, 253, 244] },
      margin: { left: 36, right: 36, bottom: 40 },
    });
  } else if (activeTab === 'feed') {
    const totalRec = ctx.feedReportRows.reduce((a, r) => a + r.feedReceivedKg, 0);
    const totalGiven = ctx.feedReportRows.reduce((a, r) => a + r.feedGivenKg, 0);
    const hasAnyRem = ctx.feedReportRows.some((r) => r.remainingStockKg !== null);
    const totalRem = ctx.feedReportRows.reduce((a, r) => a + (r.remainingStockKg ?? 0), 0);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      `Received: ${totalRec.toFixed(2)} kg   |   Given: ${totalGiven.toFixed(2)} kg   |   Remaining Stock: ${hasAnyRem ? `${totalRem.toFixed(2)} kg` : 'No inward logged'}`,
      36,
      startY,
    );
    startY += 16;

    autoTable(doc, {
      startY,
      head: [
        [
          'House',
          'Bird Sex',
          'Feed Received (kg)',
          'Feed Given (kg)',
          'Remaining Stock (kg)',
          'Avg g/bird',
        ],
      ],
      body:
        ctx.feedReportRows.length === 0
          ? [['—', 'No feed balance rows available', '', '', '', '']]
          : ctx.feedReportRows.map((r) => [
              r.houseName,
              r.birdSex === 'female' ? 'Female' : 'Male',
              r.feedReceivedKg.toFixed(2),
              r.feedGivenKg.toFixed(2),
              r.remainingStockKg === null ? '— (No inward)' : r.remainingStockKg.toFixed(2),
              r.gramsPerBird > 0 ? `${r.gramsPerBird.toFixed(1)} g` : '—',
            ]),
      headStyles: { fillColor: forestGreen, textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: slateText },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 36, right: 36, bottom: 40 },
    });
  } else {
    const tot = ctx.mortalityRecords.reduce(
      (a, r) => ({
        fMort: a.fMort + r.femaleMortality,
        fCull: a.fCull + r.femaleCulls,
        mMort: a.mMort + r.maleMortality,
        mCull: a.mCull + r.maleCulls,
        total: a.total + r.totalFemaleDepletion + r.totalMaleDepletion,
      }),
      { fMort: 0, fCull: 0, mMort: 0, mCull: 0, total: 0 },
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      `Total Depletion: ${formatNumber(tot.total)}   |   Female: ${tot.fMort} mort / ${tot.fCull} culls   |   Male: ${tot.mMort} mort / ${tot.mCull} culls`,
      36,
      startY,
    );
    startY += 16;

    autoTable(doc, {
      startY,
      head: [
        [
          'Date',
          'House / Batch',
          'F Mort',
          'F Culls',
          'M Mort',
          'M Culls',
          'Total',
          'Depletion %',
        ],
      ],
      body:
        ctx.mortalityRecords.length === 0
          ? [['—', 'No mortality or cull records in selected range', '', '', '', '', '', '']]
          : ctx.mortalityRecords.map((r) => {
              const batch = ctx.batchMap.get(r.batchId);
              const init = batch ? batch.initialFemales + batch.initialMales : 0;
              const dep = r.totalFemaleDepletion + r.totalMaleDepletion;
              return [
                r.mortalityDate,
                `${r.houseName} (${r.batchCode})`,
                String(r.femaleMortality),
                String(r.femaleCulls),
                String(r.maleMortality),
                String(r.maleCulls),
                String(dep),
                formatPercent(dep, init),
              ];
            }),
      headStyles: { fillColor: forestGreen, textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: slateText },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 36, right: 36, bottom: 40 },
    });
  }

  // Page Numbers Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...mutedText);
    doc.text(
      'AMAN Agrovet V3 · Confidential Operations Report',
      36,
      pageHeight - 18,
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 36, pageHeight - 18, {
      align: 'right',
    });
  }

  const safeStart = ctx.startDateLabel.replace(/[^0-9A-Za-z-]/g, '');
  const safeEnd = ctx.endDateLabel.replace(/[^0-9A-Za-z-]/g, '');
  const filename = ctx.batchSlug
    ? `aman-agrovet-${ctx.batchSlug}-${activeTab}-report.pdf`
    : `aman-agrovet-${activeTab}-${safeStart}-to-${safeEnd}.pdf`;
  doc.save(filename);
}
