/* =========================================================
   MOCK pathway — a SAMPLE result for one sample answer set
   (a café LLC in Jeddah that will hire non-Saudi staff).

   This is NOT generated from the user's answers and is NOT an
   official list of requirements. Django will return the real
   pathway (ServiceRule / ServiceCondition evaluation → Pathway,
   PathwayVersion, PathwayStep) in this same shape.

   Shapes (mirroring the backend):
     AUTHORITIES      Authority          { code, name, shortName, logoUrl, platform: { name, url } }
     SERVICES         GovernmentService  { code, authority, name, description, documents[], instructions[], tips[],
                                           processingTime, fee, source }
     MOCK_PATHWAY     Pathway + PathwayVersion + PathwayStep[]
       step.prerequisites → ServiceDependency (ids of other steps)
       step.progress      → the user's Tammem-side progress (not the government status)

   Empty fields on purpose: logoUrl, platform.url, processingTime and
   fee are null — we do not invent official links, fees or durations.
   The page hides anything that is null.
   ========================================================= */

export const AUTHORITIES = {
  moc: {
    code: 'moc',
    name: { ar: 'وزارة التجارة', en: 'Ministry of Commerce' },
    shortName: { ar: 'التجارة', en: 'MoC' },
    logoUrl: null,
    platform: { name: { ar: 'المركز السعودي للأعمال', en: 'Saudi Business Center' }, url: null },
  },
  zatca: {
    code: 'zatca',
    name: { ar: 'هيئة الزكاة والضريبة والجمارك', en: 'Zakat, Tax and Customs Authority' },
    shortName: { ar: 'الزكاة', en: 'ZATCA' },
    logoUrl: null,
    platform: { name: { ar: 'بوابة الهيئة', en: 'ZATCA portal' }, url: null },
  },
  momah: {
    code: 'momah',
    name: { ar: 'وزارة البلديات والإسكان', en: 'Ministry of Municipalities and Housing' },
    shortName: { ar: 'بلدي', en: 'Balady' },
    logoUrl: null,
    platform: { name: { ar: 'منصة بلدي', en: 'Balady platform' }, url: null },
  },
  chambers: {
    code: 'chambers',
    name: { ar: 'اتحاد الغرف السعودية', en: 'Federation of Saudi Chambers' },
    shortName: { ar: 'الغرف', en: 'Chambers' },
    logoUrl: null,
    platform: { name: { ar: 'منصة الغرف', en: 'Chambers platform' }, url: null },
  },
  hrsd: {
    code: 'hrsd',
    name: { ar: 'وزارة الموارد البشرية والتنمية الاجتماعية', en: 'Ministry of Human Resources and Social Development' },
    shortName: { ar: 'قوى', en: 'Qiwa' },
    logoUrl: null,
    platform: { name: { ar: 'منصة قوى', en: 'Qiwa platform' }, url: null },
  },
  civil_defense: {
    code: 'civil_defense',
    name: { ar: 'المديرية العامة للدفاع المدني', en: 'General Directorate of Civil Defense' },
    shortName: { ar: 'الدفاع المدني', en: 'Civil Defense' },
    logoUrl: null,
    platform: { name: { ar: 'منصة سلامة', en: 'Salama platform' }, url: null },
  },
  gosi: {
    code: 'gosi',
    name: { ar: 'المؤسسة العامة للتأمينات الاجتماعية', en: 'General Organization for Social Insurance' },
    shortName: { ar: 'التأمينات', en: 'GOSI' },
    logoUrl: null,
    platform: { name: { ar: 'منصة التأمينات', en: 'GOSI platform' }, url: null },
  },
  saip: {
    code: 'saip',
    name: { ar: 'الهيئة السعودية للملكية الفكرية', en: 'Saudi Authority for Intellectual Property' },
    shortName: { ar: 'الملكية الفكرية', en: 'SAIP' },
    logoUrl: null,
    platform: { name: { ar: 'بوابة الهيئة', en: 'SAIP portal' }, url: null },
  },
};

const NO_DETAILS = { documents: [], instructions: [], tips: [], processingTime: null, fee: null, source: null };

export const SERVICES = {
  commercial_registration: {
    ...NO_DETAILS,
    code: 'commercial_registration',
    authority: 'moc',
    name: { ar: 'إصدار السجل التجاري', en: 'Issue commercial registration' },
    shortName: { ar: 'السجل التجاري', en: 'Commercial registration' },
    description: { ar: 'تسجيل كيانك التجاري رسميًا. السجل هو الأساس الذي تعتمد عليه بقية الخطوات.', en: 'Officially register your business entity. Most other steps depend on it.' },
  },
  zatca_registration: {
    ...NO_DETAILS,
    code: 'zatca_registration',
    authority: 'zatca',
    name: { ar: 'التسجيل في الزكاة وضريبة القيمة المضافة', en: 'Register for Zakat and VAT' },
    shortName: { ar: 'الزكاة والضريبة', en: 'Zakat and VAT' },
    description: { ar: 'فتح ملف زكوي وضريبي لنشاطك والتسجيل في ضريبة القيمة المضافة عند انطباقها.', en: 'Open a zakat and tax file for your business, and register for VAT when it applies.' },
  },
  municipal_license: {
    code: 'municipal_license',
    authority: 'momah',
    name: { ar: 'إصدار الرخصة التجارية', en: 'Issue commercial license' },
    shortName: { ar: 'الرخصة التجارية', en: 'Commercial license' },
    description: {
      ar: 'رخصة ممارسة النشاط في موقعك من الأمانة. تحتاجها قبل افتتاح المقهى، وتعتمد عليها شهادة الدفاع المدني والشهادات الصحية للعاملين.',
      en: 'The license to operate at your site, issued by the municipality. You need it before opening, and the Civil Defense certificate and staff health certificates depend on it.',
    },
    processingTime: null,
    fee: null,
    // SAMPLE content from the approved design — to be replaced by the reviewed content from Django
    instructions: [
      { title: { ar: 'الدخول إلى منصة بلدي', en: 'Sign in to Balady' }, body: { ar: 'سجّل الدخول بحسابك في النفاذ الوطني الموحّد باستخدام هوية المالك أو المفوّض.', en: 'Sign in through the National Single Sign-On with the owner’s or authorised person’s ID.' }, linkToPlatform: true },
      { title: { ar: 'اختيار خدمة «إصدار رخصة تجارية»', en: 'Choose “Issue commercial license”' }, body: { ar: 'من قائمة الخدمات اختر «الرخص التجارية» ثم «إصدار رخصة تجارية»، واختر السجل التجاري المرتبط بالنشاط.', en: 'From the services list choose “Commercial licenses”, then “Issue commercial license”, and select the commercial registration linked to the activity.' } },
      { title: { ar: 'تعبئة بيانات النشاط والموقع', en: 'Fill in the activity and site details' }, body: { ar: 'أدخل بيانات الموقع والمساحة وحدّد النشاط من الدليل.', en: 'Enter the site details and area, and pick the activity from the directory.' }, tip: { ar: 'اختر النشاط مطابقًا تمامًا لنشاط السجل التجاري: «مقهى».', en: 'Choose exactly the same activity as in your commercial registration: “Café”.' } },
      { title: { ar: 'إرفاق المستندات المطلوبة', en: 'Attach the required documents' }, body: { ar: 'ارفع المستندات الموضحة في قائمة المستندات بصيغة PDF وبوضوح كامل.', en: 'Upload the documents in the checklist as clear PDF files.' } },
      { title: { ar: 'سداد الرسوم وإرسال الطلب', en: 'Pay the fees and submit' }, body: { ar: 'راجع البيانات، ادفع الرسوم عبر سداد، ثم أرسل الطلب وتابع حالته من حسابك في المنصة.', en: 'Review the details, pay the fees through SADAD, then submit and track the request from your platform account.' } },
    ],
    documents: [
      { code: 'owner_id', required: true, name: { ar: 'صورة هوية المالك أو المفوّض', en: 'Copy of the owner’s or authorised person’s ID' }, hint: { ar: 'سارية المفعول وواضحة من الجهتين.', en: 'Valid and clear on both sides.' } },
      { code: 'cr_copy', required: true, fromStep: 'commercial-registration', name: { ar: 'السجل التجاري', en: 'Commercial registration' }, hint: { ar: 'يُسحب تلقائيًا في المنصة عادةً، احتفظ بنسخة احتياطية.', en: 'Usually pulled automatically by the platform; keep a copy anyway.' } },
      { code: 'lease', required: true, name: { ar: 'عقد إيجار موثّق أو صك ملكية للموقع', en: 'Registered lease contract or title deed for the site' }, hint: { ar: 'يجب أن يكون العقد موثقًا عبر منصة إيجار.', en: 'The lease must be registered through the Ejar platform.' } },
      { code: 'site_photos', required: true, name: { ar: 'صور واجهة المحل والموقع من الداخل', en: 'Photos of the shopfront and the inside of the site' }, hint: { ar: 'صور حديثة وواضحة تُظهر اللوحة والمدخل.', en: 'Recent, clear photos showing the sign and entrance.' } },
      { code: 'site_sketch', required: false, name: { ar: 'كروكي أو مخطط الموقع', en: 'Site sketch or layout plan' }, hint: { ar: 'يُطلب لبعض المواقع أو المساحات الكبيرة.', en: 'Requested for some sites or larger areas.' } },
    ],
    tips: [
      { title: { ar: 'نشاط لا يطابق السجل', en: 'Activity doesn’t match the registration' }, body: { ar: 'اختر في بلدي النشاط نفسه المسجّل في سجلك التجاري، وإلا قد يُرفض الطلب.', en: 'Choose the same activity in Balady as in your commercial registration, or the request may be rejected.' } },
      { title: { ar: 'موقع غير مسموح فيه', en: 'Site not permitted' }, body: { ar: 'تأكد قبل توقيع الإيجار أن الموقع يسمح بنشاط المقاهي من خلال استعلام الاشتراطات المكانية.', en: 'Before signing the lease, check the zoning requirements to confirm the site allows cafés.' } },
      { title: { ar: 'مستندات ناقصة أو غير واضحة', en: 'Missing or unclear documents' }, body: { ar: 'ارفع ملفات PDF واضحة ومكتملة الصفحات لتجنب إعادة الطلب.', en: 'Upload clear, complete PDF files to avoid resubmitting.' } },
    ],
    completion: {
      question: { ar: 'هل أصدرت الرخصة؟', en: 'Have you been issued the license?' },
      help: { ar: 'بعد صدور الرخصة فعليًا من منصة بلدي، أكّد إتمام الخطوة هنا. أدخل تاريخ الانتهاء لنذكّرك بالتجديد في لوحة المراقبة.', en: 'Once Balady has actually issued the license, confirm the step here. Enter the expiry date so we can remind you to renew.' },
      referenceLabel: { ar: 'رقم الرخصة', en: 'License number' },
      tracksExpiry: true,
      confirmText: { ar: 'أؤكد أنني أصدرت الرخصة التجارية من منصة بلدي، وأنها سارية.', en: 'I confirm that Balady has issued my commercial license and that it is valid.' },
    },
    source: { isSample: true },
  },
  chamber_membership: {
    ...NO_DETAILS,
    code: 'chamber_membership',
    authority: 'chambers',
    name: { ar: 'الاشتراك في الغرفة التجارية', en: 'Chamber of Commerce membership' },
    shortName: { ar: 'الغرفة التجارية', en: 'Chamber membership' },
    description: { ar: 'الاشتراك في الغرفة التجارية بمدينتك لتفعيل الخدمات المرتبطة بالسجل.', en: 'Join the chamber of commerce in your city to activate services linked to your registration.' },
  },
  qiwa_registration: {
    ...NO_DETAILS,
    code: 'qiwa_registration',
    authority: 'hrsd',
    name: { ar: 'التسجيل في منصة قوى', en: 'Register on Qiwa' },
    shortName: { ar: 'منصة قوى', en: 'Qiwa' },
    description: { ar: 'فتح ملف منشأة لإدارة العقود والموظفين والالتزام بأنظمة العمل.', en: 'Open an establishment file to manage contracts and employees and follow labour rules.' },
  },
  civil_defense_certificate: {
    ...NO_DETAILS,
    code: 'civil_defense_certificate',
    authority: 'civil_defense',
    name: { ar: 'شهادة سلامة الدفاع المدني', en: 'Civil Defense safety certificate' },
    shortName: { ar: 'شهادة الدفاع المدني', en: 'Civil Defense certificate' },
    description: { ar: 'التحقق من اشتراطات السلامة في الموقع قبل التشغيل.', en: 'Checks the site’s safety requirements before operating.' },
  },
  gosi_registration: {
    ...NO_DETAILS,
    code: 'gosi_registration',
    authority: 'gosi',
    name: { ar: 'التسجيل في التأمينات الاجتماعية', en: 'Register with social insurance' },
    shortName: { ar: 'التأمينات الاجتماعية', en: 'Social insurance' },
    description: { ar: 'تسجيل المنشأة والموظفين في نظام التأمينات الاجتماعية.', en: 'Register the establishment and employees in the social insurance system.' },
  },
  staff_health_certificates: {
    ...NO_DETAILS,
    code: 'staff_health_certificates',
    authority: 'momah',
    name: { ar: 'الشهادات الصحية للعاملين', en: 'Staff health certificates' },
    shortName: { ar: 'الشهادات الصحية', en: 'Health certificates' },
    description: { ar: 'إصدار شهادة صحية لكل عامل يتعامل مع الغذاء.', en: 'A health certificate for every worker who handles food.' },
  },
  work_visas: {
    ...NO_DETAILS,
    code: 'work_visas',
    authority: 'hrsd',
    name: { ar: 'إصدار تأشيرات العمل', en: 'Issue work visas' },
    shortName: { ar: 'تأشيرات العمل', en: 'Work visas' },
    description: { ar: 'طلب تأشيرات العمل للموظفين غير السعوديين بعد تسجيل المنشأة.', en: 'Request work visas for non-Saudi employees after registering the establishment.' },
  },
  trademark_registration: {
    ...NO_DETAILS,
    code: 'trademark_registration',
    authority: 'saip',
    name: { ar: 'تسجيل العلامة التجارية', en: 'Register a trademark' },
    shortName: { ar: 'العلامة التجارية', en: 'Trademark' },
    description: { ar: 'خطوة اختيارية لحماية الاسم التجاري والشعار من الاستخدام من قبل الآخرين.', en: 'An optional step to protect your trade name and logo from use by others.' },
  },
};

/* requirement: 'required' (always), 'conditional' (required because of an answer — has a reason), 'optional'
   progress.state: 'not_started' | 'in_progress' | 'completed'  (Tammem-side, confirmed by the user) */
export const MOCK_PATHWAY = {
  id: 'pw-12',
  businessId: 12,
  isSample: true,
  version: { number: 1, generatedAt: '2026-10-30' },
  business: {
    name: { ar: 'مقهى الواحة', en: 'Al Waha Café' },
    profile: {
      legalEntity: { ar: 'شركة ذات مسؤولية محدودة', en: 'Limited liability company' },
      activity: { ar: 'مقهى', en: 'Café' },
      city: { ar: 'جدة', en: 'Jeddah' },
      employees: { ar: '4 (منهم غير سعوديين)', en: '4 (including non-Saudis)' },
      startDate: '2027-01-15',
    },
  },
  steps: [
    { id: 'commercial-registration', service: 'commercial_registration', requirement: 'required', reason: null, prerequisites: [], progress: { state: 'completed', completedAt: '2026-10-12' } },
    { id: 'zatca-registration', service: 'zatca_registration', requirement: 'required', reason: null, prerequisites: ['commercial-registration'], progress: { state: 'completed', completedAt: '2026-10-18' } },
    { id: 'municipal-license', service: 'municipal_license', requirement: 'conditional', reason: { ar: 'لأن نشاطك يحتاج موقعًا', en: 'Because your activity needs a site' }, prerequisites: ['commercial-registration'], progress: { state: 'in_progress', documentsReady: ['owner_id', 'cr_copy', 'lease'] } },
    { id: 'chamber-membership', service: 'chamber_membership', requirement: 'required', reason: null, prerequisites: ['commercial-registration'], progress: { state: 'not_started' } },
    { id: 'qiwa-registration', service: 'qiwa_registration', requirement: 'conditional', reason: { ar: 'لأنك ستوظّف موظفين', en: 'Because you will hire employees' }, prerequisites: ['commercial-registration'], progress: { state: 'not_started' } },
    { id: 'civil-defense-certificate', service: 'civil_defense_certificate', requirement: 'conditional', reason: { ar: 'لأن الموقع بمساحة 85 م²', en: 'Because the site is 85 m²' }, prerequisites: ['municipal-license'], progress: { state: 'not_started' } },
    { id: 'gosi-registration', service: 'gosi_registration', requirement: 'conditional', reason: { ar: 'لأنك ستوظّف موظفين', en: 'Because you will hire employees' }, prerequisites: ['qiwa-registration'], progress: { state: 'not_started' } },
    { id: 'staff-health-certificates', service: 'staff_health_certificates', requirement: 'conditional', reason: { ar: 'لأنك ستقدّم أطعمة مطبوخة', en: 'Because you will serve cooked food' }, prerequisites: ['municipal-license', 'qiwa-registration'], progress: { state: 'not_started' } },
    { id: 'work-visas', service: 'work_visas', requirement: 'conditional', reason: { ar: 'لوجود موظفين غير سعوديين', en: 'Because you will have non-Saudi employees' }, prerequisites: ['qiwa-registration', 'gosi-registration'], progress: { state: 'not_started' } },
    { id: 'trademark-registration', service: 'trademark_registration', requirement: 'optional', reason: { ar: 'لحماية اسمك وشعارك', en: 'To protect your name and logo' }, prerequisites: ['commercial-registration'], progress: { state: 'not_started' } },
  ],
};
