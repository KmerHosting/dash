// Sentences for the "continue with a provider" buttons. They are whole sentences per language because
// the word order differs: "{p}" is replaced by the provider name.
type SocialCopy = { continueWith: string; signUpWith: string; opening: string };

const copy: Record<string, SocialCopy> = {
  en: { continueWith: "Continue with {p}", signUpWith: "Sign up with {p}", opening: "Opening…" },
  fr: { continueWith: "Continuer avec {p}", signUpWith: "S’inscrire avec {p}", opening: "Ouverture…" },
  es: { continueWith: "Continuar con {p}", signUpWith: "Registrarse con {p}", opening: "Abriendo…" },
  pt: { continueWith: "Continuar com {p}", signUpWith: "Registar-se com {p}", opening: "A abrir…" },
  de: { continueWith: "Mit {p} fortfahren", signUpWith: "Mit {p} registrieren", opening: "Wird geöffnet…" },
  "zh-Hans": { continueWith: "使用 {p} 继续", signUpWith: "使用 {p} 注册", opening: "正在打开…" },
  "zh-Hant": { continueWith: "使用 {p} 繼續", signUpWith: "使用 {p} 註冊", opening: "正在開啟…" },
  ar: { continueWith: "المتابعة باستخدام {p}", signUpWith: "التسجيل باستخدام {p}", opening: "جارٍ الفتح…" },
  hi: { continueWith: "{p} के साथ जारी रखें", signUpWith: "{p} के साथ साइन अप करें", opening: "खोला जा रहा है…" }, pa: { continueWith: "{p} ਨਾਲ ਜਾਰੀ ਰੱਖੋ", signUpWith: "{p} ਨਾਲ ਸਾਈਨ ਅੱਪ ਕਰੋ", opening: "ਖੋਲ੍ਹਿਆ ਜਾ ਰਿਹਾ ਹੈ…" }, gu: { continueWith: "{p} સાથે ચાલુ રાખો", signUpWith: "{p} સાથે સાઇન અપ કરો", opening: "ખોલી રહ્યા છીએ…" }, mr: { continueWith: "{p} सह पुढे चला", signUpWith: "{p} सह साइन अप करा", opening: "उघडत आहे…" }, te: { continueWith: "{p}తో కొనసాగించండి", signUpWith: "{p}తో సైన్ అప్ చేయండి", opening: "తెరుస్తోంది…" }, ta: { continueWith: "{p} மூலம் தொடருங்கள்", signUpWith: "{p} மூலம் பதிவு செய்யுங்கள்", opening: "திறக்கப்படுகிறது…" },
  bn: { continueWith: "{p} দিয়ে চালিয়ে যান", signUpWith: "{p} দিয়ে সাইন আপ করুন", opening: "খোলা হচ্ছে…" },
  id: { continueWith: "Lanjutkan dengan {p}", signUpWith: "Daftar dengan {p}", opening: "Membuka…" },
  ja: { continueWith: "{p}で続行", signUpWith: "{p}で登録", opening: "開いています…" },
  ru: { continueWith: "Продолжить через {p}", signUpWith: "Зарегистрироваться через {p}", opening: "Открывается…" },
  it: { continueWith: "Continua con {p}", signUpWith: "Registrati con {p}", opening: "Apertura…" },
  ko: { continueWith: "{p}(으)로 계속", signUpWith: "{p}(으)로 가입", opening: "여는 중…" },
  tr: { continueWith: "{p} ile devam et", signUpWith: "{p} ile kaydol", opening: "Açılıyor…" },
  vi: { continueWith: "Tiếp tục với {p}", signUpWith: "Đăng ký với {p}", opening: "Đang mở…" },
  ur: { continueWith: "{p} کے ساتھ جاری رکھیں", signUpWith: "{p} کے ساتھ سائن اپ کریں", opening: "کھل رہا ہے…" },
  nl: { continueWith: "Doorgaan met {p}", signUpWith: "Registreren met {p}", opening: "Wordt geopend…" },
  pl: { continueWith: "Kontynuuj z {p}", signUpWith: "Zarejestruj się z {p}", opening: "Otwieranie…" },
  fa: { continueWith: "ادامه با {p}", signUpWith: "ثبت‌نام با {p}", opening: "در حال باز کردن…" },
};

export function authSocialCopy(locale: string) {
  const entry = copy[locale] ?? copy.en;
  return {
    withProvider: (provider: string, register: boolean) => (register ? entry.signUpWith : entry.continueWith).replace("{p}", provider),
    opening: entry.opening,
  };
}
