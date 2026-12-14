import { cityFilterOptions } from "@/lib/india-cities";

export function CityFilterSelect({
  id = "city",
  name = "city",
  value,
  extraCities,
  className,
  "aria-label": ariaLabel = "City",
}: {
  id?: string;
  name?: string;
  /** Selected city from URL / form; empty means all cities (not dealer default). */
  value?: string | null;
  extraCities?: Array<string | null | undefined>;
  className?: string;
  "aria-label"?: string;
}) {
  const selected = String(value || "").trim();
  const cities = cityFilterOptions(selected, ...(extraCities || []));

  return (
    <select
      id={id}
      name={name}
      defaultValue={selected}
      aria-label={ariaLabel}
      className={
        className ||
        "flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm text-[var(--ms-ink)]"
      }
    >
      <option value="">All cities</option>
      {cities.map((city) => (
        <option key={city} value={city}>
          {city}
        </option>
      ))}
    </select>
  );
}
