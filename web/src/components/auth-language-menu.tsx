import { OverflowMenu, OverflowMenuItem } from "@/carbon";
import { Checkmark } from "@/carbon/icons";
import { isRtl, LOCALES, localeCookie, type KmerLocale } from "@/lib/locales";
import { LanguageFlag } from "@/components/language-flag";

function applyLanguage(next: KmerLocale) {
  document.cookie = localeCookie(next, window.location.hostname.endsWith("kmerhosting.com") ? ".kmerhosting.com" : undefined);
  document.documentElement.lang = next;
  document.documentElement.dir = isRtl(next) ? "rtl" : "ltr";
  window.dispatchEvent(new CustomEvent("kmerhosting:language-change", { detail: next }));
}

// Language menu of the sign-in screens: same square flags and rows as the website header.
export function AuthLanguageMenu(props: { locale: KmerLocale; label: string }) {
  const current = () => LOCALES.find((item) => item.code === props.locale);
  const CurrentFlag = () => <LanguageFlag emoji={current()?.flag} />;
  return (
    <OverflowMenu data-kh-track="language_menu.open"
      flipped
      class="account-auth-language"
      aria-label={`${props.label}: ${current()?.nativeLabel || props.locale}`}
      iconDescription={`${props.label}: ${current()?.nativeLabel || props.locale}`}
      menuOptionsClass="kh-language-options"
      renderIcon={CurrentFlag}
      size="sm"
    >
      {LOCALES.map((item) => (
        <OverflowMenuItem data-kh-track="language_menu.choose"
          class={item.code === props.locale ? "kh-language-option kh-language-option--current" : "kh-language-option"}
          onClick={() => { if (item.code !== props.locale) applyLanguage(item.code); }}
          itemText={(
            <span class="kh-language-row">
              <LanguageFlag emoji={item.flag} />
              <span class="kh-language-names">
                <span class="kh-language-native" lang={item.code} dir={isRtl(item.code) ? "rtl" : "ltr"}>{item.nativeLabel}</span>
                {item.label !== item.nativeLabel ? <span class="kh-language-english" lang="en">{item.label}</span> : null}
              </span>
              {item.code === props.locale ? <Checkmark size={16} aria-hidden="true" class="kh-language-check" /> : null}
            </span>
          )}
        />
      ))}
    </OverflowMenu>
  );
}
