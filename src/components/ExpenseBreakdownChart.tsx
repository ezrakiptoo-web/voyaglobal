import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { BarChart3, PieChart } from 'lucide-react';
import type {
  BookingRecord,
  BudgetCategoryKey,
  PlaceTransactionRecord,
  TripBudgetRecord,
} from '../types';

export interface ExpenseCategoryDatum {
  key: BudgetCategoryKey;
  label: string;
  color: string;
  amountUsd: number;
  bookingsSpendUsd: number;
  manualAndDirectSpendUsd: number;
  itemCount: number;
  percentage: number;
}

const CATEGORY_CONFIG: Array<{
  key: BudgetCategoryKey;
  label: string;
  color: string;
}> = [
  { key: 'lodging', label: 'Lodging & Stays', color: '#ea580c' },
  { key: 'aviation', label: 'Flights & Aviation', color: '#0284c7' },
  { key: 'transport', label: 'Transport & Mobility', color: '#d97706' },
  { key: 'dining', label: 'Food & Dining', color: '#16a34a' },
  { key: 'activities', label: 'Activities & Passes', color: '#6366f1' },
];

function classifyStandaloneTransaction(
  tx: PlaceTransactionRecord
): BudgetCategoryKey {
  if (tx.type === 'subscription_payment' || tx.type === 'addon_purchase') {
    return 'activities';
  }
  const text = `${tx.merchantOrPlace} ${tx.notes}`.toLowerCase();
  if (
    text.includes('food') ||
    text.includes('dining') ||
    text.includes('restaurant') ||
    text.includes('cafe') ||
    text.includes('dinner') ||
    text.includes('lunch') ||
    text.includes('breakfast')
  ) {
    return 'dining';
  }
  if (
    text.includes('hotel') ||
    text.includes('stay') ||
    text.includes('villa') ||
    text.includes('penthouse') ||
    text.includes('airbnb') ||
    text.includes('suite') ||
    text.includes('resort')
  ) {
    return 'lodging';
  }
  if (
    text.includes('taxi') ||
    text.includes('car') ||
    text.includes('transfer') ||
    text.includes('uber') ||
    text.includes('ride')
  ) {
    return 'transport';
  }
  if (
    text.includes('flight') ||
    text.includes('air') ||
    text.includes('heli') ||
    text.includes('jet')
  ) {
    return 'aviation';
  }
  return 'activities';
}

interface ExpenseBreakdownChartProps {
  bookings: BookingRecord[];
  transactions: PlaceTransactionRecord[];
  budgets: TripBudgetRecord[];
}

export function ExpenseBreakdownChart({
  bookings,
  transactions,
  budgets,
}: ExpenseBreakdownChartProps) {
  const [chartView, setChartView] = useState<'donut' | 'bar'>('donut');
  const [activeKey, setActiveKey] = useState<BudgetCategoryKey | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const { categories, totalExpensesUsd } = useMemo(() => {
    const acc: Record<
      BudgetCategoryKey,
      { bookingsUsd: number; extraUsd: number; count: number }
    > = {
      lodging: { bookingsUsd: 0, extraUsd: 0, count: 0 },
      transport: { bookingsUsd: 0, extraUsd: 0, count: 0 },
      aviation: { bookingsUsd: 0, extraUsd: 0, count: 0 },
      dining: { bookingsUsd: 0, extraUsd: 0, count: 0 },
      activities: { bookingsUsd: 0, extraUsd: 0, count: 0 },
    };

    const activeBookings = bookings.filter((b) => b.status !== 'cancelled');
    for (const b of activeBookings) {
      let key: BudgetCategoryKey = 'activities';
      if (b.category === 'stay') key = 'lodging';
      else if (b.category === 'taxi' || b.category === 'car_hire') key = 'transport';
      else if (b.category === 'flight' || b.category === 'helicopter') key = 'aviation';
      else if (b.category === 'travel_pass' || b.category === 'photographer') key = 'activities';

      acc[key].bookingsUsd += b.amountUsd;
      acc[key].count += 1;
    }

    // Add debit transactions not already represented by a booking (e.g. subscriptions, passes, standalone place payments)
    for (const tx of transactions) {
      if (tx.direction !== 'debit') continue;
      if (tx.type === 'savings_transfer' || tx.type === 'wallet_deposit') continue;

      if (tx.type === 'place_payment') {
        const matchesBooking = activeBookings.some(
          (b) =>
            b.itemTitle === tx.merchantOrPlace &&
            Math.abs(b.amountUsd - tx.amountUsd) < 0.01 &&
            Math.abs(b.createdAtMs - tx.createdAtMs) < 15000
        );
        if (matchesBooking) continue;
      }

      const key = classifyStandaloneTransaction(tx);
      acc[key].extraUsd += tx.amountUsd;
      acc[key].count += 1;
    }

    // Add manual off-app expenses logged in Trip Budgets (e.g., Food & Dining cash expenses)
    for (const budget of budgets) {
      if (budget.manualSpentUsd > 0) {
        acc[budget.categoryKey].extraUsd += budget.manualSpentUsd;
        acc[budget.categoryKey].count += 1;
      }
    }

    const total = Object.values(acc).reduce(
      (sum, item) => sum + item.bookingsUsd + item.extraUsd,
      0
    );

    const rows: ExpenseCategoryDatum[] = CATEGORY_CONFIG.map((cfg) => {
      const bucket = acc[cfg.key];
      const amountUsd = Number((bucket.bookingsUsd + bucket.extraUsd).toFixed(2));
      return {
        key: cfg.key,
        label: cfg.label,
        color: cfg.color,
        amountUsd,
        bookingsSpendUsd: Number(bucket.bookingsUsd.toFixed(2)),
        manualAndDirectSpendUsd: Number(bucket.extraUsd.toFixed(2)),
        itemCount: bucket.count,
        percentage: total > 0 ? (amountUsd / total) * 100 : 0,
      };
    }).sort((a, b) => b.amountUsd - a.amountUsd);

    return { categories: rows, totalExpensesUsd: Number(total.toFixed(2)) };
  }, [bookings, transactions, budgets]);

  const nonZeroCategories = useMemo(
    () => categories.filter((c) => c.amountUsd > 0),
    [categories]
  );

  const focusedCategory = useMemo(
    () => nonZeroCategories.find((c) => c.key === activeKey) || null,
    [nonZeroCategories, activeKey]
  );

  // Render D3.js Donut or Horizontal Bar chart into SVG
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    if (nonZeroCategories.length === 0) return;

    if (chartView === 'donut') {
      const width = 280;
      const height = 280;
      const radius = Math.min(width, height) / 2 - 14;
      const innerRadius = radius * 0.62;

      svg.attr('viewBox', `0 0 ${width} ${height}`);

      const g = svg
        .append('g')
        .attr('transform', `translate(${width / 2}, ${height / 2})`);

      const pie = d3
        .pie<ExpenseCategoryDatum>()
        .value((d) => d.amountUsd)
        .sort(null)
        .padAngle(0.025);

      const arc = d3
        .arc<d3.PieArcDatum<ExpenseCategoryDatum>>()
        .innerRadius(innerRadius)
        .outerRadius(radius)
        .cornerRadius(4);

      const hoverArc = d3
        .arc<d3.PieArcDatum<ExpenseCategoryDatum>>()
        .innerRadius(innerRadius - 2)
        .outerRadius(radius + 6)
        .cornerRadius(4);

      const arcs = g
        .selectAll('path')
        .data(pie(nonZeroCategories))
        .join('path')
        .attr('fill', (d) => d.data.color)
        .attr('d', (d) =>
          activeKey === d.data.key ? hoverArc(d) : arc(d)
        )
        .attr('opacity', (d) =>
          activeKey && activeKey !== d.data.key ? 0.45 : 1
        )
        .style('cursor', 'pointer')
        .style('transition', 'opacity 150ms ease');

      arcs
        .on('mouseenter', (_event, d) => {
          setActiveKey(d.data.key);
        })
        .on('mouseleave', () => {
          setActiveKey(null);
        })
        .on('click', (_event, d) => {
          setActiveKey((prev) => (prev === d.data.key ? null : d.data.key));
        });

      // Center metric readout inside the SVG
      const centerTitle = focusedCategory
        ? focusedCategory.label.split(' & ')[0]
        : 'Total Spend';
      const centerAmount = focusedCategory
        ? `$${focusedCategory.amountUsd.toFixed(2)}`
        : `$${totalExpensesUsd.toFixed(2)}`;
      const centerSub = focusedCategory
        ? `${focusedCategory.percentage.toFixed(1)}% of expenses`
        : `${nonZeroCategories.length} active categories`;

      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', -16)
        .attr('class', 'fill-neutral-500 dark:fill-neutral-400')
        .style('font-size', '11px')
        .style('font-weight', '500')
        .text(centerTitle);

      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', 8)
        .attr('class', 'fill-neutral-950 dark:fill-white font-mono')
        .style('font-size', '18px')
        .style('font-weight', '700')
        .text(centerAmount);

      g.append('text')
        .attr('text-anchor', 'middle')
        .attr('y', 26)
        .attr('class', 'fill-neutral-500 dark:fill-neutral-400 font-mono')
        .style('font-size', '10px')
        .text(centerSub);
    } else {
      const width = 460;
      const height = Math.max(190, nonZeroCategories.length * 46 + 24);
      const margin = { top: 10, right: 86, bottom: 14, left: 132 };
      const innerWidth = width - margin.left - margin.right;
      const innerHeight = height - margin.top - margin.bottom;

      svg.attr('viewBox', `0 0 ${width} ${height}`);

      const g = svg
        .append('g')
        .attr('transform', `translate(${margin.left}, ${margin.top})`);

      const maxVal = d3.max(nonZeroCategories, (d) => d.amountUsd) || 1;
      const x = d3.scaleLinear().domain([0, maxVal]).range([0, innerWidth]);
      const y = d3
        .scaleBand<string>()
        .domain(nonZeroCategories.map((d) => d.key))
        .range([0, innerHeight])
        .padding(0.32);

      // Subtle vertical reference lines
      const ticks = x.ticks(4);
      g.selectAll('line.grid')
        .data(ticks)
        .join('line')
        .attr('class', 'stroke-neutral-200 dark:stroke-neutral-800')
        .attr('x1', (t) => x(t))
        .attr('x2', (t) => x(t))
        .attr('y1', 0)
        .attr('y2', innerHeight)
        .attr('stroke-dasharray', '2,2');

      const barGroups = g
        .selectAll('g.bar-row')
        .data(nonZeroCategories)
        .join('g')
        .attr('class', 'bar-row')
        .style('cursor', 'pointer')
        .on('mouseenter', (_e, d) => setActiveKey(d.key))
        .on('mouseleave', () => setActiveKey(null))
        .on('click', (_e, d) =>
          setActiveKey((prev) => (prev === d.key ? null : d.key))
        );

      // Category label on left
      barGroups
        .append('text')
        .attr('x', -10)
        .attr('y', (d) => (y(d.key) ?? 0) + y.bandwidth() / 2 + 4)
        .attr('text-anchor', 'end')
        .attr('class', 'fill-neutral-700 dark:fill-neutral-300')
        .style('font-size', '11px')
        .style('font-weight', '500')
        .text((d) => d.label);

      // Background track
      barGroups
        .append('rect')
        .attr('x', 0)
        .attr('y', (d) => y(d.key) ?? 0)
        .attr('width', innerWidth)
        .attr('height', y.bandwidth())
        .attr('rx', 5)
        .attr('class', 'fill-neutral-100 dark:fill-neutral-900');

      // Value bar
      barGroups
        .append('rect')
        .attr('x', 0)
        .attr('y', (d) => y(d.key) ?? 0)
        .attr('width', (d) => Math.max(4, x(d.amountUsd)))
        .attr('height', y.bandwidth())
        .attr('rx', 5)
        .attr('fill', (d) => d.color)
        .attr('opacity', (d) => (activeKey && activeKey !== d.key ? 0.45 : 1));

      // Right-aligned tabular amount
      barGroups
        .append('text')
        .attr('x', innerWidth + 10)
        .attr('y', (d) => (y(d.key) ?? 0) + y.bandwidth() / 2 + 4)
        .attr('text-anchor', 'start')
        .attr('class', 'fill-neutral-950 dark:fill-neutral-100 font-mono')
        .style('font-size', '11px')
        .style('font-weight', '600')
        .text((d) => `$${d.amountUsd.toFixed(0)}`);
    }
  }, [nonZeroCategories, chartView, activeKey, focusedCategory, totalExpensesUsd]);

  return (
    <section
      aria-labelledby="expense-breakdown-heading"
      className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3
            id="expense-breakdown-heading"
            className="font-display text-lg font-bold text-neutral-950 dark:text-white"
          >
            Expense Breakdown by Category
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Visual distribution across lodging, flights, ground transport, food, and activities from your bookings and transactions.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 self-start shrink-0">
          <button
            type="button"
            onClick={() => setChartView('donut')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              chartView === 'donut'
                ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <PieChart className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
            <span>Donut</span>
          </button>
          <button
            type="button"
            onClick={() => setChartView('bar')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              chartView === 'bar'
                ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
            <span>Bar</span>
          </button>
        </div>
      </div>

      {nonZeroCategories.length === 0 ? (
        <div className="p-6 rounded-lg border border-dashed border-neutral-300 dark:border-orange-500/30 bg-neutral-50/70 dark:bg-black/60 text-center space-y-2">
          <div className="text-sm font-semibold text-neutral-950 dark:text-white">
            No category expenses recorded yet
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-md mx-auto">
            Book a stay, flight, or city ride—or log a dining expense in the Trip Budget Tracker above—to populate the D3 expense breakdown chart.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* D3 SVG Visualization */}
          <div className="lg:col-span-5 flex items-center justify-center">
            <svg
              ref={svgRef}
              role="img"
              aria-label="D3 chart breaking down travel expenses by category"
              className={
                chartView === 'donut'
                  ? 'w-full max-w-[280px] h-auto select-none'
                  : 'w-full max-w-[460px] h-auto select-none'
              }
            />
          </div>

          {/* Interactive Tabular Category Ledger */}
          <div className="lg:col-span-7 divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-orange-500/20 rounded-xl bg-neutral-50/60 dark:bg-black/50 px-4">
            {categories.map((cat) => {
              const isHighlighted = activeKey === cat.key;
              return (
                <div
                  key={cat.key}
                  onMouseEnter={() => cat.amountUsd > 0 && setActiveKey(cat.key)}
                  onMouseLeave={() => setActiveKey(null)}
                  className={`py-3 flex items-center justify-between gap-3 text-xs transition-opacity ${
                    activeKey && !isHighlighted && cat.amountUsd > 0
                      ? 'opacity-55'
                      : 'opacity-100'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-xs shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-neutral-950 dark:text-white truncate">
                        {cat.label}
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
                        {cat.amountUsd > 0
                          ? `Booked $${cat.bookingsSpendUsd.toFixed(
                              2
                            )} · Other/Logged $${cat.manualAndDirectSpendUsd.toFixed(2)}`
                          : 'No expenses yet'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="font-bold text-neutral-950 dark:text-white">
                      ${cat.amountUsd.toFixed(2)}
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {cat.percentage.toFixed(1)}%
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
