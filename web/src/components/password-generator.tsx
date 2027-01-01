import { createSignal } from "solid-js";
import { Button } from "@/carbon";
import { Password } from "@/carbon/icons";
import { currentDashCopy } from "@/lib/dash-i18n";

const copy: Record<string, [string, string]> = {
  en: ["Generate a strong password", "A strong password was generated and copied. Use the eye to see it."],
  fr: ["Générer un mot de passe fort", "Un mot de passe fort a été généré et copié. Utilisez l’œil pour l’afficher."],
  es: ["Generar una contraseña segura", "Se generó y copió una contraseña segura. Usa el ojo para verla."],
  pt: ["Gerar uma palavra-passe forte", "Foi gerada e copiada uma palavra-passe forte. Use o olho para a ver."],
  de: ["Starkes Passwort erzeugen", "Ein starkes Passwort wurde erzeugt und kopiert. Mit dem Auge anzeigen."],
  "zh-Hans": ["生成强密码", "已生成并复制强密码。点击眼睛图标即可查看。"],
  "zh-Hant": ["產生強密碼", "已產生並複製強密碼。點擊眼睛圖示即可查看。"],
  ar: ["إنشاء كلمة مرور قوية", "تم إنشاء كلمة مرور قوية ونسخها. استخدم أيقونة العين لعرضها."],
  hi: ["मज़बूत पासवर्ड बनाएँ", "एक मज़बूत पासवर्ड बनाकर कॉपी कर दिया गया। देखने के लिए आँख वाले आइकन का उपयोग करें।"], pa: ["ਮਜ਼ਬੂਤ ਪਾਸਵਰਡ ਬਣਾਓ", "ਮਜ਼ਬੂਤ ਪਾਸਵਰਡ ਬਣਾ ਕੇ ਕਾਪੀ ਕਰ ਦਿੱਤਾ ਗਿਆ. ਵੇਖਣ ਲਈ ਅੱਖ ਵਾਲਾ ਆਈਕਨ ਵਰਤੋ."], gu: ["મજબૂત પાસવર્ડ બનાવો", "એક મજબૂત પાસવર્ડ બનાવીને કૉપિ કરવામાં આવ્યો. જોવા માટે આંખના આઇકનનો ઉપયોગ કરો."], mr: ["मजबूत पासवर्ड तयार करा", "मजबूत पासवर्ड तयार करून कॉपी केला आहे. पाहण्यासाठी डोळ्याचा आयकॉन वापरा."], te: ["బలమైన పాస్‌వర్డ్ తయారు చేయండి", "బలమైన పాస్‌వర్డ్ తయారు చేసి కాపీ చేయబడింది. చూడటానికి కన్ను ఐకాన్ ఉపయోగించండి."], ta: ["வலுவான கடவுச்சொல்லை உருவாக்கு", "வலுவான கடவுச்சொல் உருவாக்கப்பட்டு நகலெடுக்கப்பட்டது. பார்க்க கண் ஐகானைப் பயன்படுத்தவும்."],
  bn: ["শক্তিশালী পাসওয়ার্ড তৈরি করুন", "একটি শক্তিশালী পাসওয়ার্ড তৈরি ও কপি করা হয়েছে। দেখতে চোখের আইকন ব্যবহার করুন।"],
  id: ["Buat kata sandi kuat", "Kata sandi kuat telah dibuat dan disalin. Gunakan ikon mata untuk melihatnya."],
  ja: ["強力なパスワードを生成", "強力なパスワードを生成してコピーしました。目のアイコンで表示できます。"],
  ru: ["Сгенерировать надёжный пароль", "Надёжный пароль создан и скопирован. Нажмите на глаз, чтобы увидеть его."],
  it: ["Genera una password sicura", "È stata generata e copiata una password sicura. Usa l’occhio per vederla."],
  ko: ["강력한 비밀번호 생성", "강력한 비밀번호를 생성하고 복사했습니다. 눈 아이콘으로 확인하세요."],
  tr: ["Güçlü parola oluştur", "Güçlü bir parola oluşturuldu ve kopyalandı. Görmek için göz simgesini kullanın."],
  vi: ["Tạo mật khẩu mạnh", "Đã tạo và sao chép mật khẩu mạnh. Dùng biểu tượng con mắt để xem."],
  ur: ["مضبوط پاس ورڈ بنائیں", "ایک مضبوط پاس ورڈ بنا کر کاپی کر دیا گیا۔ دیکھنے کے لیے آنکھ کا آئیکن استعمال کریں۔"],
  nl: ["Sterk wachtwoord genereren", "Er is een sterk wachtwoord gemaakt en gekopieerd. Gebruik het oog om het te zien."],
  pl: ["Wygeneruj silne hasło", "Wygenerowano i skopiowano silne hasło. Użyj ikony oka, aby je zobaczyć."],
  fa: ["ساخت گذرواژه قوی", "یک گذرواژه قوی ساخته و کپی شد. برای دیدن آن از آیکن چشم استفاده کنید."],
};

/** "Generate a strong password" and "generated and copied", in the given language. */
export function passwordGeneratorCopy(locale: string) {
  const [label, done] = copy[locale] ?? copy.en;
  return { label, done };
}

// 20 characters from a set without look-alikes, with at least one of each kind, from the browser's
// cryptographic random source.
export function generateStrongPassword(length = 20) {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "!@#$%^&*-_=+?"];
  const all = sets.join("");
  const pick = (chars: string) => {
    const buffer = new Uint32Array(1);
    let value: number;
    const limit = Math.floor(0x100000000 / chars.length) * chars.length;
    do { crypto.getRandomValues(buffer); value = buffer[0]; } while (value >= limit);
    return chars[value % chars.length];
  };
  const characters = [...sets.map(pick), ...Array.from({ length: length - sets.length }, () => pick(all))];
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    const swap = buffer[0] % (index + 1);
    [characters[index], characters[swap]] = [characters[swap], characters[index]];
  }
  return characters.join("");
}

// Fills the new-password fields with a strong password and copies it to the clipboard.
export function PasswordGenerateButton(props: { onGenerate: (password: string) => void; disabled?: boolean }) {
  const __dashCopy = currentDashCopy;
  const label = () => passwordGeneratorCopy(__dashCopy().locale).label, done = () => passwordGeneratorCopy(__dashCopy().locale).done;
  const [generated, setGenerated] = createSignal(false);
  return (
    <div class="password-generate">
      <Button data-kh-notrack
        kind="ghost"
        size="sm"
        renderIcon={Password}
        disabled={props.disabled}
        onClick={() => {
          const password = generateStrongPassword();
          props.onGenerate(password);
          void navigator.clipboard?.writeText(password).catch(() => undefined);
          setGenerated(true);
        }}
      >
        {label()}
      </Button>
      {generated() ? <p class="password-generate__note" role="status">{done()}</p> : null}
    </div>
  );
}
