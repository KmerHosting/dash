// "You are already signed in" prompt on the sign-in and sign-up screens, in the 20 Dashboard languages.
type SessionCopy = { title: string; body: string; go: string; stay: string };

const copy: Record<string, SessionCopy> = {
  en: { title: "You're already signed in", body: "An active session was found on this device. Go to your Dashboard, or stay here to use another account.", go: "Go to Dashboard", stay: "Stay here" },
  fr: { title: "Vous êtes déjà connecté", body: "Une session active existe sur cet appareil. Allez à votre tableau de bord, ou restez ici pour utiliser un autre compte.", go: "Aller au tableau de bord", stay: "Rester ici" },
  es: { title: "Ya has iniciado sesión", body: "Hay una sesión activa en este dispositivo. Ve a tu panel o quédate aquí para usar otra cuenta.", go: "Ir al panel", stay: "Quedarme aquí" },
  pt: { title: "Já tem sessão iniciada", body: "Existe uma sessão ativa neste dispositivo. Vá para o seu painel ou fique aqui para usar outra conta.", go: "Ir para o painel", stay: "Ficar aqui" },
  de: { title: "Sie sind bereits angemeldet", body: "Auf diesem Gerät besteht eine aktive Sitzung. Gehen Sie zu Ihrem Dashboard oder bleiben Sie hier, um ein anderes Konto zu nutzen.", go: "Zum Dashboard", stay: "Hier bleiben" },
  "zh-Hans": { title: "您已登录", body: "此设备上存在有效会话。前往控制台，或留在此页使用其他账户。", go: "前往控制台", stay: "留在此页" },
  "zh-Hant": { title: "您已登入", body: "此裝置上存在有效的工作階段。前往控制台，或留在此頁使用其他帳戶。", go: "前往控制台", stay: "留在此頁" },
  ar: { title: "أنت مسجّل الدخول بالفعل", body: "توجد جلسة نشطة على هذا الجهاز. انتقل إلى لوحة التحكم أو ابقَ هنا لاستخدام حساب آخر.", go: "الانتقال إلى لوحة التحكم", stay: "البقاء هنا" },
  hi: { title: "आप पहले से साइन इन हैं", body: "इस डिवाइस पर एक सक्रिय सत्र है। अपने डैशबोर्ड पर जाएँ, या किसी अन्य खाते के लिए यहीं रहें।", go: "डैशबोर्ड पर जाएँ", stay: "यहीं रहें" }, pa: { title: "ਤੁਸੀਂ ਪਹਿਲਾਂ ਹੀ ਸਾਈਨ ਇਨ ਹੋ", body: "ਇਸ ਡਿਵਾਈਸ ਉੱਤੇ ਇੱਕ ਸਰਗਰਮ ਸੈਸ਼ਨ ਹੈ. ਆਪਣੇ ਡੈਸ਼ਬੋਰਡ ਉੱਤੇ ਜਾਓ, ਜਾਂ ਕਿਸੇ ਹੋਰ ਖਾਤੇ ਲਈ ਇੱਥੇ ਹੀ ਰਹੋ.", go: "ਡੈਸ਼ਬੋਰਡ ਉੱਤੇ ਜਾਓ", stay: "ਇੱਥੇ ਹੀ ਰਹੋ" }, gu: { title: "તમે પહેલેથી સાઇન ઇન છો", body: "આ ડિવાઇસ પર એક સક્રિય સેશન છે. તમારા ડેશબોર્ડ પર જાઓ, અથવા અન્ય ખાતા માટે અહીં જ રહો.", go: "ડેશબોર્ડ પર જાઓ", stay: "અહીં જ રહો" }, mr: { title: "तुम्ही आधीच साइन इन आहात", body: "या डिव्हाइसवर एक सक्रिय सेशन आहे. तुमच्या डॅशबोर्डवर जा, किंवा दुसऱ्या खात्यासाठी इथेच थांबा.", go: "डॅशबोर्डवर जा", stay: "इथेच थांबा" }, te: { title: "మీరు ఇప్పటికే సైన్ ఇన్ అయి ఉన్నారు", body: "ఈ పరికరంలో యాక్టివ్ సెషన్ ఉంది. మీ డ్యాష్‌బోర్డ్‌కు వెళ్లండి, లేదా మరో ఖాతా కోసం ఇక్కడే ఉండండి.", go: "డ్యాష్‌బోర్డ్‌కు వెళ్లండి", stay: "ఇక్కడే ఉండండి" }, ta: { title: "நீங்கள் ஏற்கனவே உள்நுழைந்துள்ளீர்கள்", body: "இந்தச் சாதனத்தில் செயலில் உள்ள அமர்வு உள்ளது. உங்கள் டாஷ்போர்டுக்குச் செல்லுங்கள், அல்லது வேறு கணக்குக்காக இங்கேயே இருங்கள்.", go: "டாஷ்போர்டுக்குச் செல்", stay: "இங்கேயே இரு" },
  bn: { title: "আপনি ইতিমধ্যে সাইন ইন করেছেন", body: "এই ডিভাইসে একটি সক্রিয় সেশন আছে। ড্যাশবোর্ডে যান, অথবা অন্য অ্যাকাউন্ট ব্যবহার করতে এখানে থাকুন।", go: "ড্যাশবোর্ডে যান", stay: "এখানে থাকুন" },
  id: { title: "Anda sudah masuk", body: "Ada sesi aktif di perangkat ini. Buka Dashboard Anda, atau tetap di sini untuk memakai akun lain.", go: "Buka Dashboard", stay: "Tetap di sini" },
  ja: { title: "すでにサインインしています", body: "このデバイスに有効なセッションがあります。ダッシュボードへ進むか、別のアカウントを使う場合はこのままにしてください。", go: "ダッシュボードへ", stay: "このページにとどまる" },
  ru: { title: "Вы уже вошли", body: "На этом устройстве есть активный сеанс. Перейдите в панель управления или останьтесь, чтобы войти в другой аккаунт.", go: "В панель управления", stay: "Остаться" },
  it: { title: "Hai già effettuato l’accesso", body: "Su questo dispositivo c’è una sessione attiva. Vai alla dashboard o resta qui per usare un altro account.", go: "Vai alla dashboard", stay: "Resta qui" },
  ko: { title: "이미 로그인되어 있습니다", body: "이 기기에 활성 세션이 있습니다. 대시보드로 이동하거나 다른 계정을 사용하려면 여기에 머무르세요.", go: "대시보드로 이동", stay: "여기에 머무르기" },
  tr: { title: "Zaten oturum açtınız", body: "Bu cihazda etkin bir oturum var. Panelinize gidin ya da başka bir hesap kullanmak için burada kalın.", go: "Panele git", stay: "Burada kal" },
  vi: { title: "Bạn đã đăng nhập", body: "Thiết bị này đang có phiên hoạt động. Hãy đến Bảng điều khiển, hoặc ở lại để dùng tài khoản khác.", go: "Đến Bảng điều khiển", stay: "Ở lại đây" },
  ur: { title: "آپ پہلے ہی سائن اِن ہیں", body: "اس ڈیوائس پر ایک فعال سیشن موجود ہے۔ ڈیش بورڈ پر جائیں، یا کسی اور اکاؤنٹ کے لیے یہیں رہیں۔", go: "ڈیش بورڈ پر جائیں", stay: "یہیں رہیں" },
  nl: { title: "Je bent al aangemeld", body: "Er is een actieve sessie op dit apparaat. Ga naar je dashboard, of blijf hier om een ander account te gebruiken.", go: "Naar dashboard", stay: "Hier blijven" },
  pl: { title: "Jesteś już zalogowany", body: "Na tym urządzeniu jest aktywna sesja. Przejdź do panelu lub zostań tutaj, aby użyć innego konta.", go: "Przejdź do panelu", stay: "Zostań tutaj" },
  fa: { title: "شما قبلاً وارد شده‌اید", body: "یک نشست فعال روی این دستگاه وجود دارد. به داشبورد بروید یا برای استفاده از حساب دیگر همین‌جا بمانید.", go: "رفتن به داشبورد", stay: "ماندن در اینجا" },
};

export function authSessionCopy(locale: string): SessionCopy {
  return copy[locale] ?? copy.en;
}
