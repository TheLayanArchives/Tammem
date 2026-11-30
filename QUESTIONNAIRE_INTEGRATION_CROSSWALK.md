# Frontend questionnaire integration crosswalk (review draft)

This document compares the old demo establishment form in `frontend/src/mocks/establishment/questionnaireSchema.js` with the current backend questionnaire and profile catalog. The real questionnaire now uses backend question and option codes directly; the old custom fields remain demo-only. This crosswalk records why those mock fields were not translated into rule answers.

## Field-by-field candidates

| Frontend field | Frontend meaning / choices | Possible backend destination | Mapping status |
|---|---|---|---|
| `legal_entity` | Sole proprietorship, LLC, simplified joint-stock company | `Q009` (“What company/legal form do you want to establish?”); possibly `BusinessProfile.company_form` | Candidate only. The checked-in reference fixture has no Q009 option rows, so there is no verified option-code map yet. Confirm the active database/import source and how each legal form maps to `company_form`. |
| `category` | Food, technology, retail | No direct backend question. Could be derived from the selected activity’s `Industry` only if the catalog defines these exact groupings. | No safe mapping found. The active database has no active options for Q019, so it is not a usable category destination. |
| `activity` | Cafe, restaurant, bakery, tech consulting/software, online store, clothing shop | `BusinessProfile.activity` (`Activity` foreign key) | No complete mapping. Active database activities are `COFFEE_SHOP`, `CAFE_A`, `CAFE_B`, `CAFE_C`, and `CAFE_K`. Even “cafe” needs a product decision: `COFFEE_SHOP` may be legacy/general while the four CAFE codes distinguish subtypes. The other frontend choices have no corresponding active Activity. |
| `cooked_food` | Whether food is cooked on site | Possibly `Q053` (“Will the business prepare, handle, manufacture, store, or sell food or beverages?”) | Not equivalent. Q053 covers all food/beverage handling and is broader than cooking on site. Keep separate unless the product owner confirms that a “yes” should answer Q053 and that “no” should answer it false. |
| `extra_services` = `outdoor` | Outdoor seating | Possibly `Q103` for public sidewalk seating | Not equivalent. Outdoor seating may be private-property seating; Q103 specifically asks about a public sidewalk. Ask a narrower follow-up before answering Q103. |
| `extra_services` = `delivery` | Delivery service | `Q070` (“Will the business offer delivery or transportation services?”) | Close candidate. Confirm whether every frontend delivery selection means the business itself offers delivery/transportation. |
| `extra_services` = `packaged` | Selling packaged products | Possibly `Q027` (direct product sales), and/or `Q026` (what the business provides) | Needs a decision. “Packaged” does not identify whether goods are physical, food/beverage, manufactured, or sold directly. |
| `work_mode` | Commercial office, remote/home | Possibly `Q038` for the location type; `Q030` for how customers access the business; profile `operating_model` | Not a one-to-one match. A remote business can still have a registered home or customer-premises model; ask what backend concept the field is intended to capture. |
| `imported_goods` | Whether imported products will be sold | `BusinessProfile.direct_importer` only if the business imports directly; possibly another question for resale of imported goods | No safe mapping. Selling imported products does not necessarily mean this business is the importer. It is also distinct from Q104, which asks about direct import/manufacture of excise-tax goods. |
| `city` | Riyadh, Jeddah, Dammam, Makkah, Madinah | `BusinessProfile.location` → `Location.city_name_en` | Only Dammam currently exists in the active Location catalog. The city list must be populated from the backend or the missing locations must be added before the other frontend choices can be saved. |
| `site_area` | Approximate site area, numeric | No matching backend profile field or question identified in the current mapping review | Unmapped. Keep out of the backend payload until a destination and unit (for example, square metres) are agreed. |
| `will_hire` | Hire employees during the first year | Possibly `BusinessProfile.has_employees`; related questionnaire questions include Q048 (initial employee count) and Q052 (whether employees work at the premises) | Candidate with different time scope. Confirm whether “during first year” should set the profile flag and how it should interact with count and workplace answers. |
| `employee_count` | Expected number of employees | `Q048` (“How many employees do you expect to have initially?”) | Similar but not identical: “during first year” can differ from “initially”. Agree on timing before mapping. |
| `non_saudi_staff` | Whether any employees will be non-Saudi | `BusinessProfile.has_non_saudi_employees` | Strong candidate; confirm whether this should also populate a questionnaire answer if backend rules read that answer. |
| `start_date` | Expected business start date | No matching backend profile/question destination identified | Unmapped. It is a projected start date, not a license issue/expiry date; do not place it in monitoring/license records. |
| `trade_name` | Proposed trade name | Possibly `Business.business_name` | Needs clarification. A proposed name may not yet be the registered business name, so overwriting the business name could misrepresent its status. |

## Backend catalog facts used

- `BusinessProfile` already has structured fields for `company_form`, `operating_model`, `has_employees`, `has_non_saudi_employees`, `direct_importer`, `location`, and `activity`.
- `BusinessProfile.location` references a `Location` row; it is not a free-text city field.
- `BusinessProfile.activity` references an `Activity` row. The active database lists `COFFEE_SHOP`, `CAFE_A`, `CAFE_B`, `CAFE_C`, and `CAFE_K`; the checked-in reference fixture omits `COFFEE_SHOP`.
- Active database Q008 options are `SOLE_ESTABLISHMENT`, `COMPANY`, `BRANCH_OF_AN_EXISTING_COMPANY`, and `OTHER`; these describe business type and do not directly encode the frontend's LLC / simplified joint-stock choices. Q009 currently has no active options.
- In the active database, Q019 is `SINGLE` but has no active options; the checked-in reference fixture instead describes it as `TEXT`. Keep Q019 marked incomplete until this catalog discrepancy is resolved. Service eligibility and pathway activity scoping use the structured `Activity` relation.
- A read-only pass over the active question catalog also found choice questions without active options: Q004, Q009, Q011, Q019, Q021, Q024, Q036, Q061, and Q093. Their workbook sources call for country, legal-form, activity, profession, location, product-classification, and special-zone catalogs. The API reports the incomplete questions that are applicable to the selected profile; it does not guess their options.
- For the cafe pilot only, migration 0044 seeds Q019 from the existing `CAFE_A` Activity row and Q036 from existing Location rows, and adds visibility rules so Q011, Q021, Q023, Q024, and Q025 appear only when their parent scenarios apply. It is applied to the local development database. The current location catalog contains Dammam only. Multi-activity, branch, and professional scenarios remain incomplete and should not be presented as supported by this pilot.
- Relevant existing questions include Q008 (business type), Q009 (company/legal form), Q026 (business provides), Q027 (direct product sales), Q030 (customer access), Q032 (online sales channel), Q036 (where the business operates), Q038 (location type), Q048 (initial employee count), Q052 (employees at premises), Q053 (food/beverage handling), and Q070 (delivery/transport).

## Decisions needed before wiring the live questionnaire

1. Should the frontend first be narrowed to the backend’s currently supported activities, or should the backend Activity catalog be expanded for restaurant, bakery, tech, and retail?
2. Should `COFFEE_SHOP` be retired/replaced by the four more specific cafe activities, or does it represent a distinct valid answer?
3. Should each form response populate `BusinessProfile`, `BusinessAnswer`, or both? For answers used by eligibility rules, the backend answer record must be populated in the format the rule engine reads.
4. Q009 has no active options, Q019 is SINGLE with no active options (despite the fixture describing it as TEXT), and only Dammam exists in the active Location catalog. Which catalogs should be corrected before the form is connected?
5. Should the form add specific follow-up questions for public sidewalk seating, direct importing, location type, and other distinctions above?
6. Which fields should be removed or deferred until the backend has a clear destination (`site_area`, `start_date`, and proposed `trade_name`)?

Until these are agreed, the current sample questionnaire should remain a demo and must not silently write inferred answers into a live profile.
