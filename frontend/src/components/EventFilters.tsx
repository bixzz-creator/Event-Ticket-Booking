import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { FormEvent } from 'react';
import { EventSearchQuery } from '../types/event';
import { EVENT_CATEGORY_OPTIONS } from '../utils/eventMedia';

interface EventFiltersProps {
  filters: EventSearchQuery;
  onChange: (next: EventSearchQuery) => void;
  onApply: () => void;
  onClear: () => void;
  isLoading: boolean;
}

const INPUT_CLASS =
  'mt-1.5 block w-full rounded-xl border border-white/10 bg-[#09090d] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20';

export function EventFilters({
  filters,
  onChange,
  onApply,
  onClear,
  isLoading,
}: EventFiltersProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply();
  }

  function updateField(field: keyof EventSearchQuery, value: string) {
    onChange({ ...filters, [field]: value });
  }

  return (
    <section
      aria-label="Search and filter events"
      className="rounded-2xl border border-white/10 bg-[#0c0c11] p-5 shadow-2xl shadow-black/40 sm:p-6"
    >
      <div className="mb-5 flex items-center gap-2.5">
        <SlidersHorizontal className="h-4 w-4 text-orange-500" aria-hidden="true" />
        <h2 className="font-display text-2xl tracking-wider text-white">FIND YOUR NEXT EVENT</h2>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="filter-name" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Event Name
            </label>
            <input
              id="filter-name"
              type="text"
              value={filters.name ?? ''}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="Search concert, summit, game..."
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="filter-venue" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Venue
            </label>
            <input
              id="filter-venue"
              type="text"
              value={filters.venue ?? ''}
              onChange={(e) => updateField('venue', e.target.value)}
              placeholder="Arena, hall, stadium..."
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="filter-category" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Category
            </label>
            <select
              id="filter-category"
              value={filters.category ?? ''}
              onChange={(e) => updateField('category', e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">All Categories</option>
              {EVENT_CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="filter-min-price" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Min Price
              </label>
              <input
                id="filter-min-price"
                type="number"
                min="0"
                step="any"
                value={filters.minPrice ?? ''}
                onChange={(e) => updateField('minPrice', e.target.value)}
                placeholder="0"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="filter-max-price" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Max Price
              </label>
              <input
                id="filter-max-price"
                type="number"
                min="0"
                step="any"
                value={filters.maxPrice ?? ''}
                onChange={(e) => updateField('maxPrice', e.target.value)}
                placeholder="500"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <div>
            <label htmlFor="filter-start-date" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Start Date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.startDate ?? ''}
              onChange={(e) => updateField('startDate', e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="filter-end-date" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              End Date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.endDate ?? ''}
              onChange={(e) => updateField('endDate', e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:justify-end">
            <button
              type="button"
              onClick={onClear}
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:border-white/30 hover:bg-white/10 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Clear Filters
            </button>

            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-6 py-2.5 text-sm font-bold text-black shadow-lg shadow-orange-500/20 transition-all hover:bg-orange-400 disabled:opacity-50 cursor-pointer"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Apply Filters
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
