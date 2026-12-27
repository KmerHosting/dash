/** The only symbols the server counts: full-width ones ("！"), spaces and "£" are refused. */
export const PASSWORD_SYMBOLS = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";

// The password rule, shown under the field and when a password is refused.
const copy: Record<string, string> = {
  en: "At least 10 characters, with a lowercase letter, an uppercase letter, a number and one of these symbols:",
  fr: "Au moins 10 caractères, avec une minuscule, une majuscule, un chiffre et l’un de ces symboles :",
  es: "Al menos 10 caracteres, con una minúscula, una mayúscula, un número y uno de estos símbolos:",
  pt: "Pelo menos 10 caracteres, com uma minúscula, uma maiúscula, um número e um destes símbolos:",
  de: "Mindestens 10 Zeichen, mit einem Kleinbuchstaben, einem Großbuchstaben, einer Zahl und einem dieser Zeichen:",
  "zh-Hans": "至少 10 个字符，包含小写字母、大写字母、数字，以及以下任一半角符号：",
  "zh-Hant": "至少 10 個字元，包含小寫字母、大寫字母、數字，以及以下任一半形符號：",
  ar: "10 أحرف على الأقل، مع حرف لاتيني صغير وحرف لاتيني كبير ورقم وأحد هذه الرموز:",
  hi: "कम से कम 10 अक्षर, जिनमें एक छोटा अंग्रेज़ी अक्षर, एक बड़ा अंग्रेज़ी अक्षर, एक अंक और इनमें से एक चिह्न हो:",
  bn: "কমপক্ষে ১০টি অক্ষর, যাতে একটি ছোট হাতের ও একটি বড় হাতের ইংরেজি অক্ষর, একটি সংখ্যা এবং এই চিহ্নগুলোর একটি থাকে:",
  id: "Minimal 10 karakter, dengan huruf kecil, huruf besar, angka, dan salah satu simbol ini:",
  ja: "10 文字以上で、英小文字、英大文字、数字、次の半角記号のいずれかを含めてください：",
  ru: "Не менее 10 символов: строчная и заглавная латинские буквы, цифра и один из этих знаков:",
  it: "Almeno 10 caratteri, con una minuscola, una maiuscola, un numero e uno di questi simboli:",
  ko: "10자 이상이며 영문 소문자, 영문 대문자, 숫자와 다음 기호 중 하나를 포함해야 합니다:",
  tr: "En az 10 karakter; bir küçük harf, bir büyük harf, bir rakam ve şu simgelerden biri:",
  vi: "Ít nhất 10 ký tự, gồm một chữ thường, một chữ hoa, một chữ số và một trong các ký hiệu sau:",
  ur: "کم از کم 10 حروف، جن میں ایک چھوٹا اور ایک بڑا انگریزی حرف، ایک ہندسہ اور ان میں سے ایک علامت ہو:",
  nl: "Minstens 10 tekens, met een kleine letter, een hoofdletter, een cijfer en een van deze symbolen:",
  pl: "Co najmniej 10 znaków, w tym mała litera, wielka litera, cyfra i jeden z tych symboli:",
  fa: "دست‌کم ۱۰ نویسه، شامل یک حرف کوچک و یک حرف بزرگ لاتین، یک رقم و یکی از این نمادها:",
  gu: "ઓછામાં ઓછા 10 અક્ષર, જેમાં એક નાનો અંગ્રેજી અક્ષર, એક મોટો અંગ્રેજી અક્ષર, એક અંક અને આમાંથી એક ચિહ્ન હોય:",
  mr: "किमान 10 अक्षरे, ज्यात एक लहान इंग्रजी अक्षर, एक मोठे इंग्रजी अक्षर, एक अंक आणि यापैकी एक चिन्ह असावे:",
  pa: "ਘੱਟੋ-ਘੱਟ 10 ਅੱਖਰ, ਜਿਨ੍ਹਾਂ ਵਿੱਚ ਇੱਕ ਛੋਟਾ ਅੰਗਰੇਜ਼ੀ ਅੱਖਰ, ਇੱਕ ਵੱਡਾ ਅੰਗਰੇਜ਼ੀ ਅੱਖਰ, ਇੱਕ ਅੰਕ ਅਤੇ ਇਹਨਾਂ ਵਿੱਚੋਂ ਇੱਕ ਚਿੰਨ੍ਹ ਹੋਵੇ:",
  ta: "குறைந்தது 10 எழுத்துகள்; ஒரு சிறிய ஆங்கில எழுத்து, ஒரு பெரிய ஆங்கில எழுத்து, ஓர் எண், இந்தக் குறியீடுகளில் ஒன்று இருக்க வேண்டும்:",
  te: "కనీసం 10 అక్షరాలు; ఒక చిన్న ఆంగ్ల అక్షరం, ఒక పెద్ద ఆంగ్ల అక్షరం, ఒక అంకె, ఈ చిహ్నాలలో ఒకటి ఉండాలి:",
};

/** The isolates keep the symbols in order in right-to-left languages. */
export const passwordRule = (locale: string | null | undefined) => `${copy[locale ?? "en"] ?? copy.en} \u2066${PASSWORD_SYMBOLS}\u2069`;
