/* =========================================================
   MOCK questionnaire schema — for UI development only.

   Mirrors the Django models so the page can switch to the API later:
     sections  → question groups
     questions → Question (+ QuestionOption in `options`)
     visibleWhen → QuestionRule / RuleCondition, written as plain data:
        { all: [ { question, op, value } ] }   or   { any: [ … ] }
        ops: 'answered' | 'equals' | 'notEquals' | 'in' (values) | 'includes' (multiple)

   In production Django decides which questions apply (question_engine.py).
   The small evaluator in pages/questionnaire/questionLogic.js only
   demonstrates the UI behaviour with this sample.
   ========================================================= */

const yesNo = [
  { value: 'yes', icon: 'check', label: { ar: 'نعم', en: 'Yes' } },
  { value: 'no', icon: 'close', label: { ar: 'لا', en: 'No' } },
];

const FOOD_ACTIVITIES = ['cafe', 'restaurant', 'bakery'];

export const QUESTIONNAIRE_SCHEMA = {
  version: 'mock-1',

  sections: [
    {
      id: 'business',
      icon: 'building',
      title: { ar: 'معلومات النشاط', en: 'Business information' },
      subtitle: { ar: 'الكيان والنشاط والموقع', en: 'Entity, activity and location' },
      description: {
        ar: 'الكيان القانوني ونوع النشاط ومكانه. هذه الإجابات تحدد الجهات الأساسية في مسارك.',
        en: 'Your legal entity, activity and location. These answers decide the main authorities in your pathway.',
      },
    },
    {
      id: 'operations',
      icon: 'users',
      title: { ar: 'التوظيف والتشغيل', en: 'Hiring and operations' },
      subtitle: { ar: 'الموظفون وموعد البدء', en: 'Employees and start date' },
      description: {
        ar: 'هل ستوظّف؟ ومتى ستبدأ؟ تحدد هذه الإجابات خدمات العمل والتأمينات في مسارك.',
        en: 'Will you hire, and when will you start? These answers decide the labour and insurance services in your pathway.',
      },
    },
  ],

  questions: [
    {
      id: 'legal_entity',
      section: 'business',
      type: 'single',
      display: 'cards',
      required: true,
      icon: 'briefcase',
      label: { ar: 'ما الكيان القانوني لنشاطك؟', en: 'What is the legal entity of your business?' },
      help: { ar: 'يحدد نوع السجل التجاري والجهات التي ستتعامل معها.', en: 'It decides the type of commercial registration and the authorities you will deal with.' },
      options: [
        { value: 'establishment', icon: 'user', label: { ar: 'مؤسسة فردية', en: 'Sole proprietorship' }, description: { ar: 'مالك واحد وإجراءات أبسط', en: 'One owner, simpler procedures' } },
        { value: 'llc', icon: 'users', label: { ar: 'شركة ذات مسؤولية محدودة', en: 'Limited liability company' }, description: { ar: 'شريك أو أكثر وذمة مالية مستقلة', en: 'One or more partners, separate liability' } },
        { value: 'sjsc', icon: 'rocket', label: { ar: 'شركة مساهمة مبسطة', en: 'Simplified joint-stock company' }, description: { ar: 'مناسبة للشركات الناشئة والمستثمرين', en: 'Suited to startups and investors' } },
      ],
    },
    {
      id: 'category',
      section: 'business',
      type: 'single',
      display: 'cards',
      required: true,
      icon: 'grid',
      label: { ar: 'ما المجال الرئيسي لنشاطك؟', en: 'What is your main business sector?' },
      options: [
        { value: 'food', icon: 'coffee', label: { ar: 'الإقامة وخدمات الطعام', en: 'Accommodation and food services' }, description: { ar: 'مقاهٍ، مطاعم، مخابز', en: 'Cafés, restaurants, bakeries' } },
        { value: 'tech', icon: 'monitor', label: { ar: 'المعلومات والاتصالات', en: 'Information and communication' }, description: { ar: 'استشارات وتطوير برمجيات', en: 'Consulting and software development' } },
        { value: 'retail', icon: 'shoppingBag', label: { ar: 'تجارة الجملة والتجزئة', en: 'Wholesale and retail' }, description: { ar: 'متاجر إلكترونية ومحلات', en: 'Online stores and shops' } },
      ],
    },
    {
      id: 'activity',
      section: 'business',
      type: 'single',
      display: 'dropdown',
      required: true,
      icon: 'store',
      parent: 'category',
      label: { ar: 'ما النشاط المحدد؟', en: 'What is the specific activity?' },
      help: { ar: 'القائمة تتغير بحسب المجال الذي اخترته.', en: 'The list changes with the sector you chose.' },
      visibleWhen: { all: [{ question: 'category', op: 'answered' }] },
      // options also have conditions: only those of the chosen sector are offered
      options: [
        { value: 'cafe', label: { ar: 'مقهى', en: 'Café' }, visibleWhen: { all: [{ question: 'category', op: 'equals', value: 'food' }] } },
        { value: 'restaurant', label: { ar: 'مطعم', en: 'Restaurant' }, visibleWhen: { all: [{ question: 'category', op: 'equals', value: 'food' }] } },
        { value: 'bakery', label: { ar: 'مخبز وحلويات', en: 'Bakery and sweets' }, visibleWhen: { all: [{ question: 'category', op: 'equals', value: 'food' }] } },
        { value: 'consulting', label: { ar: 'استشارات تقنية', en: 'Technology consulting' }, visibleWhen: { all: [{ question: 'category', op: 'equals', value: 'tech' }] } },
        { value: 'software', label: { ar: 'تطوير البرمجيات', en: 'Software development' }, visibleWhen: { all: [{ question: 'category', op: 'equals', value: 'tech' }] } },
        { value: 'estore', label: { ar: 'متجر إلكتروني', en: 'Online store' }, visibleWhen: { all: [{ question: 'category', op: 'equals', value: 'retail' }] } },
        { value: 'clothing', label: { ar: 'محل بيع ملابس', en: 'Clothing shop' }, visibleWhen: { all: [{ question: 'category', op: 'equals', value: 'retail' }] } },
      ],
    },
    {
      id: 'cooked_food',
      section: 'business',
      type: 'boolean',
      required: true,
      icon: 'flame',
      parent: 'activity',
      label: { ar: 'هل ستقدّم أطعمة تُطهى في الموقع؟', en: 'Will you serve food cooked on site?' },
      help: { ar: 'تضيف اشتراطات صحية من البلدية.', en: 'This adds municipal health requirements.' },
      visibleWhen: { all: [{ question: 'activity', op: 'in', values: FOOD_ACTIVITIES }] },
      options: yesNo,
    },
    {
      id: 'extra_services',
      section: 'business',
      type: 'multiple',
      required: false,
      icon: 'plusCircle',
      parent: 'activity',
      label: { ar: 'ما الخدمات الإضافية التي ستقدّمها؟', en: 'Which extra services will you offer?' },
      help: { ar: 'اختر كل ما ينطبق.', en: 'Choose all that apply.' },
      visibleWhen: { all: [{ question: 'activity', op: 'equals', value: 'cafe' }] },
      options: [
        { value: 'outdoor', icon: 'sun', label: { ar: 'جلسات خارجية', en: 'Outdoor seating' } },
        { value: 'delivery', icon: 'truck', label: { ar: 'خدمة التوصيل', en: 'Delivery service' } },
        { value: 'packaged', icon: 'box', label: { ar: 'بيع منتجات معبأة', en: 'Selling packaged products' } },
      ],
    },
    {
      id: 'work_mode',
      section: 'business',
      type: 'single',
      display: 'radio',
      required: true,
      icon: 'pin',
      parent: 'category',
      label: { ar: 'أين ستمارس النشاط؟', en: 'Where will you operate?' },
      visibleWhen: { all: [{ question: 'category', op: 'equals', value: 'tech' }] },
      options: [
        { value: 'office', icon: 'building', label: { ar: 'مكتب تجاري', en: 'Commercial office' } },
        { value: 'remote', icon: 'home', label: { ar: 'عن بُعد أو من المنزل', en: 'Remotely or from home' } },
      ],
    },
    {
      id: 'imported_goods',
      section: 'business',
      type: 'boolean',
      required: true,
      icon: 'globe',
      parent: 'activity',
      label: { ar: 'هل ستبيع منتجات مستوردة؟', en: 'Will you sell imported products?' },
      help: { ar: 'قد تحتاج تسجيلًا لدى الجمارك.', en: 'You may need to register with customs.' },
      visibleWhen: { all: [{ question: 'activity', op: 'equals', value: 'estore' }] },
      options: yesNo,
    },
    {
      id: 'city',
      section: 'business',
      type: 'single',
      display: 'dropdown',
      required: true,
      icon: 'pin',
      label: { ar: 'في أي مدينة سيكون النشاط؟', en: 'In which city will the business be?' },
      options: [
        { value: 'riyadh', label: { ar: 'الرياض', en: 'Riyadh' } },
        { value: 'jeddah', label: { ar: 'جدة', en: 'Jeddah' } },
        { value: 'dammam', label: { ar: 'الدمام', en: 'Dammam' } },
        { value: 'makkah', label: { ar: 'مكة المكرمة', en: 'Makkah' } },
        { value: 'madinah', label: { ar: 'المدينة المنورة', en: 'Madinah' } },
      ],
    },
    {
      id: 'site_area',
      section: 'business',
      type: 'number',
      required: false,
      icon: 'area',
      min: 1,
      unit: { ar: 'م²', en: 'm²' },
      parent: 'activity',
      label: { ar: 'ما المساحة التقريبية للموقع؟', en: 'What is the approximate site area?' },
      help: { ar: 'تساعد في تحديد اشتراطات الدفاع المدني.', en: 'Helps determine Civil Defense requirements.' },
      visibleWhen: {
        any: [
          { question: 'category', op: 'equals', value: 'food' },
          { question: 'work_mode', op: 'equals', value: 'office' },
          { question: 'activity', op: 'equals', value: 'clothing' },
        ],
      },
    },
    {
      id: 'will_hire',
      section: 'operations',
      type: 'boolean',
      required: true,
      icon: 'users',
      label: { ar: 'هل ستوظّف موظفين خلال السنة الأولى؟', en: 'Will you hire employees in the first year?' },
      help: { ar: 'يحدد ما إذا كنت تحتاج التسجيل في قوى والتأمينات الاجتماعية.', en: 'Decides whether you need to register with Qiwa and social insurance.' },
      options: yesNo,
    },
    {
      id: 'employee_count',
      section: 'operations',
      type: 'number',
      required: true,
      icon: 'hash',
      min: 1,
      unit: { ar: 'موظف', en: 'employees' },
      parent: 'will_hire',
      label: { ar: 'كم عدد الموظفين المتوقع؟', en: 'How many employees do you expect?' },
      visibleWhen: { all: [{ question: 'will_hire', op: 'equals', value: 'yes' }] },
    },
    {
      id: 'non_saudi_staff',
      section: 'operations',
      type: 'boolean',
      required: true,
      icon: 'globe',
      parent: 'will_hire',
      label: { ar: 'هل سيكون من بينهم موظفون غير سعوديين؟', en: 'Will any of them be non-Saudi employees?' },
      help: { ar: 'يضيف خدمات التأشيرات وتصاريح العمل إلى مسارك.', en: 'Adds visa and work-permit services to your pathway.' },
      visibleWhen: { all: [{ question: 'will_hire', op: 'equals', value: 'yes' }] },
      options: yesNo,
    },
    {
      id: 'start_date',
      section: 'operations',
      type: 'date',
      required: false,
      icon: 'calendar',
      label: { ar: 'متى تتوقع بدء النشاط؟', en: 'When do you expect to start?' },
    },
    {
      id: 'trade_name',
      section: 'operations',
      type: 'text',
      required: false,
      icon: 'tag',
      maxLength: 80,
      label: { ar: 'هل لديك اسم تجاري مقترح؟', en: 'Do you have a proposed trade name?' },
      placeholder: { ar: 'مثال: مقهى الواحة', en: 'e.g. Al Waha Café' },
      help: { ar: 'يمكنك تركه الآن والتحقق من توفره لاحقًا.', en: 'You can leave it for now and check availability later.' },
    },
  ],
};

/* Which answers appear in the "your business" summary card (aside). */
export const SUMMARY_FIELDS = [
  { question: 'legal_entity', labelKey: 'summary.entity', icon: 'briefcase' },
  { question: 'activity', labelKey: 'summary.activity', icon: 'store' },
  { question: 'city', labelKey: 'summary.city', icon: 'pin' },
  { question: 'will_hire', labelKey: 'summary.hiring', icon: 'users' },
];

/* MOCK saved draft (BusinessAnswer rows) for the sample business id 12. */
export const MOCK_DRAFTS = {
  12: {
    sectionId: 'business',
    savedAt: '2026-10-30T18:20:00Z',
    answers: {
      legal_entity: 'llc',
      category: 'food',
      activity: 'cafe',
      cooked_food: 'yes',
      extra_services: ['outdoor'],
      city: 'jeddah',
    },
  },
};
