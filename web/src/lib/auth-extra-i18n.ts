import type { KmerLocale } from "@kmerhosting/i18n";

// Short auth texts added with the KmerHosting UI refresh (recovery states, field placeholders).
// Every supported locale is listed; scripts/audit-dash-i18n.ts fails when one is missing.
export type AuthExtraCopy = {
  checkEmail: string;
  recoverySentTo: string;
  linkExpired: string;
  sendNewLink: string;
  resendIn: string;
  resendLink: string;
  phoneNumber: string;
  callingCode: string;
};

export const AUTH_EXTRA_COPY: Record<KmerLocale, AuthExtraCopy> = {
  en: { checkEmail: "Check your email", recoverySentTo: "If an account uses this address, a recovery link is on its way:", linkExpired: "This recovery link has expired", sendNewLink: "Send a new link", resendIn: "Resend in", resendLink: "Resend link", phoneNumber: "Phone number", callingCode: "Calling code" },
  fr: { checkEmail: "Consultez vos e-mails", recoverySentTo: "Si un compte utilise cette adresse, un lien de récupération est en route :", linkExpired: "Ce lien de récupération a expiré", sendNewLink: "Recevoir un nouveau lien", resendIn: "Renvoyer dans", resendLink: "Renvoyer le lien", phoneNumber: "Numéro de téléphone", callingCode: "Indicatif" },
  es: { checkEmail: "Revisa tu correo", recoverySentTo: "Si una cuenta usa esta dirección, recibirá un enlace de recuperación:", linkExpired: "Este enlace de recuperación ha caducado", sendNewLink: "Enviar un enlace nuevo", resendIn: "Reenviar en", resendLink: "Reenviar enlace", phoneNumber: "Número de teléfono", callingCode: "Prefijo" },
  pt: { checkEmail: "Verifique o seu e-mail", recoverySentTo: "Se uma conta usar este endereço, receberá uma ligação de recuperação:", linkExpired: "Esta ligação de recuperação expirou", sendNewLink: "Enviar nova ligação", resendIn: "Reenviar em", resendLink: "Reenviar ligação", phoneNumber: "Número de telefone", callingCode: "Indicativo" },
  de: { checkEmail: "Prüfen Sie Ihre E-Mails", recoverySentTo: "Wenn ein Konto diese Adresse nutzt, ist ein Wiederherstellungslink unterwegs:", linkExpired: "Dieser Wiederherstellungslink ist abgelaufen", sendNewLink: "Neuen Link senden", resendIn: "Erneut senden in", resendLink: "Link erneut senden", phoneNumber: "Telefonnummer", callingCode: "Ländervorwahl" },
  "zh-Hans": { checkEmail: "请查看您的邮箱", recoverySentTo: "如果有账户使用此地址，恢复链接正在发送中：", linkExpired: "此恢复链接已过期", sendNewLink: "发送新链接", resendIn: "重新发送倒计时", resendLink: "重新发送链接", phoneNumber: "电话号码", callingCode: "国际区号" },
  ar: { checkEmail: "تحقق من بريدك الإلكتروني", recoverySentTo: "إذا كان هناك حساب يستخدم هذا العنوان، فرابط الاسترداد في الطريق إليه:", linkExpired: "انتهت صلاحية رابط الاسترداد هذا", sendNewLink: "إرسال رابط جديد", resendIn: "إعادة الإرسال بعد", resendLink: "إعادة إرسال الرابط", phoneNumber: "رقم الهاتف", callingCode: "رمز الاتصال الدولي" },
  hi: { checkEmail: "अपना ईमेल देखें", recoverySentTo: "अगर इस पते से कोई खाता है, तो रिकवरी लिंक भेजा जा रहा है:", linkExpired: "यह रिकवरी लिंक समाप्त हो गया है", sendNewLink: "नया लिंक भेजें", resendIn: "फिर से भेजें", resendLink: "लिंक फिर से भेजें", phoneNumber: "फ़ोन नंबर", callingCode: "देश कोड" },
  bn: { checkEmail: "আপনার ইমেল দেখুন", recoverySentTo: "এই ঠিকানায় কোনো অ্যাকাউন্ট থাকলে একটি পুনরুদ্ধার লিঙ্ক পাঠানো হচ্ছে:", linkExpired: "এই পুনরুদ্ধার লিঙ্কের মেয়াদ শেষ", sendNewLink: "নতুন লিঙ্ক পাঠান", resendIn: "আবার পাঠান", resendLink: "লিঙ্ক আবার পাঠান", phoneNumber: "ফোন নম্বর", callingCode: "দেশের কোড" },
  id: { checkEmail: "Periksa email Anda", recoverySentTo: "Jika ada akun dengan alamat ini, tautan pemulihan sedang dikirim:", linkExpired: "Tautan pemulihan ini sudah kedaluwarsa", sendNewLink: "Kirim tautan baru", resendIn: "Kirim ulang dalam", resendLink: "Kirim ulang tautan", phoneNumber: "Nomor telepon", callingCode: "Kode negara" },
  ja: { checkEmail: "メールを確認してください", recoverySentTo: "このアドレスのアカウントがある場合、復旧リンクを送信しました:", linkExpired: "この復旧リンクの有効期限が切れています", sendNewLink: "新しいリンクを送信", resendIn: "再送信まで", resendLink: "リンクを再送信", phoneNumber: "電話番号", callingCode: "国番号" },
  ru: { checkEmail: "Проверьте почту", recoverySentTo: "Если аккаунт с этим адресом существует, ссылка для восстановления уже отправлена:", linkExpired: "Срок действия ссылки истёк", sendNewLink: "Отправить новую ссылку", resendIn: "Повторно через", resendLink: "Отправить ссылку снова", phoneNumber: "Номер телефона", callingCode: "Код страны" },
  it: { checkEmail: "Controlla la tua email", recoverySentTo: "Se un account usa questo indirizzo, un link di recupero è in arrivo:", linkExpired: "Questo link di recupero è scaduto", sendNewLink: "Invia un nuovo link", resendIn: "Reinvia tra", resendLink: "Reinvia il link", phoneNumber: "Numero di telefono", callingCode: "Prefisso" },
  ko: { checkEmail: "이메일을 확인하세요", recoverySentTo: "이 주소를 사용하는 계정이 있다면 복구 링크가 발송되었습니다:", linkExpired: "이 복구 링크가 만료되었습니다", sendNewLink: "새 링크 보내기", resendIn: "다시 보내기까지", resendLink: "링크 다시 보내기", phoneNumber: "전화번호", callingCode: "국가 번호" },
  tr: { checkEmail: "E-postanızı kontrol edin", recoverySentTo: "Bu adresi kullanan bir hesap varsa kurtarma bağlantısı gönderiliyor:", linkExpired: "Bu kurtarma bağlantısının süresi doldu", sendNewLink: "Yeni bağlantı gönder", resendIn: "Yeniden gönder:", resendLink: "Bağlantıyı yeniden gönder", phoneNumber: "Telefon numarası", callingCode: "Ülke kodu" },
  vi: { checkEmail: "Kiểm tra email của bạn", recoverySentTo: "Nếu có tài khoản dùng địa chỉ này, liên kết khôi phục đang được gửi:", linkExpired: "Liên kết khôi phục này đã hết hạn", sendNewLink: "Gửi liên kết mới", resendIn: "Gửi lại sau", resendLink: "Gửi lại liên kết", phoneNumber: "Số điện thoại", callingCode: "Mã quốc gia" },
  ur: { checkEmail: "اپنی ای میل دیکھیں", recoverySentTo: "اگر اس پتے سے کوئی اکاؤنٹ ہے تو بحالی کا لنک بھیجا جا رہا ہے:", linkExpired: "بحالی کے اس لنک کی میعاد ختم ہو گئی ہے", sendNewLink: "نیا لنک بھیجیں", resendIn: "دوبارہ بھیجیں", resendLink: "لنک دوبارہ بھیجیں", phoneNumber: "فون نمبر", callingCode: "ملک کا کوڈ" },
  nl: { checkEmail: "Controleer je e-mail", recoverySentTo: "Als er een account met dit adres bestaat, is er een herstellink onderweg:", linkExpired: "Deze herstellink is verlopen", sendNewLink: "Nieuwe link sturen", resendIn: "Opnieuw over", resendLink: "Link opnieuw sturen", phoneNumber: "Telefoonnummer", callingCode: "Landcode" },
  pl: { checkEmail: "Sprawdź pocztę", recoverySentTo: "Jeśli istnieje konto z tym adresem, link odzyskiwania jest w drodze:", linkExpired: "Ten link odzyskiwania wygasł", sendNewLink: "Wyślij nowy link", resendIn: "Wyślij ponownie za", resendLink: "Wyślij link ponownie", phoneNumber: "Numer telefonu", callingCode: "Numer kierunkowy" },
  fa: { checkEmail: "ایمیل خود را بررسی کنید", recoverySentTo: "اگر حسابی از این نشانی استفاده کند، پیوند بازیابی در راه است:", linkExpired: "این پیوند بازیابی منقضی شده است", sendNewLink: "ارسال پیوند جدید", resendIn: "ارسال دوباره تا", resendLink: "ارسال دوباره پیوند", phoneNumber: "شماره تلفن", callingCode: "کد کشور" },
  ta: { checkEmail: "உங்கள் மின்னஞ்சலைப் பாருங்கள்", recoverySentTo: "இந்த முகவரியுடன் கணக்கு இருந்தால், மீட்பு இணைப்பு அனுப்பப்படுகிறது:", linkExpired: "இந்த மீட்பு இணைப்பு காலாவதியானது", sendNewLink: "புதிய இணைப்பை அனுப்பு", resendIn: "மீண்டும் அனுப்ப", resendLink: "இணைப்பை மீண்டும் அனுப்பு", phoneNumber: "தொலைபேசி எண்", callingCode: "நாட்டுக் குறியீடு" },
  te: { checkEmail: "మీ ఈమెయిల్ చూడండి", recoverySentTo: "ఈ చిరునామాతో ఖాతా ఉంటే, రికవరీ లింక్ పంపబడుతోంది:", linkExpired: "ఈ రికవరీ లింక్ గడువు ముగిసింది", sendNewLink: "కొత్త లింక్ పంపండి", resendIn: "మళ్లీ పంపడానికి", resendLink: "లింక్ మళ్లీ పంపండి", phoneNumber: "ఫోన్ నంబర్", callingCode: "దేశ కోడ్" },
  mr: { checkEmail: "तुमचा ईमेल पाहा", recoverySentTo: "या पत्त्याचे खाते असल्यास, रिकव्हरी लिंक पाठवली जात आहे:", linkExpired: "ही रिकव्हरी लिंक कालबाह्य झाली आहे", sendNewLink: "नवीन लिंक पाठवा", resendIn: "पुन्हा पाठवा", resendLink: "लिंक पुन्हा पाठवा", phoneNumber: "फोन नंबर", callingCode: "देश कोड" },
  gu: { checkEmail: "તમારો ઇમેઇલ જુઓ", recoverySentTo: "જો આ સરનામે ખાતું હોય, તો રિકવરી લિંક મોકલાઈ રહી છે:", linkExpired: "આ રિકવરી લિંકની મુદત પૂરી થઈ છે", sendNewLink: "નવી લિંક મોકલો", resendIn: "ફરી મોકલો", resendLink: "લિંક ફરી મોકલો", phoneNumber: "ફોન નંબર", callingCode: "દેશ કોડ" },
  pa: { checkEmail: "ਆਪਣੀ ਈਮੇਲ ਵੇਖੋ", recoverySentTo: "ਜੇ ਇਸ ਪਤੇ ਨਾਲ ਖਾਤਾ ਹੈ, ਤਾਂ ਰਿਕਵਰੀ ਲਿੰਕ ਭੇਜਿਆ ਜਾ ਰਿਹਾ ਹੈ:", linkExpired: "ਇਸ ਰਿਕਵਰੀ ਲਿੰਕ ਦੀ ਮਿਆਦ ਖਤਮ ਹੋ ਗਈ ਹੈ", sendNewLink: "ਨਵਾਂ ਲਿੰਕ ਭੇਜੋ", resendIn: "ਮੁੜ ਭੇਜੋ", resendLink: "ਲਿੰਕ ਮੁੜ ਭੇਜੋ", phoneNumber: "ਫ਼ੋਨ ਨੰਬਰ", callingCode: "ਦੇਸ਼ ਕੋਡ" },
};

export function authExtraCopy(locale: string): AuthExtraCopy {
  return AUTH_EXTRA_COPY[locale as KmerLocale] ?? AUTH_EXTRA_COPY.en;
}
