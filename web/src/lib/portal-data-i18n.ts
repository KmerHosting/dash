import { normalizeLocale, type KmerLocale } from "@/lib/locales";
import type { PortalItem } from "./portal-data";
import { localizeCopy } from "./ui-i18n";

type PortalTranslation = Partial<Pick<PortalItem, "name" | "description" | "preview" | "notes">>;

// Portal entries are data, not JSX. Keeping their copy here means catalog
// cards, availability lanes and the info dialog always use the same locale.
// English remains the last-resort fallback for a newly added entry.
const translations: Partial<Record<KmerLocale, Record<string, PortalTranslation>>> = {
  fr: {
    domains: { name: "Enregistrement de domaines", description: "Enregistrez, transférez, renouvelez et gérez vos noms de domaine.", preview: "Recherchez, enregistrez et gérez vos domaines depuis le portail dédié KmerHosting.", notes: ["Enregistrer, renouveler et transférer des domaines", "Gérer les zones et enregistrements DNS pris en charge", "Suivre le cycle de vie depuis le portail de domaines"] },
    email: { name: "Hébergement e-mail", description: "Boîtes mail professionnelles avec limites de forfait, Roundcube, IMAP et SMTP.", preview: "Gérez vos boîtes mail, domaines et paramètres de distribution.", notes: ["Les limites de boîtes, stockage et domaines suivent le forfait", "Accès Roundcube, IMAP et SMTP", "Filtres, alias et contrôle de distribution"] },
    lxc: { name: "Hébergement VPS LXC", description: "Conteneurs Linux avec calcul AMD EPYC, RAM DDR4, stockage NVMe et snapshots.", preview: "Déployez des conteneurs Linux légers avec accès root et SSH.", notes: ["Les limites CPU, RAM, stockage et trafic suivent le forfait", "Stockage NVMe et snapshots", "Accès root et SSH"] },
    "shared-directadmin": { name: "Hébergement mutualisé DirectAdmin", description: "Hébergement DirectAdmin avec stockage NVMe, LiteSpeed, sauvegardes et runtimes développeur.", preview: "Hébergez vos sites avec DirectAdmin, LiteSpeed, sauvegardes et runtimes pris en charge.", notes: ["Les limites site, e-mail, base et ressources suivent le forfait", "PHP avec accès Node.js et Python pris en charge", "SSL, migration et sauvegardes selon le forfait"] },
    "shared-cpanel": { name: "Hébergement mutualisé cPanel", description: "Hébergement cPanel avec stockage NVMe, sauvegardes et runtimes développeur.", preview: "Hébergez vos sites avec cPanel, sauvegardes et runtimes pris en charge.", notes: ["Les limites site, e-mail, base et ressources suivent le forfait", "Accès PHP, Node.js et Python selon le forfait", "AutoSSL, migration et sauvegardes selon le forfait"] },
    mcp: { name: "MCP", description: "Connectez les outils KmerHosting à des clients IA compatibles via MCP.", preview: "Utilisez OAuth hébergé pour les clients MCP distants ou stdio local lorsqu’un client s’exécute sur votre machine.", notes: ["Endpoint MCP hébergé avec OAuth 2.1 et PKCE", "Mode stdio local pour les clients capables de lancer des serveurs MCP", "Accès par scopes avec confirmation explicite pour les actions sensibles"] },
    sdk: { name: "SDK KmerHosting", description: "Utilisez les bibliothèques officielles KmerHosting en TypeScript, Python, PHP, Java et Rust.", preview: "Choisissez le SDK adapté à votre stack et conservez l’authentification API côté serveur.", notes: ["Packages TypeScript, Python, PHP, Java et Rust", "Modèle de ressources commun pour compte, domaines, hébergement, e-mail, LXC et KVM", "Authentification par clé API et écritures idempotentes"] },
    cli: { name: "CLI KmerHosting", description: "Exécutez les workflows KmerHosting depuis un terminal ou une CI.", preview: "Utilisez la CLI pour automatiser des opérations répétables sans écrire un client API complet.", notes: ["Commandes compte, domaines, hébergement, LXC et KVM", "Sortie JSON pour l’automatisation et la CI", "Authentification par clé API à scopes"] },
    "developer-api": { name: "API développeur", description: "Appelez directement l’API REST KmerHosting avec des clés API à scopes et des endpoints documentés.", preview: "Utilisez des requêtes HTTPS directes lorsque vous avez besoin de contrôler précisément les requêtes et les réponses.", notes: ["Endpoints REST versionnés sous /v1", "Clés API à scopes et idempotence pour les écritures prises en charge", "La référence OpenAPI fait foi pour les formats de requête et de réponse"] },
  },
  es: {
    domains: { name: "Registro de dominios", description: "Registra, transfiere, renueva y administra tus dominios.", preview: "Busca, registra y administra dominios desde el portal de KmerHosting.", notes: ["Registrar, renovar y transferir dominios", "Administrar zonas y registros DNS compatibles", "Seguir el ciclo de vida del dominio"] },
    email: { name: "Alojamiento de correo", description: "Buzones profesionales con límites claros, Roundcube, IMAP y SMTP.", preview: "Administra buzones, dominios y la entrega de correo.", notes: ["Los límites dependen del plan", "Acceso Roundcube, IMAP y SMTP", "Filtros, alias y controles de entrega"] },
    lxc: { name: "Alojamiento VPS LXC", description: "Contenedores Linux con CPU AMD EPYC, RAM DDR4, almacenamiento NVMe y snapshots.", preview: "Despliega contenedores Linux ligeros con acceso root y SSH.", notes: ["Los límites de CPU, RAM, almacenamiento y tráfico dependen del plan", "Almacenamiento NVMe y snapshots", "Acceso root y SSH"] },
  },
  de: {
    domains: { name: "Domainregistrierung", description: "Unterstützte Domains registrieren, übertragen, verlängern und verwalten.", preview: "Domains im KmerHosting-Domainportal suchen, registrieren und verwalten." },
    email: { name: "E-Mail-Hosting", description: "Professionelle Postfächer mit Planlimits, Roundcube, IMAP und SMTP.", preview: "Postfächer, Domains und Zustellung verwalten." },
    lxc: { name: "LXC-VPS-Hosting", description: "Linux-Container mit AMD-EPYC-CPU, DDR4-RAM, NVMe-Speicher und Snapshots.", preview: "Leichte Linux-Container mit Root- und SSH-Zugriff bereitstellen." },
  },
  "zh-Hans": {
    domains: { name: "域名注册", description: "注册、转移、续费和管理受支持的域名。", preview: "在 KmerHosting 域名门户中搜索、注册和管理域名。" },
    email: { name: "电子邮件托管", description: "提供明确套餐限制、Roundcube、IMAP 和 SMTP 的专业邮箱。", preview: "管理专业邮箱、域名和投递设置。" },
    lxc: { name: "LXC VPS 托管", description: "使用 AMD EPYC、DDR4 RAM、NVMe 存储和 snapshot 的 Linux 容器。", preview: "部署带 root 和 SSH 访问的轻量 Linux 容器。" },
  },
  "zh-Hant": {
    domains: { name: "網域註冊", description: "註冊、轉移、續費和管理受支援的網域。", preview: "在 KmerHosting 網域門戶中搜尋、註冊和管理網域。" },
    email: { name: "電子信箱託管", description: "提供明確方案限制、Roundcube、IMAP 和 SMTP 的專業電子信箱。", preview: "管理專業電子信箱、網域和投遞設定。" },
    lxc: { name: "LXC VPS 託管", description: "使用 AMD EPYC、DDR4 RAM、NVMe 儲存和 snapshot 的 Linux 容器。", preview: "部署具備 root 和 SSH 存取權限的輕量 Linux 容器。" },
  },
  ar: {
    domains: { name: "تسجيل النطاقات", description: "سجّل النطاقات المدعومة وانقلها وجدّدها وأدرها.", preview: "ابحث عن النطاقات وسجّلها وأدرها من بوابة KmerHosting." },
    email: { name: "استضافة البريد الإلكتروني", description: "صناديق بريد احترافية مع حدود واضحة وRoundcube وIMAP وSMTP.", preview: "أدر صناديق البريد والنطاقات وإعدادات التسليم." },
    lxc: { name: "استضافة VPS ‏LXC", description: "حاويات Linux مع AMD EPYC وRAM DDR4 وتخزين NVMe و snapshots.", preview: "انشر حاويات Linux خفيفة مع وصول root وSSH." },
  },
  fa: {
    domains: { name: "ثبت دامنه", description: "دامنه‌های پشتیبانی‌شده را ثبت، منتقل، تمدید و مدیریت کنید.", preview: "دامنه‌ها را در پرتال دامنه KmerHosting جست‌وجو و مدیریت کنید." },
    email: { name: "میزبانی ایمیل", description: "صندوق‌های ایمیل حرفه‌ای با محدودیت‌های مشخص، Roundcube، IMAP و SMTP.", preview: "صندوق‌ها، دامنه‌ها و تنظیمات تحویل را مدیریت کنید." },
    lxc: { name: "میزبانی VPS ‏LXC", description: "کانتینرهای Linux با AMD EPYC، RAM DDR4، ذخیره‌سازی NVMe و snapshot.", preview: "کانتینرهای سبک Linux را با دسترسی root و SSH مستقر کنید." },
  },
  ur: {
    domains: { name: "ڈومین رجسٹریشن", description: "معاونت یافتہ ڈومینز رجسٹر، منتقل، تجدید اور منظم کریں۔", preview: "KmerHosting ڈومین پورٹل سے ڈومین تلاش، رجسٹر اور منظم کریں۔" },
    email: { name: "ای میل ہوسٹنگ", description: "واضح پلان حدود، Roundcube، IMAP اور SMTP کے ساتھ پیشہ ور میل باکسز۔", preview: "میل باکسز، ڈومینز اور ترسیل کی ترتیبات منظم کریں۔" },
    lxc: { name: "LXC VPS ہوسٹنگ", description: "AMD EPYC، DDR4 RAM، NVMe اسٹوریج اور snapshots والے Linux containers۔", preview: "root اور SSH رسائی کے ساتھ ہلکے Linux containers تعینات کریں۔" },
  },
};

const names: Partial<Record<KmerLocale, Record<string, string>>> = {
  pt: { domains: "Registo de domínios", email: "Alojamento de e-mail", lxc: "Alojamento VPS LXC", "shared-directadmin": "Alojamento partilhado DirectAdmin", "shared-cpanel": "Alojamento partilhado cPanel", "free-hosting": "Alojamento gratuito", kvm: "Alojamento VPS KVM", "reseller-hosting": "Alojamento revendedor DirectAdmin", "bare-metal": "Servidores bare metal", "database-hosting": "Alojamento de bases de dados", "ssl-certificates": "Certificados SSL", mcp: "MCP", sdk: "SDK KmerHosting", cli: "CLI KmerHosting", "developer-api": "API de programador" },
  hi: { domains: "डोमेन पंजीकरण", email: "ईमेल होस्टिंग", lxc: "LXC VPS होस्टिंग", "shared-directadmin": "DirectAdmin साझा होस्टिंग", "shared-cpanel": "cPanel साझा होस्टिंग", "free-hosting": "मुफ़्त होस्टिंग", kvm: "KVM VPS होस्टिंग", mcp: "MCP", sdk: "KmerHosting SDK", cli: "KmerHosting CLI", "developer-api": "डेवलपर API" }, pa: { domains: "ਡੋਮੇਨ ਰਜਿਸਟ੍ਰੇਸ਼ਨ", email: "ਈਮੇਲ ਹੋਸਟਿੰਗ", lxc: "LXC VPS ਹੋਸਟਿੰਗ", "shared-directadmin": "DirectAdmin ਸ਼ੇਅਰਡ ਹੋਸਟਿੰਗ", "shared-cpanel": "cPanel ਸ਼ੇਅਰਡ ਹੋਸਟਿੰਗ", "free-hosting": "ਮੁਫ਼ਤ ਹੋਸਟਿੰਗ", kvm: "KVM VPS ਹੋਸਟਿੰਗ", mcp: "MCP", sdk: "KmerHosting SDK", cli: "KmerHosting CLI", "developer-api": "ਡਿਵੈਲਪਰ API" }, gu: { domains: "ડોમેન રજિસ્ટ્રેશન", email: "ઇમેઇલ હોસ્ટિંગ", lxc: "LXC VPS હોસ્ટિંગ", "shared-directadmin": "DirectAdmin શેર્ડ હોસ્ટિંગ", "shared-cpanel": "cPanel શેર્ડ હોસ્ટિંગ", "free-hosting": "મફત હોસ્ટિંગ", kvm: "KVM VPS હોસ્ટિંગ", mcp: "MCP", sdk: "KmerHosting SDK", cli: "KmerHosting CLI", "developer-api": "ડેવલપર API" }, mr: { domains: "डोमेन नोंदणी", email: "ईमेल होस्टिंग", lxc: "LXC VPS होस्टिंग", "shared-directadmin": "DirectAdmin शेअर्ड होस्टिंग", "shared-cpanel": "cPanel शेअर्ड होस्टिंग", "free-hosting": "मोफत होस्टिंग", kvm: "KVM VPS होस्टिंग", mcp: "MCP", sdk: "KmerHosting SDK", cli: "KmerHosting CLI", "developer-api": "डेव्हलपर API" }, te: { domains: "డొమైన్ నమోదు", email: "ఈమెయిల్ హోస్టింగ్", lxc: "LXC VPS హోస్టింగ్", "shared-directadmin": "DirectAdmin షేర్డ్ హోస్టింగ్", "shared-cpanel": "cPanel షేర్డ్ హోస్టింగ్", "free-hosting": "ఉచిత హోస్టింగ్", kvm: "KVM VPS హోస్టింగ్", mcp: "MCP", sdk: "KmerHosting SDK", cli: "KmerHosting CLI", "developer-api": "డెవలపర్ API" }, ta: { domains: "டொமைன் பதிவு", email: "Email Hosting", lxc: "LXC VPS ஹோஸ்டிங்", "shared-directadmin": "DirectAdmin பகிரப்பட்ட ஹோஸ்டிங்", "shared-cpanel": "cPanel பகிரப்பட்ட ஹோஸ்டிங்", "free-hosting": "இலவச ஹோஸ்டிங்", kvm: "KVM VPS ஹோஸ்டிங்", mcp: "MCP", sdk: "KmerHosting SDK", cli: "KmerHosting CLI", "developer-api": "டெவலப்பர் API" },
  bn: { domains: "ডোমেইন নিবন্ধন", email: "ইমেল হোস্টিং", lxc: "LXC VPS হোস্টিং", "shared-directadmin": "DirectAdmin শেয়ার্ড হোস্টিং", "shared-cpanel": "cPanel শেয়ার্ড হোস্টিং", "free-hosting": "বিনামূল্যে হোস্টিং", kvm: "KVM VPS হোস্টিং", mcp: "MCP", sdk: "KmerHosting SDK", cli: "KmerHosting CLI", "developer-api": "ডেভেলপার API" },
  id: { domains: "Pendaftaran Domain", email: "Hosting Email", lxc: "Hosting VPS LXC", "shared-directadmin": "Hosting Bersama DirectAdmin", "shared-cpanel": "Hosting Bersama cPanel", "free-hosting": "Hosting Gratis", kvm: "Hosting VPS KVM", mcp: "MCP", sdk: "SDK KmerHosting", cli: "CLI KmerHosting", "developer-api": "API Pengembang" },
  ja: { domains: "ドメイン登録", email: "メールホスティング", lxc: "LXC VPS ホスティング", "shared-directadmin": "DirectAdmin 共有ホスティング", "shared-cpanel": "cPanel 共有ホスティング", "free-hosting": "無料ホスティング", kvm: "KVM VPS ホスティング", mcp: "MCP", sdk: "KmerHosting SDK", cli: "KmerHosting CLI", "developer-api": "開発者 API" },
  ru: { domains: "Регистрация доменов", email: "Почтовый хостинг", lxc: "LXC VPS-хостинг", "shared-directadmin": "Общий хостинг DirectAdmin", "shared-cpanel": "Общий хостинг cPanel", "free-hosting": "Бесплатный хостинг", kvm: "KVM VPS-хостинг", mcp: "MCP", sdk: "SDK KmerHosting", cli: "CLI KmerHosting", "developer-api": "API разработчика" },
  it: { domains: "Registrazione domini", email: "Hosting email", lxc: "Hosting VPS LXC", "shared-directadmin": "Hosting condiviso DirectAdmin", "shared-cpanel": "Hosting condiviso cPanel", "free-hosting": "Hosting gratuito", kvm: "Hosting VPS KVM", mcp: "MCP", sdk: "SDK KmerHosting", cli: "CLI KmerHosting", "developer-api": "API sviluppatore" },
  ko: { domains: "도메인 등록", email: "이메일 호스팅", lxc: "LXC VPS 호스팅", "shared-directadmin": "DirectAdmin 공유 호스팅", "shared-cpanel": "cPanel 공유 호스팅", "free-hosting": "무료 호스팅", kvm: "KVM VPS 호스팅", mcp: "MCP", sdk: "KmerHosting SDK", cli: "KmerHosting CLI", "developer-api": "개발자 API" },
  tr: { domains: "Alan Adı Kaydı", email: "E-posta Barındırma", lxc: "LXC VPS Barındırma", "shared-directadmin": "DirectAdmin Paylaşımlı Barındırma", "shared-cpanel": "cPanel Paylaşımlı Barındırma", "free-hosting": "Ücretsiz Barındırma", kvm: "KVM VPS Barındırma", mcp: "MCP", sdk: "KmerHosting SDK", cli: "KmerHosting CLI", "developer-api": "Geliştirici API'si" },
  vi: { domains: "Đăng ký tên miền", email: "Lưu trữ email", lxc: "Lưu trữ VPS LXC", "shared-directadmin": "Lưu trữ chia sẻ DirectAdmin", "shared-cpanel": "Lưu trữ chia sẻ cPanel", "free-hosting": "Lưu trữ miễn phí", kvm: "Lưu trữ VPS KVM", mcp: "MCP", sdk: "SDK KmerHosting", cli: "CLI KmerHosting", "developer-api": "API nhà phát triển" },
  nl: { domains: "Domeinregistratie", email: "E-mailhosting", lxc: "LXC VPS-hosting", "shared-directadmin": "DirectAdmin shared hosting", "shared-cpanel": "cPanel shared hosting", "free-hosting": "Gratis hosting", kvm: "KVM VPS-hosting", mcp: "MCP", sdk: "KmerHosting SDK", cli: "KmerHosting CLI", "developer-api": "Developer-API" },
  pl: { domains: "Rejestracja domen", email: "Hosting poczty e-mail", lxc: "Hosting VPS LXC", "shared-directadmin": "Hosting współdzielony DirectAdmin", "shared-cpanel": "Hosting współdzielony cPanel", "free-hosting": "Darmowy hosting", kvm: "Hosting VPS KVM", mcp: "MCP", sdk: "SDK KmerHosting", cli: "CLI KmerHosting", "developer-api": "API deweloperskie" },
};

export function localizedPortalItem(item: PortalItem, locale: string): PortalItem {
  const code = normalizeLocale(locale) || "en";
  const translated = translations[code]?.[item.id] || {};
  const localizedName = translated.name || names[code]?.[item.id];
  const merged = localizedName || Object.keys(translated).length ? { ...item, ...translated, name: localizedName || translated.name || item.name } : item;
  // Texts this table does not cover fall back to the shared dash text table.
  return code === "en" ? merged : { ...merged, name: localizeCopy(merged.name, code), description: localizeCopy(merged.description, code), preview: localizeCopy(merged.preview, code), notes: localizeCopy(merged.notes, code) };
}
