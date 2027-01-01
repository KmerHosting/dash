import { HeaderName } from "@/carbon";

// Horizontal lockup: the K cloud mark with the KmerHosting wordmark beside it (one image).
// On phones only the K cloud mark shows (dash-refine.scss), so the header actions fit.
const LIGHT_LOGO = "/brand/logo-inline-blue.png";
const DARK_LOGO = "/brand/logo-inline-white.png";
const LIGHT_MARK = "/brand/logo-mark-blue.png";
const DARK_MARK = "/brand/logo-mark-white.png";

export function BrandHeaderName(props: { isDark?: boolean }) {
  return (
    <HeaderName data-kh-track="brand_header_name.kmerhosting_dashboard" href="/" prefix="" class="dash-header-brand" aria-label="KmerHosting Dashboard">
      <img
        class="dash-header-brand__image"
        src={(props.isDark ?? false) ? DARK_LOGO : LIGHT_LOGO}
        alt=""
        aria-hidden="true"
        width={539}
        height={100}
      />
      <img
        class="dash-header-brand__mark"
        src={(props.isDark ?? false) ? DARK_MARK : LIGHT_MARK}
        alt=""
        aria-hidden="true"
        width={246}
        height={230}
      />
    </HeaderName>
  );
}
