import { useTranslation } from 'react-i18next';
/* ---------------------------------------------------------
   <Icon name="rocket" size={24} />
   One component for every line icon in Tammem. Each icon is
   a list of SVG path strings (the same paths the designs use).
   To add an icon: add a new key to ICONS below.
   --------------------------------------------------------- */
const ICONS = {
  rocket: [
    'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z',
    'm12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z',
    'M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0',
    'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5',
  ],
  briefcase: [
    'M12 12h.01',
    'M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2',
    'M22 13a18.15 18.15 0 0 1-20 0',
    'M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z',
  ],
  book: [
    'M12 7v14',
    'M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z',
  ],
  coffee: [
    'M10 2v2', 'M14 2v2', 'M6 2v2',
    'M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1',
  ],
  calendar: [
    'M8 2v4', 'M16 2v4',
    'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    'M3 10h18',
  ],
  bell: [
    'M10.268 21a2 2 0 0 0 3.464 0',
    'M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326',
  ],
  globe: [
    'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0',
    'M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20',
    'M2 12h20',
  ],
  
  check: ['M20 6 9 17l-5-5'],

  playCircle: [
    'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0',
    'M10 8l6 4-6 4z',
  ],

  landmark: [
    'M3 22h18',
    'M6 18v-7',
    'M10 18v-7',
    'M14 18v-7',
    'M18 18v-7',
    'm12 2 9 5H3z',
  ],

  clipboardList: [
    'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z',
    'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2',
    'M12 11h4',
    'M12 16h4',
    'M8 11h.01',
    'M8 16h.01',
  ],

  route: [
    'M3 19a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
    'M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15',
    'M15 5a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  ],

  externalLink: [
    'M15 3h6v6',
    'M10 14 21 3',
    'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  ],

  link: [
    'M9 17H7A5 5 0 0 1 7 7h2',
    'M15 7h2a5 5 0 1 1 0 10h-2',
    'M8 12h8',
  ],

  fileCheck: [
    'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z',
    'M14 2v4a2 2 0 0 0 2 2h4',
    'm9 15 2 2 4-4',
  ],

  chartLine: [
    'M3 3v16a2 2 0 0 0 2 2h16',
    'm19 9-5 5-4-4-3 3',
  ],

  scale: [
    'm16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z',
    'm2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z',
    'M7 21h10',
    'M12 3v18',
    'M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2',
  ],

  monitor: [
    'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M8 21h8',
    'M12 17v4',
  ],

  shoppingBag: [
    'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z',
    'M3 6h18',
    'M16 10a4 4 0 0 1-8 0',
  ],

  lock: [
    'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z',
    'M7 11V7a5 5 0 0 1 10 0v4',
  ],

  refresh: [
    'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8',
    'M21 3v5h-5',
    'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16',
    'M8 16H3v5',
  ],

  chevronDown: ['m6 9 6 6 6-6'],

   // Business Switcher icons
  chevronsUpDown: [
    'm7 15 5 5 5-5',
    'm7 9 5-5 5 5',
  ],

  plus: [
    'M12 5v14',
    'M5 12h14',
  ],
  
  // Dashboard: Next Best Action heading
  target: [
    'M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20',
    'M12 6a6 6 0 1 0 0 12a6 6 0 0 0 0-12',
    'M12 10a2 2 0 1 0 0 4a2 2 0 0 0 0-4',
  ],
  
  // Dashboard Phase 3: Delete calendar event
  trash: [
    'M3 6h18',
    'M8 6V4h8v2',
    'M19 6l-1 14H6L5 6',
    'M10 11v5',
    'M14 11v5',
  ],


  
  mail: [
    'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    'm22 6-10 7L2 6',
  ],

  user: [
    'M20 21a8 8 0 0 0-16 0',
    'M12 13a5 5 0 1 0 0-10a5 5 0 0 0 0 10',
  ],

  smartphone: [
    'M5 2h14a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z',
    'M12 18h.01',
  ],

  smartphoneCode: [
    'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z',
    'M10 8l-2 2 2 2',
    'm14 8 2 2-2 2',
    'M11 18h2',
  ],

  alertCircle: [
    'M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20',
    'M12 8v4',
    'M12 16h.01',
  ],

  shield: [
    'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  ],

  info: [
    'M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20',
    'M12 11v5',
    'M12 8h.01',
  ],

  close: [
    'M18 6 6 18',
    'M6 6l12 12',
  ],

  eye: [
    'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z',
    'M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6',
  ],

  eyeOff: [
    'm3 3 18 18',
    'M10.6 5.1A11 11 0 0 1 12 5c6.5 0 10 7 10 7a16 16 0 0 1-3.1 3.8',
    'M6.3 6.3C3.5 8.2 2 12 2 12s3.5 7 10 7a10.5 10.5 0 0 0 4.5-1',
    'M10 10a3 3 0 0 0 4 4',
  ],


  
  alertTriangle: [
    'm10.3 3.9-8.5 14.5A2 2 0 0 0 3.5 21h17a2 2 0 0 0 1.7-2.6L13.7 3.9a2 2 0 0 0-3.4 0z',
    'M12 9v4',
    'M12 17h.01',
  ],

  area: [
    'M3 3h18v18H3z',
    'M8 8h8v8H8z',
  ],

  box: [
    'M12 2 2 7l10 5 10-5-10-5z',
    'M2 7v10l10 5 10-5V7',
    'M12 12v10',
  ],

  building: [
    'M4 22V4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v18',
    'M2 22h20',
    'M9 6h1',
    'M14 6h1',
    'M9 10h1',
    'M14 10h1',
    'M9 14h1',
    'M14 14h1',
    'M10 22v-4h4v4',
  ],

  chevronForward: ['m15 18-6-6 6-6'],

  clipboardCheck: [
    'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z',
    'M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2',
    'm9 15 2 2 4-4',
  ],

  clock: [
    'M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20',
    'M12 6v6l4 2',
  ],

  fileText: [
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z',
    'M14 2v6h6',
    'M8 13h8',
    'M8 17h8',
  ],

  flame: [
    'M12 22c4.4 0 7-3 7-7 0-4-3-7-4-9 0 3-2 4-3 5 0-4-2-7-4-9 0 5-3 8-3 13 0 4 2.6 7 7 7z',
  ],

  grid: [
    'M3 3h7v7H3z',
    'M14 3h7v7h-7z',
    'M3 14h7v7H3z',
    'M14 14h7v7h-7z',
  ],

  hash: [
    'M5 9h14',
    'M4 15h14',
    'M11 3 7 21',
    'M17 3l-4 18',
  ],

  home: [
    'm3 10 9-7 9 7',
    'M5 9v12h14V9',
    'M9 21v-7h6v7',
  ],

  lightbulb: [
    'M9 18h6',
    'M10 22h4',
    'M9 14a6 6 0 1 1 6 0c-1 1-2 2-2 4h-2c0-2-1-3-2-4z',
  ],

  pencil: [
    'm15 5 4 4',
    'M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20z',
  ],

  pin: [
    'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z',
    'M12 10a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5',
  ],

  plusCircle: [
    'M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20',
    'M12 7v10',
    'M7 12h10',
  ],

  store: [
    'M3 10h18l-2-7H5l-2 7z',
    'M5 10v11h14V10',
    'M9 21v-7h6v7',
  ],

  sun: [
    'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8',
    'M12 2v2',
    'M12 20v2',
    'M4 12H2',
    'M22 12h-2',
    'm4.9 4.9 1.4 1.4',
    'm17.7 17.7 1.4 1.4',
  ],

  tag: [
    'M20 13 13 20a2 2 0 0 1-3 0l-8-8V3h9l9 8a2 2 0 0 1 0 2z',
    'M7.5 7.5h.01',
  ],

  truck: [
    'M3 5h12v12H3z',
    'M15 9h4l3 4v4h-7',
    'M7 20a2 2 0 1 0 0-4a2 2 0 0 0 0 4',
    'M19 20a2 2 0 1 0 0-4a2 2 0 0 0 0 4',
  ],

  unlock: [
    'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z',
    'M7 11V7a5 5 0 0 1 9-3',
  ],

  users: [
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2',
    'M9 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8',
    'M22 21v-2a4 4 0 0 0-3-3.87',
    'M16 3.13a4 4 0 0 1 0 7.75',
  ],

  // In RTL "forward" points left
  arrowForward: ['m12 19-7-7 7-7', 'M19 12H5'],
};


export default function Icon({
  name,
  size = 20,
  strokeWidth = 1.8,
  className = '',
  ...rest
}) {
  const { i18n } = useTranslation();

  // Select the correct arrow direction for the active language.
  const isEnglish = i18n.resolvedLanguage === 'en';

  const paths =
  name === 'arrowForward' && isEnglish
    ? ['m12 5 7 7-7 7', 'M5 12h14']
    : name === 'chevronForward' && isEnglish
      ? ['m9 18 6-6-6-6']
      : ICONS[name];

  if (!paths) return null;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

