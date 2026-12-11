import { ChevronDown, ChevronUp, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { EventSearchQuery } from '../types/event';
import { EVENT_CATEGORY_OPTIONS } from '../utils/eventMedia';
import { Button } from './Button';
import { DisplayHeading } from './DisplayHeading';

interface EventFiltersProps {
  filters: EventSearchQuery;
  onChange: (next: EventSearchQuery) => void;
  onApply: () => void;
  onClear: () => void;
  onQuickCategory?: (category: string) => void;
  isLoading: boolean;
}

const INPUT_CLASS =
  'h-11 w-full rounded-[5px] border-[1.5px] border-[#121316]/28 bg-[#F7F3EC]/70 px-3.5 text-sm text-[#121316] placeholder:text-[#555861]/70 transition-colors focus:border-[#0D5C63] focus:bg-[#FFFCF7] focus:outline-none focus:ring-2 focus:ring-[#0D5C63]/15';

const LABEL_CLASS = 'mb-1.5 block text-xs font-semibold text-[#121316]/80';

export function EventFilters({
  filters,
  onChange,
  onApply,
  onClear,
  onQuickCategory,
  isLoading,
}: EventFiltersProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply();
  }

  function updateField<K extends keyof EventSearchQuery>(key: K, value: EventSearchQuery[K]) {
    onChange({
      ...filters,
      [key]: value,
    });
  }

  function handleChipClick(categoryValue: string) {
    if (onQuickCategory) {
      onQuickCategory(categoryValue);
    } else {
      updateField('category', categoryValue);
    }
  }

  const activeCategory = filters.category ?? '';
  const activeFilterCount = [
    filters.name,
    filters.venue,
    filters.category,
    filters.startDate,
    filters.endDate,
    filters.minPrice,
    filters.maxPrice,
  ].filter((value) => Boolean(value?.trim())).length;

  return (
    <section aria-label="Event search and filters" className="surface-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-[#121316]">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#0D5C63]" aria-hidden="true" />
          <DisplayHeading as="h2" size="section" highlight="Events" className="text-2xl sm:text-[1.7rem]">
            Find
          </DisplayHeading>
        </div>

        <p className="hidden text-xs text-[#555861] md:block">
          Filter by keyword, venue, category, date, or price
        </p>

        {/* Compact Mobile Filter Collapse Toggle (< md) */}
        <Button
          variant="secondary"
          size="sm"
          data-testid="mobile-filters-toggle"
          aria-expanded={mobileExpanded}
          aria-controls="event-filters-panel"
          onClick={() => setMobileExpanded((prev) => !prev)}
          className="h-11 px-3.5 text-xs md:hidden"
        >
          <span>{mobileExpanded ? 'Hide Filters' : 'Filters'}</span>
          {activeFilterCount > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-[4px] bg-[#0D5C63] px-1.5 text-[11px] font-bold tabular-nums text-[#FFFCF7]">
              {activeFilterCount}
            </span>
          )}
          {mobileExpanded ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
      </div>

      {/* Collapsible on mobile (< md), always expanded on tablet/desktop (md+) */}
      <div
        id="event-filters-panel"
        className={`${mobileExpanded ? 'mt-4 block' : 'hidden md:mt-5 md:block'}`}
      >
        {/* Synchronized Quick Category Filter Chips */}
        <div
          role="group"
          aria-label="Quick genre filters"
          className="mb-5 flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            onClick={() => handleChipClick('')}
            aria-pressed={activeCategory === ''}
            className={`inline-flex min-h-10 items-center rounded-[5px] border-[1.5px] px-3 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C63] cursor-pointer ${
              activeCategory === ''
                ? 'border-[#121316] bg-[#121316] text-[#FFFCF7]'
                : 'border-[#121316]/20 bg-[#F7F3EC] text-[#121316]/85 hover:border-[#121316] hover:text-[#121316]'
            }`}
          >
            All
          </button>

          {EVENT_CATEGORY_OPTIONS.map((option) => {
            const isSelected = activeCategory === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleChipClick(isSelected ? '' : option.value)}
                aria-pressed={isSelected}
                className={`inline-flex min-h-10 items-center rounded-[5px] border-[1.5px] px-3 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C63] cursor-pointer ${
                  isSelected
                    ? 'border-[#121316] bg-[#0D5C63] text-[#FFFCF7]'
                    : 'border-[#121316]/20 bg-[#F7F3EC] text-[#121316]/85 hover:border-[#121316] hover:text-[#121316]'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {/* Organized Responsive Filter Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="filter-name" className={LABEL_CLASS}>
                Event Name
              </label>
              <input
                id="filter-name"
                type="text"
                value={filters.name ?? ''}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="Search concerts, shows, summits..."
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="filter-venue" className={LABEL_CLASS}>
                Venue
              </label>
              <input
                id="filter-venue"
                type="text"
                value={filters.venue ?? ''}
                onChange={(e) => updateField('venue', e.target.value)}
                placeholder="Arena, theater, park..."
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-1">
              <label htmlFor="filter-category" className={LABEL_CLASS}>
                Category
              </label>
              <select
                id="filter-category"
                value={activeCategory}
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
          </div>

          <div className="grid grid-cols-1 items-end gap-3.5 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label htmlFor="filter-start-date" className={LABEL_CLASS}>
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
              <label htmlFor="filter-end-date" className={LABEL_CLASS}>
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

            <div>
              <label htmlFor="filter-min-price" className={LABEL_CLASS}>
                Min Price (₹)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min="0"
                step="0.01"
                value={filters.minPrice ?? ''}
                onChange={(e) => updateField('minPrice', e.target.value)}
                placeholder="299"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="filter-max-price" className={LABEL_CLASS}>
                Max Price (₹)
              </label>
              <input
                id="filter-max-price"
                type="number"
                min="0"
                step="0.01"
                value={filters.maxPrice ?? ''}
                onChange={(e) => updateField('maxPrice', e.target.value)}
                placeholder="4999"
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:col-span-2">
              <Button
                type="submit"
                variant="primary"
                disabled={isLoading}
                className="flex-1 px-4"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                Apply Filters
              </Button>

              <Button
                type="button"
                variant="secondary"
                onClick={onClear}
                disabled={isLoading}
                className="px-4"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Clear Filters
              </Button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
