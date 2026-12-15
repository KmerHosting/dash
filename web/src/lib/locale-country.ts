import { getAllCountries, getCountryForTimezone } from "countries-and-timezones";

type CountryRecord = { id: string; name: string };
export type CountryOption = { id: string; label: string; flag: string; search: string };

function flagForCountry(code: string) {
  return String.fromCodePoint(...code.toUpperCase().split("").map((character) => 127397 + character.charCodeAt(0)));
}

const records = Object.values(getAllCountries()) as CountryRecord[];

export const COUNTRY_OPTIONS: CountryOption[] = records
  .map((country) => ({
    id: country.id,
    label: country.name,
    flag: flagForCountry(country.id),
    search: `${country.name} ${country.id}`.toLocaleLowerCase("en"),
  }))
  .sort((left, right) => left.label.localeCompare(right.label, "en"));

const COUNTRY_BY_CODE = new Map(COUNTRY_OPTIONS.map((country) => [country.id.toUpperCase(), country]));
const COUNTRY_BY_NAME = new Map(COUNTRY_OPTIONS.map((country) => [country.label.toLocaleLowerCase("en"), country]));

export function countryOptionForValue(value: string | null | undefined) {
  const clean = String(value || "").trim();
  if (!clean) return null;
  return COUNTRY_BY_CODE.get(clean.toUpperCase()) || COUNTRY_BY_NAME.get(clean.toLocaleLowerCase("en")) || null;
}

export function detectBrowserLocale(): { timezone: string; country: CountryOption | null } {
  let timezone = "UTC";
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    timezone = "UTC";
  }

  try {
    const timezoneCountry = getCountryForTimezone(timezone);
    const country = timezoneCountry ? countryOptionForValue(timezoneCountry.id) : null;
    if (country) return { timezone, country };
  } catch {
    // Fall back to the browser locale when the timezone has no country mapping.
  }

  if (typeof navigator !== "undefined") {
    const locales = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const locale of locales) {
      try {
        const region = new Intl.Locale(locale).region;
        const country = region ? countryOptionForValue(region) : null;
        if (country) return { timezone, country };
      } catch {
        // Ignore malformed or region-less locale values.
      }
    }
  }

  return { timezone, country: null };
}

type FlaggedOption = { flag: string; label: string };

/** Text a flagged option shows in a ComboBox input: "🇨🇲 Cameroon". */
export function flaggedOptionText(item: FlaggedOption | null | undefined) {
  return item ? `${item.flag} ${item.label}` : "";
}

/**
 * ComboBox filter for flagged options (countries, languages). While the input still shows the
 * current selection, the whole list is shown: filtering on "🇨🇲 Cameroon" matched nothing, so
 * the first click on the arrow opened an empty list until the field was cleared.
 */
export function flaggedOptionFilter<T extends FlaggedOption>(searchText: (item: T) => string) {
  return ({ item, inputValue }: { item: T; inputValue?: string | null }) => {
    const query = String(inputValue || "").trim();
    if (!query || query === flaggedOptionText(item) || /^\p{Regional_Indicator}{2}\s/u.test(query)) return true;
    return searchText(item).toLocaleLowerCase("en").includes(query.toLocaleLowerCase("en"));
  };
}
