import { documentLocale } from "./language";
import { normalizeLocale, type KmerLocale } from "@/lib/locales";
import { COMPLETE_ACCOUNT } from "./complete-i18n";
import { localizeCopy } from "./ui-i18n";

const en = {
  emailSupportReview: "Email changes require {{support}} review.", emailSupportWord: "support", contactMissingTitle: "Contact method not available", contactNeedsPhone: "Add your phone number before choosing phone as your preferred contact method.", contactNeedsWhatsapp: "Add your WhatsApp number before choosing WhatsApp as your preferred contact method.",
  centralAccount: "Central account", accountDescription: "Manage your profile, billing details, notification preferences and password.", profilePicture: "Profile picture", imageFormats: "PNG, JPG or WebP.", changePicture: "Change picture", removePicture: "Remove picture", accountSettings: "Account settings", profile: "Profile", billing: "Billing", connectedAccounts: "Connected accounts", connectedAccountsIntro: "Link Google or GitHub to this KmerHosting account. You can then use any linked provider to sign in.", linked: "Linked", linkGoogle: "Link Google", linkGithub: "Link GitHub", firstName: "First name", lastName: "Last name", fullName: "Full name", username: "Username", emailAddress: "Email address", emailVerification: "Email changes require identity verification.", phone: "Phone number", whatsapp: "WhatsApp", company: "Company", preferredContact: "Preferred contact method", email: "Email", saveProfile: "Save profile", address: "Address", city: "City", stateRegion: "State / region", postalCode: "Postal code", country: "Country", billingCountryHelp: "Choose your billing country.", searchCountries: "Search countries", preferredLanguage: "Preferred language", languageHelp: "Type to search the available languages.", searchLanguages: "Search languages", timezone: "Time zone", bio: "Bio", website: "Website", saveBilling: "Save billing information", notificationIntro: "These preferences apply to notifications sent by your central account and connected services.", securityAlerts: "Security alerts", off: "Off", on: "On", alwaysOn: "Always on and cannot be disabled.", newsletter: "KmerHosting newsletter", savePreferences: "Save preferences", passwordIntro: "Changing your password requires a six-digit code sent to your account email.", myDataIntro: "KmerHosting stores Customer Dashboard data in an EU region. Where the GDPR applies, you may have rights of access, rectification, erasure, restriction of processing, data portability, objection, and the right to lodge a complaint with a supervisory authority.", dataExportIntro: "You can download a machine-readable copy of the personal and account data available to your central account and connected KmerHosting products. Passwords, authentication secrets, private keys and credential hashes are excluded for security.", downloadJson: "Download JSON", downloadCsv: "Download CSV", accountDeletionNote: "For account erasure, continue to Account deletion. Some records may have to be retained when required by law, accounting rules, fraud prevention or other compliance obligations.", goToDeletion: "Go to Account deletion", permanentAction: "Permanent action", deletionAvailability: "Self-service account deletion is available at least 60 days after account creation and only when no active or still-managed service remains on the account.", checkingDeletion: "Checking deletion requirements…", deletionUnavailable: "Deletion unavailable", accountAge: "Account age", minimum: "Minimum", earliestDeletion: "Earliest deletion", unavailable: "Unavailable", servicesBlocking: "Services blocking deletion", remainingCredit: "Remaining account credit", outstandingAmount: "Outstanding amount", deletionWait: "After deletion, this email address cannot be used to register another KmerHosting account for {{days}} days.", deletionRecords: "When you delete your account, your name, username, company, phone number, country, password and two-factor secret are permanently erased, and your email address is replaced by an anonymous placeholder. Your sessions, support tickets, saved contacts and connected-account links are deleted, and your API keys are revoked. Billing and transaction records are kept for legal and fraud-prevention reasons, under the anonymized account and without your name or email.", deleteAccount: "Delete my account", refreshEligibility: "Refresh eligibility", deletePermanently: "Delete account permanently", deleteModalLabel: "KmerHosting account", cannotUndo: "This cannot be undone", unavailableImmediately: "Your account will become unavailable immediately.", deletionPhraseHelp: "Type this exact phrase. The date and minute update automatically:", confirmationPhrase: "Confirmation phrase", phraseMismatch: "The phrase must match the current date and minute exactly.", cancel: "Cancel", deleting: "Deleting…", changing: "Changing password…", saving: "Saving changes…", sending: "Sending code…", changePassword: "Change password", savePassword: "Save password", sixDigitOtp: "Six-digit OTP code", newPassword: "New password", confirmPassword: "Confirm password", passwordsMismatch: "Passwords do not match.", passwordChangeFailed: "Password change failed", unableSave: "Unable to save changes", dataExportFailed: "Data export failed", loadingAccount: "Loading account settings", errors: "Unable to load your account"
} as const;

const enWithSections = {
  ...en,
  marketingOffers: "Offers and promotions",
  marketingOffersHelp: "Promo codes, top-up bonuses and campaign banners. Security, billing and renewal notices are always sent.",
  passwordSetupIntro: "This account does not have an email password yet. Set one to also sign in with your email. Your Google or GitHub sign-in will continue to work.",
  passwordMethodLoading: "Checking your sign-in methods…",
  setPassword: "Set email password",
  unlink: "Unlink",
  unlinkConfirmTitle: "Unlink provider",
  unlinkConfirm: "Unlink {{provider}} from this account? You will no longer be able to use it to sign in.",
  unlinkLastIdentity: "Keep at least one other sign-in method linked before unlinking this provider.",
  unlinkFailed: "Unable to unlink this provider. Please try again.",
  unlinkGoogle: "Unlink Google",
  unlinkGithub: "Unlink GitHub",
  notifications: "Notifications",
  security: "Security",
  myData: "My Data",
  accountDeletion: "Account deletion",
  sessions: "Active sessions",
  sessionsIntro: "Review every active KmerHosting sign-in. Sessions expire after 7 days maximum or 24 hours without account activity.",
  refreshSessions: "Refresh",
  logoutOtherSessions: "Log out other sessions",
  loggingOut: "Logging out…",
  sessionsUnavailable: "Sessions unavailable",
  sessionsLoadFailed: "Unable to load active sessions.",
  sessionRevokeFailed: "Unable to log out this session.",
  loadingSessions: "Loading active sessions…",
  noActiveSessions: "No active sessions were found.",
  currentSession: "Current session",
  notReported: "Not reported",
  logOutSession: "Log out",
  lastActive: "Last active",
  signedIn: "Signed in",
  tokenRefreshed: "Token refreshed",
  sessionUpdated: "Session updated",
  sessionExpires: "Maximum expiry",
  inactivityExpires: "Inactivity expiry",
  assuranceLevel: "Authentication level",
  sessionId: "Session ID",
  userAgent: "Full user agent",
} as const;
type AccountOverride = Partial<Record<keyof typeof enWithSections, string>>;
const overrides: Partial<Record<KmerLocale, AccountOverride>> = {
  fr: { centralAccount: "Compte central", accountDescription: "Gérez votre profil, vos informations de facturation, vos notifications et votre mot de passe.", profilePicture: "Photo de profil", imageFormats: "PNG, JPG ou WebP.", changePicture: "Modifier la photo", accountSettings: "Paramètres du compte", profile: "Profil", billing: "Facturation", connectedAccounts: "Comptes connectés", connectedAccountsIntro: "Liez Google ou GitHub à ce compte KmerHosting. Vous pourrez ensuite vous connecter avec n’importe quel fournisseur lié.", linked: "Lié", linkGoogle: "Lier Google", linkGithub: "Lier GitHub", firstName: "Prénom", lastName: "Nom", fullName: "Nom complet", username: "Nom d’utilisateur", emailAddress: "Adresse e-mail", phone: "Numéro de téléphone", company: "Entreprise", preferredContact: "Méthode de contact préférée", saveProfile: "Enregistrer le profil", address: "Adresse", city: "Ville", stateRegion: "État / région", postalCode: "Code postal", country: "Pays", preferredLanguage: "Langue préférée", timezone: "Fuseau horaire", saveBilling: "Enregistrer les informations de facturation", notificationIntro: "Ces préférences s’appliquent aux notifications envoyées par votre compte central et les services connectés.", securityAlerts: "Alertes de sécurité", alwaysOn: "Toujours activées et non désactivables.", newsletter: "Newsletter KmerHosting", savePreferences: "Enregistrer les préférences", passwordIntro: "La modification du mot de passe nécessite un code à six chiffres envoyé à votre adresse e-mail.", myDataIntro: "KmerHosting conserve les données du Customer Dashboard dans une région de l’Union européenne.", downloadJson: "Télécharger JSON", downloadCsv: "Télécharger CSV", permanentAction: "Action définitive", deletionUnavailable: "Suppression indisponible", deleteAccount: "Supprimer mon compte", refreshEligibility: "Actualiser l’éligibilité", deletePermanently: "Supprimer définitivement le compte", cannotUndo: "Cette action est irréversible", cancel: "Annuler", deleting: "Suppression…", changing: "Modification…", saving: "Enregistrement…", sending: "Envoi du code…", changePassword: "Modifier le mot de passe", savePassword: "Enregistrer le mot de passe", sixDigitOtp: "Code OTP à six chiffres", newPassword: "Nouveau mot de passe", confirmPassword: "Confirmer le mot de passe", passwordsMismatch: "Les mots de passe ne correspondent pas.", passwordChangeFailed: "Échec du changement de mot de passe" },
  es: { centralAccount: "Cuenta central", accountSettings: "Configuración de la cuenta", profile: "Perfil", billing: "Facturación", notifications: "Notificaciones", security: "Seguridad", myData: "Mis datos", accountDeletion: "Eliminar cuenta", firstName: "Nombre", lastName: "Apellidos", emailAddress: "Correo electrónico", phone: "Teléfono", company: "Empresa", saveProfile: "Guardar perfil", address: "Dirección", city: "Ciudad", country: "País", preferredLanguage: "Idioma preferido", timezone: "Zona horaria", saveBilling: "Guardar información de facturación", securityAlerts: "Alertas de seguridad", newsletter: "Boletín de KmerHosting", savePreferences: "Guardar preferencias", deleteAccount: "Eliminar mi cuenta", refreshEligibility: "Actualizar elegibilidad", deletePermanently: "Eliminar cuenta permanentemente", cannotUndo: "Esta acción no se puede deshacer", cancel: "Cancelar", deleting: "Eliminando…", changing: "Cambiando…", saving: "Guardando…", sending: "Enviando código…", changePassword: "Cambiar contraseña", savePassword: "Guardar contraseña", sixDigitOtp: "Código OTP de seis dígitos", newPassword: "Nueva contraseña", confirmPassword: "Confirmar contraseña" },
  de: { centralAccount: "Zentrales Konto", accountSettings: "Kontoeinstellungen", profile: "Profil", billing: "Abrechnung", notifications: "Benachrichtigungen", security: "Sicherheit", myData: "Meine Daten", accountDeletion: "Kontolöschung", firstName: "Vorname", lastName: "Nachname", emailAddress: "E-Mail-Adresse", phone: "Telefonnummer", company: "Unternehmen", saveProfile: "Profil speichern", address: "Adresse", city: "Stadt", country: "Land", preferredLanguage: "Bevorzugte Sprache", timezone: "Zeitzone", saveBilling: "Abrechnungsdaten speichern", securityAlerts: "Sicherheitswarnungen", newsletter: "KmerHosting-Newsletter", savePreferences: "Einstellungen speichern", deleteAccount: "Mein Konto löschen", refreshEligibility: "Berechtigung aktualisieren", deletePermanently: "Konto dauerhaft löschen", cannotUndo: "Dies kann nicht rückgängig gemacht werden", cancel: "Abbrechen", deleting: "Wird gelöscht…", changing: "Wird geändert…", saving: "Wird gespeichert…", sending: "Code wird gesendet…", changePassword: "Passwort ändern", savePassword: "Passwort speichern", sixDigitOtp: "Sechsstelliger OTP-Code", newPassword: "Neues Passwort", confirmPassword: "Passwort bestätigen" },
  "zh-Hans": { centralAccount: "中央账户", accountSettings: "账户设置", profile: "个人资料", billing: "账单", notifications: "通知", security: "安全", myData: "我的数据", accountDeletion: "删除账户", firstName: "名字", lastName: "姓氏", emailAddress: "电子邮箱", phone: "电话号码", company: "公司", saveProfile: "保存个人资料", address: "地址", city: "城市", country: "国家/地区", preferredLanguage: "首选语言", timezone: "时区", saveBilling: "保存账单信息", securityAlerts: "安全提醒", newsletter: "KmerHosting 新闻通讯", savePreferences: "保存偏好", deleteAccount: "删除我的账户", refreshEligibility: "刷新资格", deletePermanently: "永久删除账户", cannotUndo: "此操作无法撤销", cancel: "取消", deleting: "正在删除…", changing: "正在修改…", saving: "正在保存…", sending: "正在发送代码…", changePassword: "修改密码", savePassword: "保存密码", sixDigitOtp: "六位 OTP 代码", newPassword: "新密码", confirmPassword: "确认密码" },
  "zh-Hant": { centralAccount: "中央帳戶", accountSettings: "帳戶設定", profile: "個人資料", billing: "帳單", notifications: "通知", security: "安全", myData: "我的資料", accountDeletion: "刪除帳戶", firstName: "名字", lastName: "姓氏", emailAddress: "電子信箱", phone: "電話號碼", company: "公司", saveProfile: "儲存個人資料", address: "地址", city: "城市", country: "國家/地區", preferredLanguage: "偏好語言", timezone: "時區", saveBilling: "儲存帳單資訊", securityAlerts: "安全提醒", newsletter: "KmerHosting 電子報", savePreferences: "儲存偏好", deleteAccount: "刪除我的帳戶", refreshEligibility: "重新整理資格", deletePermanently: "永久刪除帳戶", cannotUndo: "此操作無法撤銷", cancel: "取消", deleting: "正在刪除…", changing: "正在修改…", saving: "正在儲存…", sending: "正在傳送驗證碼…", changePassword: "修改密碼", savePassword: "儲存密碼", sixDigitOtp: "六位 OTP 驗證碼", newPassword: "新密碼", confirmPassword: "確認密碼" },
  ar: { centralAccount: "الحساب المركزي", accountSettings: "إعدادات الحساب", profile: "الملف الشخصي", billing: "الفوترة", notifications: "الإشعارات", security: "الأمان", myData: "بياناتي", accountDeletion: "حذف الحساب", firstName: "الاسم الأول", lastName: "اسم العائلة", emailAddress: "عنوان البريد الإلكتروني", phone: "رقم الهاتف", company: "الشركة", saveProfile: "حفظ الملف الشخصي", address: "العنوان", city: "المدينة", country: "الدولة", preferredLanguage: "اللغة المفضلة", timezone: "المنطقة الزمنية", saveBilling: "حفظ معلومات الفوترة", securityAlerts: "تنبيهات الأمان", newsletter: "النشرة الإخبارية لـ KmerHosting", savePreferences: "حفظ التفضيلات", deleteAccount: "حذف حسابي", refreshEligibility: "تحديث الأهلية", deletePermanently: "حذف الحساب نهائياً", cannotUndo: "لا يمكن التراجع عن هذا الإجراء", cancel: "إلغاء", deleting: "جارٍ الحذف…", changing: "جارٍ التغيير…", saving: "جارٍ الحفظ…", sending: "جارٍ إرسال الرمز…", changePassword: "تغيير كلمة المرور", savePassword: "حفظ كلمة المرور", sixDigitOtp: "رمز OTP من ستة أرقام", newPassword: "كلمة المرور الجديدة", confirmPassword: "تأكيد كلمة المرور" },
  fa: { centralAccount: "حساب مرکزی", accountSettings: "تنظیمات حساب", profile: "نمایه", billing: "صورتحساب", notifications: "اعلان‌ها", security: "امنیت", myData: "داده‌های من", accountDeletion: "حذف حساب", firstName: "نام", lastName: "نام خانوادگی", emailAddress: "نشانی ایمیل", phone: "شماره تلفن", company: "شرکت", saveProfile: "ذخیره نمایه", address: "نشانی", city: "شهر", country: "کشور", preferredLanguage: "زبان ترجیحی", timezone: "منطقه زمانی", saveBilling: "ذخیره اطلاعات صورتحساب", securityAlerts: "هشدارهای امنیتی", newsletter: "خبرنامه KmerHosting", savePreferences: "ذخیره ترجیحات", deleteAccount: "حذف حساب من", refreshEligibility: "به‌روزرسانی شرایط", deletePermanently: "حذف دائمی حساب", cannotUndo: "این کار قابل بازگشت نیست", cancel: "لغو", deleting: "در حال حذف…", changing: "در حال تغییر…", saving: "در حال ذخیره…", sending: "در حال ارسال کد…", changePassword: "تغییر گذرواژه", savePassword: "ذخیره گذرواژه", sixDigitOtp: "کد OTP شش‌رقمی", newPassword: "گذرواژه جدید", confirmPassword: "تأیید گذرواژه" },
  ur: { centralAccount: "مرکزی اکاؤنٹ", accountSettings: "اکاؤنٹ کی ترتیبات", profile: "پروفائل", billing: "بلنگ", notifications: "اطلاعات", security: "سیکیورٹی", myData: "میرا ڈیٹا", accountDeletion: "اکاؤنٹ حذف کرنا", firstName: "پہلا نام", lastName: "آخری نام", emailAddress: "ای میل پتہ", phone: "فون نمبر", company: "کمپنی", saveProfile: "پروفائل محفوظ کریں", address: "پتہ", city: "شہر", country: "ملک", preferredLanguage: "پسندیدہ زبان", timezone: "ٹائم زون", saveBilling: "بلنگ کی معلومات محفوظ کریں", securityAlerts: "سیکیورٹی الرٹس", newsletter: "KmerHosting نیوز لیٹر", savePreferences: "ترجیحات محفوظ کریں", deleteAccount: "میرا اکاؤنٹ حذف کریں", refreshEligibility: "اہلیت تازہ کریں", deletePermanently: "اکاؤنٹ مستقل حذف کریں", cannotUndo: "یہ واپس نہیں ہو سکتا", cancel: "منسوخ", deleting: "حذف ہو رہا ہے…", changing: "تبدیل ہو رہا ہے…", saving: "محفوظ ہو رہا ہے…", sending: "کوڈ بھیجا جا رہا ہے…", changePassword: "پاس ورڈ تبدیل کریں", savePassword: "پاس ورڈ محفوظ کریں", sixDigitOtp: "چھ ہندسوں کا OTP کوڈ", newPassword: "نیا پاس ورڈ", confirmPassword: "پاس ورڈ کی تصدیق" }
};

overrides.fr = {
  ...(overrides.fr || {}),
  passwordSetupIntro: "Ce compte n’a pas encore de mot de passe e-mail. Définissez-en un pour pouvoir aussi vous connecter avec votre adresse e-mail. Votre connexion Google ou GitHub continuera de fonctionner.",
  passwordMethodLoading: "Vérification de vos méthodes de connexion…",
  setPassword: "Définir un mot de passe e-mail",
  unlink: "Délier",
  unlinkConfirmTitle: "Délier le fournisseur",
  unlinkConfirm: "Délier {{provider}} de ce compte ? Vous ne pourrez plus l’utiliser pour vous connecter.",
  unlinkLastIdentity: "Conservez au moins une autre méthode de connexion avant de délier ce fournisseur.",
  unlinkFailed: "Impossible de délier ce fournisseur. Réessayez.",
  unlinkGoogle: "Délier Google",
  unlinkGithub: "Délier GitHub",
  sessions: "Sessions actives",
  sessionsIntro: "Consultez toutes les connexions KmerHosting actives. Une session expire après 7 jours maximum ou 24 heures sans activité du compte.",
  refreshSessions: "Actualiser",
  logoutOtherSessions: "Déconnecter les autres sessions",
  loggingOut: "Déconnexion…",
  sessionsUnavailable: "Sessions indisponibles",
  sessionsLoadFailed: "Impossible de charger les sessions actives.",
  sessionRevokeFailed: "Impossible de déconnecter cette session.",
  loadingSessions: "Chargement des sessions actives…",
  noActiveSessions: "Aucune session active trouvée.",
  currentSession: "Session actuelle",
  notReported: "Non renseigné",
  logOutSession: "Déconnecter",
  lastActive: "Dernière activité",
  signedIn: "Connexion",
  tokenRefreshed: "Jeton actualisé",
  sessionUpdated: "Session mise à jour",
  sessionExpires: "Expiration maximale",
  inactivityExpires: "Expiration par inactivité",
  assuranceLevel: "Niveau d’authentification",
  sessionId: "ID de session",
  userAgent: "User-Agent complet",
};

export type AccountCopy = { [K in keyof typeof enWithSections]: string };
const ACCOUNT_COPY_FIXES: Partial<Record<KmerLocale, Partial<AccountCopy>>> = {
  fr: {
    marketingOffers: "Offres et promotions",
    marketingOffersHelp: "Codes promo, bonus de recharge et bannières de campagne. Les messages de sécurité, de facturation et de renouvellement sont toujours envoyés.",
    emailSupportReview: "Les modifications de l’adresse e-mail nécessitent une vérification par le {{support}}.", emailSupportWord: "support", contactMissingTitle: "Méthode de contact indisponible", contactNeedsPhone: "Ajoutez votre numéro de téléphone avant de choisir le téléphone comme méthode de contact préférée.", contactNeedsWhatsapp: "Ajoutez votre numéro WhatsApp avant de choisir WhatsApp comme méthode de contact préférée.",
    emailVerification: "Les modifications de l’adresse e-mail nécessitent une vérification d’identité.",
    billingCountryHelp: "Choisissez votre pays de facturation.",
    languageHelp: "Saisissez du texte pour rechercher les langues disponibles.",
    dataExportIntro: "Vous pouvez télécharger une copie lisible par machine des données personnelles et de compte disponibles pour votre compte central et les produits KmerHosting connectés. Les mots de passe, secrets d’authentification, clés privées et hachages d’identifiants sont exclus pour des raisons de sécurité.",
    accountDeletionNote: "Pour effacer votre compte, continuez vers Suppression du compte. Certains dossiers peuvent devoir être conservés si la loi, les règles comptables, la prévention de la fraude ou d’autres obligations de conformité l’exigent.",
    goToDeletion: "Accéder à la suppression du compte",
    sessions: "Sessions actives",
    sessionsIntro: "Consultez toutes les connexions KmerHosting actives. Une session expire après 7 jours maximum ou 24 heures sans activité du compte.",
    refreshSessions: "Actualiser",
    logoutOtherSessions: "Déconnecter les autres sessions",
    loggingOut: "Déconnexion…",
    sessionsUnavailable: "Sessions indisponibles",
    sessionsLoadFailed: "Impossible de charger les sessions actives.",
    sessionRevokeFailed: "Impossible de déconnecter cette session.",
    loadingSessions: "Chargement des sessions actives…",
    noActiveSessions: "Aucune session active trouvée.",
    currentSession: "Session actuelle",
    notReported: "Non renseigné",
    logOutSession: "Déconnecter",
    lastActive: "Dernière activité",
    signedIn: "Connexion",
    tokenRefreshed: "Jeton actualisé",
    sessionUpdated: "Session mise à jour",
    sessionExpires: "Expiration maximale",
    inactivityExpires: "Expiration par inactivité",
    assuranceLevel: "Niveau d’authentification",
    sessionId: "ID de session",
    userAgent: "User-Agent complet",
  },
};
export function accountCopy(locale: string): AccountCopy { const code = normalizeLocale(locale) as KmerLocale; return localizeCopy({ ...enWithSections, ...(COMPLETE_ACCOUNT[code] || COMPLETE_ACCOUNT.en) as AccountCopy, ...(ACCOUNT_COPY_FIXES[code] || {}) }, code); }
/** The copy for the current account language (an accessor: read it in JSX or effects). */
export function currentAccountCopy() {
  return accountCopy(documentLocale());
}