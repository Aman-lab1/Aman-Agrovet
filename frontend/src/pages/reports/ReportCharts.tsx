import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  EggProductionRecord,
  FeedConsumptionRecord,
  FlockBatch,
  MortalityRecord,
} from '../../types';
import { formatNumber } from '../../utils/flockMath';
import type { FeedReportRow } from '../../utils/reportExports';

function shortDate(iso: string): string {
  // YYYY-MM-DD -> MM-DD
  return iso.length >= 10 ? iso.slice(5) : iso;
}

function ChartCard({
  title,
  subtitle,
  isEmpty,
  emptyMessage = 'No data available for the selected date range and house.',
  children,
}: {
  title: string;
  subtitle: string;
  isEmpty: boolean;
  emptyMessage?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-5">
      <div className="mb-3">
        <h3 className="font-display text-sm font-bold text-foreground">{title}</h3>
        <p className="text-[11px] text-muted">{subtitle}</p>
      </div>
      {isEmpty ? (
        <div className="flex h-52 items-center justify-center rounded-lg border border-dashed border-border bg-background px-4 text-center text-xs text-muted">
          {emptyMessage}
        </div>
      ) : (
        <div className="h-64 w-full sm:h-72">{children}</div>
      )}
    </section>
  );
}

interface EggChartPoint {
  date: string;
  label: string;
  he: number;
  commercial: number;
  jumbo: number;
  comJumbo: number;
  crack: number;
  kacha: number;
  reject: number;
  total: number;
  hdPct: number;
  hePct: number;
}

function EggsBarTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: EggChartPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-surface p-3 text-xs shadow-md">
      <p className="font-mono font-bold text-foreground">{pt.date}</p>
      <div className="mt-1.5 space-y-0.5 font-mono text-[11px]">
        <p className="flex justify-between gap-4 text-primary">
          <span>Hatching (HE):</span>
          <strong>{formatNumber(pt.he)}</strong>
        </p>
        <p className="flex justify-between gap-4 text-foreground">
          <span>Commercial:</span>
          <span>{formatNumber(pt.commercial)}</span>
        </p>
        <p className="flex justify-between gap-4 text-foreground">
          <span>Jumbo:</span>
          <span>{formatNumber(pt.jumbo)}</span>
        </p>
        <p className="flex justify-between gap-4 text-status-alert">
          <span>Crack:</span>
          <span>{formatNumber(pt.crack)}</span>
        </p>
        <p className="flex justify-between gap-4 text-status-alert">
          <span>Kacha:</span>
          <span>{formatNumber(pt.kacha)}</span>
        </p>
        <p className="mt-1 flex justify-between gap-4 border-t border-border pt-1 font-bold text-foreground">
          <span>Total Eggs:</span>
          <span>{formatNumber(pt.total)}</span>
        </p>
      </div>
    </div>
  );
}

export function EggsCharts({ records }: { records: EggProductionRecord[] }) {
  const data = useMemo<EggChartPoint[]>(() => {
    const byDate = new Map<
      string,
      {
        he: number;
        commercial: number;
        jumbo: number;
        crack: number;
        kacha: number;
        openingFemales: number;
        seenBatchIds: Set<number>;
      }
    >();

    for (const r of records) {
      const curr = byDate.get(r.collectionDate) ?? {
        he: 0,
        commercial: 0,
        jumbo: 0,
        crack: 0,
        kacha: 0,
        openingFemales: 0,
        seenBatchIds: new Set<number>(),
      };
      curr.he += r.hatchingEggs;
      curr.commercial += r.commercialEggs;
      curr.jumbo += r.jumboEggs;
      curr.crack += r.crackEggs;
      curr.kacha += r.kachaEggs;
      if (!curr.seenBatchIds.has(r.batchId)) {
        curr.seenBatchIds.add(r.batchId);
        curr.openingFemales += r.openingLiveFemales;
      }
      byDate.set(r.collectionDate, curr);
    }

    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => {
        const comJumbo = v.commercial + v.jumbo;
        const reject = v.crack + v.kacha;
        const total = v.he + comJumbo + reject;
        const hdPct =
          v.openingFemales > 0 ? Number(((total / v.openingFemales) * 100).toFixed(2)) : 0;
        const hePct = total > 0 ? Number(((v.he / total) * 100).toFixed(2)) : 0;
        return {
          date,
          label: shortDate(date),
          he: v.he,
          commercial: v.commercial,
          jumbo: v.jumbo,
          comJumbo,
          crack: v.crack,
          kacha: v.kacha,
          reject,
          total,
          hdPct,
          hePct,
        };
      });
  }, [records]);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <ChartCard
        title="Daily Egg Production (Hatching Eggs First)"
        subtitle="Hatching (HE) in forest green, Commercial + Jumbo, and Reject (hover for all 5 counts)"
        isEmpty={data.length === 0}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
            <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={46} />
            <Tooltip content={<EggsBarTooltip />} />
            <Legend itemSorter={null} wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="he" name="Hatching (HE)" stackId="eggs" fill="#166534" />
            <Bar dataKey="comJumbo" name="Commercial + Jumbo" stackId="eggs" fill="#475569" />
            <Bar
              dataKey="reject"
              name="Reject (Crack + Kacha)"
              stackId="eggs"
              fill="#DC2626"
              radius={[3, 3, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="HE % & HD % Production Curves"
        subtitle="Hatching Egg % (forest green) vs. Hen-Day Production % across selected dates"
        isEmpty={data.length === 0}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
            <YAxis
              domain={[0, 100]}
              tickFormatter={(v) => `${v}%`}
              tick={{ fontSize: 11, fill: '#475569' }}
              width={42}
            />
            <Tooltip
              formatter={(value) => [`${Number(value ?? 0).toFixed(2)}%`, '']}
              contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#E2E8F0' }}
            />
            <Legend itemSorter={null} wrapperStyle={{ fontSize: 11 }} />
            <Line
              type="monotone"
              dataKey="hePct"
              name="HE %"
              stroke="#166534"
              strokeWidth={2.75}
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />
            <Line
              type="monotone"
              dataKey="hdPct"
              name="HD %"
              stroke="#0284C7"
              strokeWidth={2.25}
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}

export function FeedCharts({
  summaryRows,
  consumptionRecords,
}: {
  summaryRows: FeedReportRow[];
  consumptionRecords: FeedConsumptionRecord[];
}) {
  const hasRemaining = summaryRows.some((r) => r.remainingStockKg !== null);
  const balanceData = useMemo(() => {
    return summaryRows.map((r) => ({
      name: `${r.houseName} (${r.birdSex === 'female' ? 'F' : 'M'})`,
      received: r.feedReceivedKg,
      given: r.feedGivenKg,
      remaining: r.remainingStockKg ?? 0,
    }));
  }, [summaryRows]);

  const gPerBirdTrend = useMemo(() => {
    const byDate = new Map<
      string,
      {
        fKg: number;
        fBirds: number;
        mKg: number;
        mBirds: number;
        seenFemaleBatchIds: Set<number>;
        seenMaleBatchIds: Set<number>;
      }
    >();
    for (const c of consumptionRecords) {
      const curr = byDate.get(c.feedDate) ?? {
        fKg: 0,
        fBirds: 0,
        mKg: 0,
        mBirds: 0,
        seenFemaleBatchIds: new Set<number>(),
        seenMaleBatchIds: new Set<number>(),
      };
      const kg = Number(c.quantityKg);
      const birds = c.openingLiveBirds ?? 0;
      if (c.birdSex === 'female') {
        curr.fKg += kg;
        if (!curr.seenFemaleBatchIds.has(c.batchId)) {
          curr.seenFemaleBatchIds.add(c.batchId);
          curr.fBirds += birds;
        }
      } else {
        curr.mKg += kg;
        if (!curr.seenMaleBatchIds.has(c.batchId)) {
          curr.seenMaleBatchIds.add(c.batchId);
          curr.mBirds += birds;
        }
      }
      byDate.set(c.feedDate, curr);
    }

    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => ({
        date,
        label: shortDate(date),
        femaleG: v.fBirds > 0 ? Number(((v.fKg * 1000) / v.fBirds).toFixed(1)) : null,
        maleG: v.mBirds > 0 ? Number(((v.mKg * 1000) / v.mBirds).toFixed(1)) : null,
      }));
  }, [consumptionRecords]);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <ChartCard
        title="Feed Balance by House & Bird Sex (kg)"
        subtitle={
          hasRemaining
            ? 'Period Received vs. Given and live Remaining Stock'
            : 'Historical Feed Consumed by Bird Sex (no inward stock logged)'
        }
        isEmpty={balanceData.length === 0}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={balanceData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
            <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={56} />
            <Tooltip
              formatter={(value) => [`${Number(value ?? 0).toFixed(2)} kg`, '']}
              contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#E2E8F0' }}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {hasRemaining && (
              <Bar dataKey="received" name="Received (kg)" fill="#166534" radius={[3, 3, 0, 0]} />
            )}
            <Bar dataKey="given" name="Given (kg)" fill={hasRemaining ? '#64748B' : '#166534'} radius={[3, 3, 0, 0]} />
            {hasRemaining && (
              <Bar dataKey="remaining" name="Remaining (kg)" fill="#0284C7" radius={[3, 3, 0, 0]} />
            )}
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Daily Feed Intake Trend (g/bird)"
        subtitle="Calculated Female vs. Male grams per opening live bird"
        isEmpty={gPerBirdTrend.length === 0}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={gPerBirdTrend} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
            <YAxis
              tickFormatter={(v) => `${v}g`}
              tick={{ fontSize: 11, fill: '#475569' }}
              width={44}
            />
            <Tooltip
              formatter={(value) => [`${Number(value ?? 0).toFixed(1)} g/bird`, '']}
              contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#E2E8F0' }}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line
              type="monotone"
              dataKey="femaleG"
              name="Female (g/bird)"
              stroke="#166534"
              strokeWidth={2.5}
              connectNulls
              dot={{ r: 3 }}
            />
            <Line
              type="monotone"
              dataKey="maleG"
              name="Male (g/bird)"
              stroke="#475569"
              strokeWidth={2.5}
              connectNulls
              dot={{ r: 3 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}

export function MortalityCharts({
  records,
  batchMap,
}: {
  records: MortalityRecord[];
  batchMap: Map<number, FlockBatch>;
}) {
  const { barData, cumulativeData } = useMemo(() => {
    const byDate = new Map<
      string,
      { fMort: number; fCull: number; mMort: number; mCull: number }
    >();
    const touchedBatchIds = new Set<number>();

    for (const r of records) {
      touchedBatchIds.add(r.batchId);
      const curr = byDate.get(r.mortalityDate) ?? {
        fMort: 0,
        fCull: 0,
        mMort: 0,
        mCull: 0,
      };
      curr.fMort += r.femaleMortality;
      curr.fCull += r.femaleCulls;
      curr.mMort += r.maleMortality;
      curr.mCull += r.maleCulls;
      byDate.set(r.mortalityDate, curr);
    }

    let totalInitialBirds = 0;
    for (const id of touchedBatchIds) {
      const b = batchMap.get(id);
      if (b) totalInitialBirds += b.initialFemales + b.initialMales;
    }

    const sorted = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b));
    let runningDepletion = 0;

    const bars = sorted.map(([date, v]) => ({
      date,
      label: shortDate(date),
      ...v,
    }));

    const cum = sorted.map(([date, v]) => {
      runningDepletion += v.fMort + v.fCull + v.mMort + v.mCull;
      const cumulativePct =
        totalInitialBirds > 0
          ? Number(((runningDepletion / totalInitialBirds) * 100).toFixed(2))
          : 0;
      return {
        date,
        label: shortDate(date),
        runningDepletion,
        cumulativePct,
      };
    });

    return { barData: bars, cumulativeData: cum };
  }, [records, batchMap]);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <ChartCard
        title="Daily Mortality & Culls"
        subtitle="Sex-wise breakdown of mortality and culls across selected dates"
        isEmpty={barData.length === 0}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={barData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} width={40} />
            <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#E2E8F0' }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="fMort" name="Female Mort" stackId="dep" fill="#DC2626" />
            <Bar dataKey="fCull" name="Female Culls" stackId="dep" fill="#F59E0B" />
            <Bar dataKey="mMort" name="Male Mort" stackId="dep" fill="#475569" />
            <Bar dataKey="mCull" name="Male Culls" stackId="dep" fill="#94A3B8" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Cumulative Depletion % (Selected Range)"
        subtitle="Running mortality + culls as % of initial housed birds"
        isEmpty={cumulativeData.length === 0}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={cumulativeData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
            <YAxis
              tickFormatter={(v) => `${v}%`}
              tick={{ fontSize: 11, fill: '#475569' }}
              width={44}
            />
            <Tooltip
              formatter={(value) => [`${Number(value ?? 0).toFixed(2)}%`, 'Cumulative Depletion']}
              contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: '#E2E8F0' }}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line
              type="monotone"
              dataKey="cumulativePct"
              name="Cumulative Depletion %"
              stroke="#DC2626"
              strokeWidth={2.5}
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}
