# ניתוח טכני של EasyFlow CRM ואפיון ל-CRM עצמאי

**ארגון:** המרכז למיזוג וחיטוי · **תאריך סריקה:** 12.12.2026 · **שיטה:** קריאה בלבד דרך חיבור ה-MCP של EasyFlow

> בסריקה לא בוצע שום שינוי, מחיקה או שליחה. המסמך כולל מבנה בלבד (ישויות, שדות, הגדרות). אין בו פרטי לקוחות: לא שמות, לא טלפונים ולא תוכן שיחות. מספרים מופיעים רק כספירות.

---

## חלק א׳: ממצאי הסריקה

### 1. כלי ה-MCP הזמינים (123 כלים)

| תחום | כלי קריאה | כלי כתיבה/פעולה |
|---|---|---|
| ארגון ומטא | `list_tenants` | — |
| ישויות (טבלאות) | `list_entities`, `get_entity`, `list_record_entities`, `get_record_entity_schema`, `preview_entity_deletion` | `create_entity`, `update_entity`, `delete_entity`, `set_entity_capability` |
| שדות | `get_field`, `get_field_type_reference`, `preview_field_type_change`, `preview_field_deletion` | `create_field`, `update_field`, `delete_field` |
| רשומות | `search_records`, `search_records_by_field`, `get_record`, `get_bulk_update_job` | `create_record(s)`, `update_record(s)`, `set_records_values`, `delete_record` |
| הערות על רשומה | `list_record_comments` | `create_record_comment`, `delete_record_comment` |
| תצוגות | `get_record_view_context` | `create_record_view`, `update_record_view`, `delete_record_view`, `reorder_record_views`, `manage_record_view_folders`, `set_view_access` |
| פריסות דף רשומה | `list_record_layouts`, `get_record_layout`, `preview_record_layout` | `create/update/delete_record_layout`, `set_default_record_layout` |
| טפסי יצירה | `list_entity_forms`, `get_entity_form` | `create/update/delete_entity_form`, `set_default_entity_form` |
| דשבורדים | `get_dashboard_context` | `create/update/delete_dashboard`, `reorder_dashboards`, `manage_dashboard_folders`, `set_dashboard_permissions`, `create/update/delete/duplicate_dashboard_widget` |
| משימות | `get_task_context`, `list_tasks` | `create_task`, `update_task`, `complete_task`, `delete_task` |
| אוטומציות | `list_automations`, `get_automation`, `list_automation_runs`, `get_automation_run` | `set_automation_active` (הפעלה/כיבוי בלבד) |
| Webhooks נכנסים | `list_incoming_webhooks`, `get_incoming_webhook`, `list/get_incoming_webhook_event(s)`, `preview_incoming_webhook_mapping` | `update_incoming_webhook_mapping`, `set_incoming_webhook_active`, `create_incoming_webhook_test_record` |
| משתני ארגון | `list_org_variables`, `get_org_variable`, `preview_org_variable_deletion` | `create/update/delete_org_variable` |
| הרשאות | `list_roles`, `get_role_permissions`, `get_user_permissions` | `set_entity_permission`, `set_management_permission`, `set_role_mcp_access` |
| יומן משאבים | `get_resource_calendar`, `list_google_calendars` | `setup/configure_resource_calendar`, `set_resource_weekly_hours`, `add/remove_resource_availability`, `configure_calendar_view` |
| וואטסאפ: שיחות | `search_whatsapp_conversations`, `get_whatsapp_messages` | `send_whatsapp_message` (טקסט חופשי לשיחה קיימת) |
| וואטסאפ: תבניות פנימיות | `list_whatsapp_templates`, `list_whatsapp_template_categories`, `render_whatsapp_template` | `create/update/delete_whatsapp_template`, `upload_whatsapp_template_header_media`, `delete_whatsapp_template_attachment`, ניהול קטגוריות |
| וואטסאפ: תבניות Meta | `list/get_meta_whatsapp_template(s)`, `refresh_meta_whatsapp_template_status` | `create/update/delete/duplicate_meta_whatsapp_template`, `upload_meta_whatsapp_template_header_media`, `submit_meta_whatsapp_template` |

**יכולות שאין דרך ה-MCP** (קיימות רק בממשק של EasyFlow):
- חיבור ערוצי וואטסאפ, אינסטגרם או מסנג׳ר, וגם רשימת חיבורים קיימים. אין כלי שמחזיר `channel_connection_id`.
- שליחת תבנית Meta או קמפיין תפוצה. הכלי היחיד לשליחה הוא טקסט חופשי לשיחה קיימת.
- יצירת אוטומציות ועריכת שלבי workflow. דרך ה-MCP אפשר רק לקרוא metadata ולהפעיל או לכבות.
- הצגת כתובות ה-URL והטוקנים של webhooks.
- ניהול משתמשים (הזמנה, השבתה) ומאגרי הקצאה (round-robin).
- בוט ה-AI, הסימולטור שלו והגדרותיו.
- מסמכים, תבניות מסמכים, נוכחות, תפריט והתראות. יש להם הרשאות ניהול, אבל אין להם כלי MCP.

### 2. מבנה הנתונים

#### 2.1 ישויות (23 סה״כ: 12 עסקיות ו-11 מערכת)

**ישויות עסקיות:**

| # | ישות | מפתח | שדה תצוגה | תפקיד |
|---|---|---|---|---|
| 3 | **ליד** | object_3 | `full_name` | הלקוח והפנייה. הלב של המערכת |
| 11 | **הזמנת עבודה** | object_11 | נוסחה: `concat(order_number, " - ", lead)` | עבודה בשטח מתוזמנת |
| 4 | פגישה | object_4 | `lead` | פגישת מכירה או פולואפ |
| 5 | תשלום | object_5 | `lead` | תשלום בודד |
| 6 | גביה | object_6 | `lead` | חוב או גבייה מצטברת |
| 10 | קבלן משנה | object_10 | `full_name` | טכנאי או ספק |
| 18 | סוג שירות | object_18 | `service_name` | קטלוג שירותים עם מחיר ומשך |
| 14 | יישוב | object_14 | `city_name` | ערים, כולל דגל "לחסום" |
| 15 | איזור | object_15 | `areas` | אזורי שירות |
| 17 | אילוץ תאריכים | object_17 | `reason` | חסימות זמינות לקבלן |
| 13 | שאלה נפוצה | object_13 | ידני | בסיס ידע לבוט |
| 16 | הנחיה לבוט | object_16 | ידני | פרומפט, טון ותהליך עבודה לבוט AI |

**ישויות מערכת:** משתמש, משימה, הערה, שיחה (messaging), מאגר הקצאה, היסטוריית הקצאות, פתק יומן, משמרת, הפסקת משמרת, היסטוריית שיחה (סימולטור AI) ומשוב סוכן (AI).

יש גם הפניה לישות `object_12` (שדה `bot_order_type` בליד), אבל היא לא מופיעה ברשימת הישויות הפעילות. כנראה נמחקה, וזו הפניה יתומה.

#### 2.2 שדות עיקריים

**ליד (36 שדות):**
- **זהות:** `full_name` (חובה), `phone` (חובה, זיהוי כפילויות לפי טלפון מנורמל), `email`, `gender`, `birth_date`, `address`, `city` → יישוב
- **צנרת מכירה:** `lead_status` (14 ערכים: חדש, פולואפ, בטיפול, ליד חם, לא ענה, לחזור אליו, לחזור תחילת שבוע, חושב על המחיר, חושב על התהליך, בודק עם בעל הדירה, סגור מחכה לתאריך, נסגר בהצלחה, רלוונטי לעתיד, לא רלוונטי), `irrelevance_reason` (יקר, לא הזמן, מתחרים, לא עונה), `followup_date`, `description`
- **שיוך שיווקי:** `lead_source` (12 ערכים, עם כפילויות כמו "פייסבוק" מול facebook מול fb), `campaign`, `adset`, `ad` (select), `lead_id`, `left_details_at`, `lead_questionary` (JSON)
- **סגמנט:** `field_31` "סוג ליד" (מזגנים או מרפאת שיניים)
- **בוט:** `bot_status` (8 שלבים: ממתין לשירות, לפרטים, לאישור מחיר, לבחירת תור, למקדמה, הזמנה הושלמה, בטיפול נציג, הסתיים), `bot_summary`, `bot_context` (JSON), `bot_order_type_text`
- **מיגרציה:** `notion_id`
- **מחושבים/מערכת:** `whatsapp_btn` (נגזר מ-phone), `has_duplicates`, `duplicate_count`, `duplicate_position`, `record_id`, `created_*`, `updated_*`

**הזמנת עבודה (30 שדות):** `order_number` (autonumber), `lead` → ליד, `supplier` → קבלן, `service_name` → סוג שירות, `city` → יישוב, `working_date`, `arrive_range` (חלונות של שעתיים), `arrive_time_new_range` (datetime מדויק, משמש לתזכורות), `dental_arrival_time`, `order_type` (multi: תעלה, מאייד, מעבה, עילי), `order_status` (8 ערכים), `supplier_status`, `payment_status`, `total_payment` (לפני מע״מ), `survey_after_work` (JSON), `formula_whatsapp` + `whatsapp_button` (link_button), `wa_btn` (whatsapp מ-lead.phone).

**קבלן משנה:** `full_name`, `phone`, `email`, `color`, `activity_status`, `areas_working_2` → איזור, `start/end_working_time` (טקסט), **`password`, `session_token`, `session_expires`** (ראו ממצאי אבטחה).

**סוג שירות:** `service_name`, `price`, `service_time` (duration), `contractor` → קבלן.

**תשלום:** `amount`, `currency`, `payment_type` (9 ערכים, עם כפילויות כמו ביט מול Bit ופייבוקס מול PayBox), `payment_status`, `payment_date`, `payment_summary` (JSON). קשרים: `lead`, `order_id`, `supplier`, `collection` → גביה.

**שיחה (messaging):** `channel` (whatsapp, instagram, messenger), `status` (חדש, בטיפול, ממתין, סגור), `assignee` → משתמש, `source`, `unread_count`, `last_inbound/outbound/message_at`, `linked_record_id`, `contact_*`, `external_*`, `channel_connection_id`, ושדות ייחוס מודעת Click-to-WhatsApp: `ctwa_ad_id`, `ctwa_headline`, `ctwa_body`, `ctwa_source_url`.

#### 2.3 מפת קשרים

```
                   ┌──────────── איזור ◄──── יישוב (area)
                   │                ▲
                   │ areas_working  │ city
                   ▼                │
 אילוץ תאריכים ─► קבלן משנה ◄─── הזמנת עבודה ───► סוג שירות ───► קבלן משנה
                   ▲                │  │
                   │ supplier       │  │ lead
                 תשלום ─────────────┘  ▼
                   │ lead  ┌──────────► ליד ◄──── פגישה
                   │       │             ▲ ▲
                   └─► גביה ─────────────┘ │
                                           │ linked_record_id
           משימה / הערה (פולימורפי: related_entity_id + related_record_id)
                                    שיחה ──┘
```

**דפוסים שחשוב לשמר:**
- **קשר פולימורפי:** משימה והערה מתחברות לכל ישות דרך הצמד (entity_id, record_id).
- **Lookup על קשר:** תצוגות מסננות לפי `lead.field_31` מתוך הזמנת עבודה (`rf:lead.field_31`).
- **שדות נגזרים:** whatsapp, formula, autonumber, link_button, ובנוסף aggregation ו-lookup שקיימים במנוע ולא בשימוש כאן.

#### 2.4 סוגי שדות שהמנוע תומך בהם (24)

`text`, `long_text`, `email`, `phone` (נשמר בפורמט בינלאומי), `link`, `color`, `number`, `percentage`, `currency`, `duration`, `boolean`, `date`, `datetime`, `range` (date/time/datetime), `select` (שומר מפתח ולא תווית), `multi_select`, `relation` (יחיד או מרובה), `lookup`, `formula` (`${field}` עם CONCAT/SUM וכו׳, תוצאה text/number/boolean), `aggregation` (count/sum/min/max עם פילטר), `autonumber`, `json`, `whatsapp`, `link_button`, `files`, `image`, ו-`automation_button` שנוצר רק מהממשק.

**כללי מנוע:**
- מפתח שדה הוא `snake_case` ואי אפשר לשנות אותו.
- שינוי סוג שדה לא ממיר ערכים, חוץ מהמרות date↔range שרצות ברקע.
- מחיקת אופציה ב-select לא מנקה את הערכים שכבר נשמרו ברשומות.

### 3. דשבורדים, תצוגות ומשימות

- **דשבורדים:** יש אחד, "תקציר מנהלים". אין בו ווידג׳טים, אין תיקיות ואין הרשאות. בפועל הוא לא בשימוש.
- **תצוגות ליד:** 14 תצוגות טבלה, אחת לכל סטטוס (למשל "מיזוג - חדש", שמוגדרת כברירת מחדל), ובכל אחת פילטר `field_31 = מזגנים`. לתצוגת "לא רלוונטי" יש הגדרת kanban לפי `lead_status`. יש תיקייה אחת.
- **תצוגות הזמנת עבודה:** 2 תצוגות יומן (חודשי, אזור זמן Asia/Jerusalem, לפי `working_date`): "מזגנים" ו"מרפאות שיניים". בתצוגת השיניים יש רשת שעות 10:00–17:00 במרווחי 30 דקות.
- **מבנה תצוגה:** `filterTree` רקורסיבי (קבוצות and/or וחוקים עם האופרטורים eq ו-anyOf, כולל שדות של ישות קשורה), `sortConfig` מרובה, `columnOrder`, `hiddenColumns`, `frozenColumns`, `columnWidths`, וסוג תצוגה: table, calendar או kanban. הנראות מוגדרת לכל הארגון או לפי תפקידים.
- **פריסות וטפסים:** לליד יש 2 פריסות דף רשומה (אחת ברירת מחדל) וטופס יצירה אחד.
- **משימות:** הסטטוסים הם פתוחה, בתהליך והושלמה. לכל משימה יש עדיפות, תאריך יעד, משויך (אחד מ-4 משתמשים) וקשר פולימורפי לרשומה.
- **יומן משאבים:** לא מוגדר. יש חיבור Google Calendar אחד, ואף יומן לא מסומן לסנכרון.

### 4. אוטומציות ואינטגרציות

| אוטומציה | ישות | טריגר | הגדרה |
|---|---|---|---|
| ליד חדש נכנס מקמפיין וואטסאפ | ליד | `ctwa_submission_captured` | פנייה ממודעת Click-to-WhatsApp |
| שנכנס ליד מטיקטוק: וולקאם שיניים | ליד | `tiktok_lead_captured` | טופס ומפרסם ספציפיים |
| עדכון שדה טווח לפי זמן הגעה | הזמנת עבודה | `record_created_or_updated` | — |
| תזכורת 24 שעות | הזמנת עבודה | `relative_time` | 24 שעות לפני `arrive_time_new_range` |
| תזכורת שעה לפני | הזמנת עבודה | `relative_time` | שעה לפני `arrive_time_new_range` |

- **מנוע:** `workflow_v2` עם גרסאות (`published_version_id`). קיימים גם `is_campaign` ו-`condition_group`. שלבי ה-workflow עצמם לא נחשפים ב-MCP.
- **סוגי טריגרים שנצפו:** record_created, record_updated, relative_time_due, ctwa_submission_captured, tiktok_lead_captured.
- **היסטוריה:** 6,323 הרצות, מתוכן 93 כשלונות. הכשלונות הם רצף של אוטומציית "עדכון שדה טווח" ב-12.11.2026 בסביבות 09:50, נראה כמו עדכון גורף. בכולם `error_message` ריק.
- **אינטגרציות פעילות:** Meta CTWA (מודעות לוואטסאפ), TikTok Lead Ads, Google Calendar, וואטסאפ (QR ו-Cloud), ומיגרציה היסטורית מ-Notion (שדות `notion_id`).
- **לא בשימוש:** webhooks נכנסים (0), משתני ארגון (0) ויומני משאבים (0).

### 5. תבניות וואטסאפ

**שני סוגים שונים לגמרי:**

1. **תבניות פנימיות** (5 קיימות): טקסט עם `{{field_key}}` מהישות, כותרת none, image, video או document, קבצים מצורפים וקטגוריות. הן נשלחות רק בתוך חלון 24 השעות או בערוץ QR. התבניות הקיימות:
   - וולקאם מזגנים (`{{full_name}}`)
   - וולקאם הלבנת שיניים (כותרת וידאו)
   - תזכורת 24 שעות (`{{arrive_range}}`)
   - תזכורת שעתיים (`{{arrive_range}}`)
   - "אין מענה", שהטקסט שלו שבור: "ניסינו ל,פוס או,ך"
2. **תבניות Meta** (0 קיימות): `name`, `category` (MARKETING, UTILITY או AUTHENTICATION), `language`, `body` עם `body_variables`, `header`, `footer`, `buttons`. כל תבנית קשורה ל-`channel_connection_id` ול-entity, עוברת אישור של Meta ויש לה סטטוס. רק תבנית כזאת מאפשרת לפנות ללקוח מחוץ לחלון 24 השעות.

### 6. הרשאות ומגבלות גישה

- **תפקידים:** מנהל מערכת (4 משתמשים, MCP פעיל), מכירות, תמיכה וקריאה בלבד (0 משתמשים בכל אחד, MCP כבוי).
- **מודל ההרשאות:**
  - CRUD לכל ישות.
  - יכולות ישות, למשל `search_all_records`.
  - הרשאות ניהול לכל תחום: automations, background_jobs, create_forms, dashboards, documents, document_templates, field_options_live, google_calendar, menu, messaging_connections, messaging_inbox, notifications, objects_settings, org_variables, rbac, record_layouts, roles, users, views, whatsapp_campaigns, whatsapp_connections, whatsapp_inbox, whatsapp_message_templates, whatsapp_record_sheet.
  - גישה לפי תצוגה.
- **מגבלות טכניות של ה-MCP:**
  - חיפוש עד 500 רשומות בעמוד.
  - רשימות עד 100 פריטים בעמוד.
  - הרשאות אוטומציה: קריאה והפעלה בלבד.
  - סודות ב-automations מוסתרים.
  - webhooks נגישים רק למנהלים.
  - חיפוש רשומות לפי שדה מחזיר רק `display_name` ולא את כל הערכים.

### 7. ממצאי אבטחה ואיכות נתונים (מומלץ לטפל גם במערכת הנוכחית)

1. **🔴 סיסמה וטוקן סשן של קבלנים נשמרים כשדות טקסט רגילים** (`password`, `session_token`). הם גלויים לכל מי שיש לו הרשאת קריאה לישות, ונכללים ב-`columnOrder` של תצוגות היומן. צריך להעביר אותם למנגנון אימות נפרד, לשמור hash ולהסיר את השדות.
2. **🟠 לתפקיד "מכירות" יש הרשאות מלאות על rbac, roles ו-users.** כלומר מי שישויך אליו יוכל להעניק לעצמו הרשאות מנהל. כרגע אין בתפקיד משתמשים.
3. **🟡 כפילויות בערכי select:** מקור הגעה (פייסבוק, facebook, fb ועוד), אופן תשלום (ביט מול Bit, PayBox מול פייבוקס). זה פוגע בדוחות.
4. **🟡 שדות בלי שם משמעותי:** `field_29`, `field_30`, `field_31` ו-`cusomter_phone_notion` (עם שגיאת כתיב).
5. **🟡 הפניה יתומה** ל-`object_12`, ותבנית "אין מענה" עם טקסט פגום.
6. **🟡 בסטטוס "לא רלוונטי" יש 725 לידים, וברוב מה שנבדק השדה `irrelevance_reason` ריק.** אי אפשר לפלח אותם.

---

## חלק ב׳: אפיון טכני ל-CRM עצמאי (קוד מקורי)

> האפיון מגדיר **יכולות** ברמה מקבילה, לא העתקה של EasyFlow: לא ממשק, לא קוד ולא מותג. כל הנתונים יועברו דרך ייצוא רשמי בהסכמת הבעלים.

### 8. מטרות ועקרונות

- **מטרות:**
  - שליטה מלאה בנתונים ובעלויות.
  - גישה ישירה ל-WhatsApp Cloud API, כולל שליחת תבניות ותפוצה.
  - API מלא לכל פעולה, כולל יצירת אוטומציות.
- **עקרונות:**
  - מבוסס metadata: ישויות ושדות מוגדרים בנתונים, לא בקוד, כדי לשמור על הגמישות של EasyFlow.
  - RTL ועברית מהיסוד.
  - Mobile-first לטכנאים.
  - Multi-tenant מוכן לעתיד, גם אם יש היום ארגון אחד.

### 9. ארכיטקטורה מוצעת

| שכבה | בחירה | נימוק |
|---|---|---|
| Frontend | Next.js (App Router) + TypeScript + Tailwind (logical props) | SSR, RTL ואקוסיסטם רחב |
| Backend/API | Route handlers או שירות Node (Fastify) + Zod | ולידציה משותפת לפרונט ולבק |
| DB | PostgreSQL 16+ | JSONB לערכי רשומות, RLS לבידוד בין ארגונים |
| תורים ותזמון | pg-boss (על Postgres) או BullMQ + Redis | אוטומציות, תזכורות יחסיות ותפוצה מווסתת |
| קבצים | S3-compatible (R2/S3) עם URL חתום | קבצים, תמונות ומדיה לתבניות |
| Realtime | Postgres LISTEN/NOTIFY או WebSocket | תיבת שיחות חיה |
| Auth | Auth.js או Lucia, סיסמאות ב-Argon2id, magic link לקבלנים | פותר את ממצא האבטחה 7.1 |
| AI Bot | Claude API עם tool use | בוט מכירה ותיאום עם כלים לגישה ל-CRM |
| Hosting | Vercel/Fly + Neon/Supabase, או VPS עם Docker | לבחירה לפי תקציב |

כל הגרסאות יקובעו (pinned) בזמן הבנייה ויאומתו מול התיעוד העדכני.

### 10. מודל נתונים (מבוסס metadata)

```sql
tenants(id, name, timezone default 'Asia/Jerusalem', locale default 'he')
users(id, tenant_id, email, name, is_active, password_hash, ...)
roles(id, tenant_id, key, name, is_system, mcp_access)
user_roles(user_id, role_id)

entities(id, tenant_id, key, number, name, plural_name, icon,
         display_mode enum(field|formula|manual), display_field_key, display_formula,
         duplicate_rules jsonb, color_mode, is_system, deleted_at)
fields(id, entity_id, key, label, type, config jsonb, is_required,
       sort_order, is_system, deleted_at)          -- key immutable
field_options(id, field_id, key, label, color, sort_order, archived)

records(id, tenant_id, entity_id, number, values jsonb,      -- {field_key: value}
        display_name text,                                  -- materialized
        created_by, updated_by, created_at, updated_at, deleted_at)
record_links(id, field_id, from_record_id, to_record_id, position) -- relation fields
-- GIN index on values; expression indexes on hot fields (phone, status)

record_events(id, record_id, actor, kind, diff jsonb, at)   -- audit log / timeline
notes(id, tenant_id, entity_id, record_id, content, note_date, attachments)
tasks(id, tenant_id, title, status, priority, due_at, assignee_id,
      entity_id, record_id)                                 -- polymorphic
files(id, tenant_id, record_id, field_id, storage_key, mime, size)

views(id, entity_id, name, type enum(table|kanban|calendar), config jsonb,
      visibility enum(tenant|roles|private), folder_id, is_default, sort_order)
view_roles(view_id, role_id)
record_layouts(id, entity_id, role_id, name, config jsonb, is_default)
create_forms(id, entity_id, name, config jsonb, is_default)
dashboards(id, tenant_id, name, folder_id, visibility) ; widgets(id, dashboard_id, type, config jsonb, position)

entity_permissions(role_id, entity_id, can_read, can_create, can_update, can_delete,
                   row_scope enum(all|own|team))           -- improvement: row-level scope
management_permissions(role_id, resource_key, crud flags)
org_variables(tenant_id, key, value, is_secret)
```

**שדות מחושבים:**
- `formula`: מוערך במנוע ביטויים משלנו (parser עם whitelist של פונקציות) בזמן כתיבה, ונשמר ב-`values` לטובת סינון ומיון.
- `lookup` ו-`aggregation`: מחושבים מחדש דרך תור (dependency graph) כשרשומה קשורה משתנה.
- `autonumber`: sequence נפרד לכל ישות.

**כפילויות:** חוקים לכל ישות (`normalized_exact` על טלפון E.164, ‏`exact` על אימייל). מחשבים `duplicate_group_id` בזמן כתיבה, ויש מסך מיזוג רשומות.

### 11. מודולים ופונקציונליות

| # | מודול | יכולות חובה (מקבילות) | שיפורים מוצעים |
|---|---|---|---|
| M1 | בונה ישויות ושדות | CRUD לישויות ול-24 סוגי שדות, תצוגה מקדימה לפני מחיקה או שינוי סוג, אופציות select עם צבע | המרת ערכים אוטומטית text→select; מניעת כפילויות אופציות (התאמה case/שפה) |
| M2 | רשומות | חיפוש מלא, סינון רקורסיבי, פעולות גורפות כ-job ברקע, ייבוא CSV, timeline לכל רשומה | Undo לפעולות גורפות, audit מלא |
| M3 | תצוגות | טבלה (עמודות, הקפאה, רוחב), Kanban לפי select, יומן (יום/שבוע/חודש, רשת שעות), תיקיות, הרשאות | שמירת תצוגה אישית, ספירות על לשוניות |
| M4 | דף רשומה וטפסים | פריסות לפי תפקיד, קשרים מוטמעים, משימות והערות, טופס יצירה ברירת מחדל | טופס ציבורי (לאתר) עם reCAPTCHA |
| M5 | דשבורדים | ווידג׳טים: KPI, עמודות, עוגה, טבלה ופאנל המרה; פילטר לפי טווח תאריכים | דשבורד ROI לקמפיינים (עלות מ-Meta API) |
| M6 | משימות והערות | פולימורפי, תאריכי יעד, תזכורות, "המשימות שלי" | התראות push ו-WhatsApp לנציג |
| M7 | Inbox | וואטסאפ, אינסטגרם ומסנג׳ר; שיוך לנציג; סטטוסים; לא-נקראו; קישור לרשומה; ייחוס CTWA | SLA וזמני תגובה |
| M8 | וואטסאפ | **Cloud API ישיר**: webhooks נכנסים, שליחת טקסט ומדיה בחלון 24 השעות, **תבניות Meta** (יצירה, הגשה, סנכרון סטטוס), **קמפיין תפוצה** לפי תצוגה או פילטר עם throttling לפי ה-tier, opt-out, דוחות delivered/read/failed | בדיקת עמידה בחוק הספאם לפני שליחה, ניהול רשימת הסרה |
| M9 | אוטומציות | טריגרים: נוצר, עודכן (שדה ספציפי), זמן יחסי לשדה תאריך, קליטת ליד (Meta Lead Ads, CTWA, TikTok, webhook), כפתור ידני. פעולות: עדכון שדה, יצירת רשומה או משימה, שליחת וואטסאפ (פנימית או Meta), HTTP, השהייה, תנאים (if/else) והקצאת round-robin. גרסאות, היסטוריית הרצות ו-retry | בונה ויזואלי, הודעות שגיאה מפורטות (שם נשמרים ריקים), dry-run |
| M10 | Webhooks ואינטגרציות | webhooks נכנסים עם מיפוי שדות ואירועי בדיקה; Google Calendar דו-כיווני; משתני ארגון | API ציבורי עם מפתחות ו-OpenAPI |
| M11 | יומן משאבים | שעות שבועיות לקבלן, חסימות, חגים, חישוב חלונות פנויים | **שיבוץ אוטומטי** לפי אזור, זמינות ומשך שירות |
| M12 | פורטל קבלן | כניסה מאובטחת (magic link), "העבודות שלי", עדכון סטטוס, שאלון אחרי עבודה | PWA אופליין, צילומי לפני ואחרי |
| M13 | בוט AI | הנחיות, טון, FAQ ותהליך מהישויות; מצבי שיחה (`bot_status`); סימולטור ומשובים | העברה לנציג, guardrails, לוג החלטות |
| M14 | הרשאות | תפקידים, CRUD לישות, הרשאות ניהול, גישה לתצוגות | **סינון ברמת שורה** (רק לידים שלי), 2FA |
| M15 | נוכחות | משמרות והפסקות, חישוב שעות | ייצוא לשכר |
| M16 | שרת MCP | חשיפת המערכת ל-Claude עם כלים מקבילים | כולל שליחת תבניות ותפוצה, בכפוף לאישור |

### 12. מנוע אוטומציות: מבנה מוצע

```ts
type Automation = {
  id; entityId; name; isActive; version;
  trigger:
    | { type: 'record_created' }
    | { type: 'record_updated'; fields?: string[] }
    | { type: 'relative_time'; fieldKey: string; amount: number;
        unit: 'minutes'|'hours'|'days'; direction: 'before'|'after' }
    | { type: 'lead_captured'; source: 'meta_lead_ads'|'ctwa'|'tiktok'|'webhook'; filters? }
    | { type: 'manual_button' };
  conditions?: FilterTree;              // same structure as view filters
  steps: Step[];                        // send_whatsapp | update_record | create_record |
};                                      // create_task | http | delay | branch | assign_round_robin
```

- **ביצוע:** אירוע נכנס לתור, worker מריץ את הצעדים, וכל צעד נשמר ב-`automation_run_steps` עם קלט, פלט ושגיאה.
- **טריגר `relative_time`:** סורק שרץ כל דקה על אינדקס של שדה התאריך. כדי לא לשלוח פעמיים, נשמרים המפתח ייחודי `(automation_id, record_id, field_value)`.
- **הגנה מלולאות:** עומק מקסימלי של שרשור, ואין טריגר עצמי על אותו שדה.

### 13. וואטסאפ Cloud API: זרימת תפוצה

1. חיבור WABA דרך Embedded Signup. שמירת `phone_number_id`, ‏`waba_id` ו-token מוצפן.
2. סנכרון תבניות: יצירה, `POST /message_templates`, webhook של `message_template_status_update`.
3. קמפיין: בחירת קהל (תצוגה או פילטר), החרגת רשימת opt-out וכפילויות, תצוגה מקדימה של משתנים ושל עלות משוערת, אישור ידני.
4. שליחה מווסתת: תור עם rate limit לפי ה-tier ו-quality rating. עצירה אוטומטית אם הדירוג יורד.
5. מעקב: סטטוסים (sent, delivered, read, failed) מגיעים ב-webhook ונרשמים ברשומה. תשובה נכנסת פותחת שיחה ב-Inbox.

### 14. דרישות לא-פונקציונליות

- **ביצועים:** טעינת רשימה של 10K רשומות עם סינון בפחות מ-300ms (p95). LCP מתחת ל-2.5s ו-INP מתחת ל-200ms.
- **נגישות:** WCAG 2.2 AA ות״י 5568. RTL מלא.
- **אבטחה:**
  - הצפנת טוקנים, Argon2id ו-RLS לכל ארגון.
  - audit log, גיבוי יומי עם PITR ו-rate limiting.
  - OWASP ASVS L2.
- **פרטיות:** עמידה בחוק הגנת הפרטיות (תיקון 13), מחיקה או ייצוא לפי בקשה, ומינימום הרשאות.
- **תפעול:** לוגים מובנים, Sentry, ניטור תורים והתראה על כשלי אוטומציה.

### 15. מיגרציה מ-EasyFlow

1. ייצוא רשמי (CSV/API) לכל ישות, כולל `record_id` מקורי לשמירת קשרים.
2. סקריפט ייבוא:
   - יוצר metadata זהה (מפתחות שדות ומפתחות אופציות).
   - ממפה קשרים לפי ID מקורי.
   - מאחד אופציות כפולות (ראו 7.3).
3. הרצה מקבילה של שבוע עד שבועיים. השוואת ספירות לכל ישות ולכל סטטוס.
4. מעבר מספר הוואטסאפ: ניתוק מ-EasyFlow וחיבור ל-WABA החדש. אותו מספר, וההיסטוריה נשמרת ב-DB שלנו.
5. הסטת webhooks של Meta ו-TikTok לשרת החדש.

### 16. שלבי פיתוח (הצעה, לא התחיל)

| שלב | תכולה | הערכה |
|---|---|---|
| 0 | אישור האפיון, תשתית, auth, הרשאות בסיס | 1–2 שבועות |
| 1 | M1–M4: ישויות, שדות, רשומות, תצוגות טבלה וקנבן, דף רשומה | 3–4 שבועות |
| 2 | M7–M8: Inbox ווואטסאפ Cloud כולל תבניות ותפוצה | 3 שבועות |
| 3 | M9–M10: אוטומציות, קליטת לידים, webhooks | 3 שבועות |
| 4 | M11–M12: יומן, שיבוץ, פורטל קבלן | 2–3 שבועות |
| 5 | M5, M13, M16: דשבורדים, בוט AI, MCP | 3 שבועות |
| 6 | מיגרציה, הרצה מקבילה, עלייה לאוויר | 1–2 שבועות |

ההערכות מניחות מפתח אחד במשרה מלאה עם סיוע AI. צריך לאמת אותן אחרי אישור התכולה.

### 17. החלטות (נסגרו 12.12.2026)

| נושא | החלטה | השלכה |
|---|---|---|
| תשתית | **Supabase** | Postgres, Auth, Storage, Realtime, Edge Functions, pg_cron ו-Queues במקום רכיבים נפרדים |
| היקף | **רק לעסק שלך** (ארגון אחד) | בלי `tenant_id`. ה-RLS מבוסס על תפקידים בלבד, ואפשר להוסיף tenant בעתיד במיגרציה |
| MVP | **M1–M4 ו-M7–M9** | ראו סעיף 18 |

פתוח: לבדוק בתנאי השימוש של EasyFlow מה מותר בייצוא נתונים ומה תקופת ההודעה לסיום התקשרות.

---

## חלק ג׳: אפיון ה-MVP

### 18. תכולה

| מודול | נכנס ל-MVP | נדחה לגרסה הבאה |
|---|---|---|
| M1 בונה שדות | הוספה ועריכה של שדות ואופציות לישויות קיימות; 15 סוגי שדות: text, long_text, phone, email, number, currency, boolean, date, datetime, select, multi_select, relation, json, whatsapp, autonumber | יצירת ישויות חדשות מהממשק, formula, lookup ו-aggregation (בינתיים מוגדרים ב-SQL) |
| M2 רשומות | חיפוש, סינון, פעולות גורפות, timeline, זיהוי כפילויות לפי טלפון, ייבוא CSV | Undo גורף |
| M3 תצוגות | טבלה, Kanban לפי סטטוס, יומן חודשי ושבועי להזמנות | תיקיות, הרשאות לפי תצוגה |
| M4 דף רשומה | פריסה קבועה לליד ולהזמנה, משימות, הערות וקשרים | עורך פריסות |
| M7 Inbox | וואטסאפ בלבד, שיוך לנציג, סטטוסים, לא-נקראו, קישור לליד, ייחוס CTWA | אינסטגרם ומסנג׳ר |
| M8 וואטסאפ | Cloud API, תבניות פנימיות ותבניות Meta, **תפוצה לפי תצוגה** עם opt-out | דוחות קמפיין מתקדמים |
| M9 אוטומציות | 5 האוטומציות הקיימות + וולקאם, תזכורות, round-robin, היסטוריית הרצות | בונה ויזואלי (בינתיים טופס הגדרה) |

**ישויות ב-MVP** (נוצרות במיגרציית SQL): ליד, הזמנת עבודה, קבלן משנה, סוג שירות, יישוב, איזור, תשלום, משימה, הערה, שיחה, הודעה. פגישה, גביה, אילוץ תאריכים, נוכחות ובוט AI נדחים לגרסה הבאה.

### 19. מימוש על Supabase

| צורך | רכיב Supabase |
|---|---|
| התחברות צוות | Supabase Auth (אימייל וסיסמה + magic link), 2FA ב-TOTP |
| הרשאות | טבלת `user_roles` + פונקציית `has_permission(entity, action)` בתוך מדיניות RLS |
| קבצים ומדיה לתבניות | Storage bucket פרטי עם URL חתום |
| Inbox חי | Realtime על טבלאות `conversations` ו-`messages` |
| Webhook וואטסאפ (Meta) | Edge Function `whatsapp-webhook` עם אימות חתימה `X-Hub-Signature-256` |
| שליחת הודעות ותפוצה | Supabase Queues (pgmq) + Edge Function worker עם rate limit |
| תזכורות "X שעות לפני" | pg_cron כל דקה ← מכניס עבודות לתור |
| קליטת לידים (Meta, TikTok, אתר) | Edge Functions ייעודיות ← `records` ← טריגר אוטומציה |
| סודות (טוקן WABA וכו׳) | Supabase Vault |
| Frontend | Next.js עם `@supabase/ssr`, פריסה ב-Vercel |

**סביבות:** פרויקט Supabase נפרד ל-dev ול-prod. המיגרציות מנוהלות ב-Supabase CLI בתוך הריפו.

### 20. מסכים ב-MVP

1. **התחברות**
2. **לידים:** טבלה עם לשוניות לפי סטטוס (במקום 14 תצוגות נפרדות), חיפוש, פילטרים, Kanban
3. **דף ליד:** פרטים, סטטוס, סיבת אי-רלוונטיות (חובה כשמסמנים "לא רלוונטי"), שיחת וואטסאפ צמודה, משימות, הערות, הזמנות
4. **הזמנות עבודה:** יומן חודשי ושבועי עם צבע לפי קבלן, וטבלה
5. **דף הזמנה:** פרטים, קבלן, חלון הגעה, תשלום, כפתור וואטסאפ ללקוח ולקבלן
6. **Inbox:** רשימת שיחות לצד שיחה פעילה, שליחת טקסט או תבנית, שיוך
7. **קמפיין וואטסאפ:** בחירת קהל לפי פילטר, בחירת תבנית Meta, תצוגה מקדימה, ספירת נמענים אחרי החרגת opt-out, אישור, מעקב
8. **תבניות:** פנימיות ו-Meta, עם הגשה לאישור וסטטוס
9. **אוטומציות:** רשימה, הפעלה וכיבוי, טופס הגדרה, היסטוריית הרצות ושגיאות
10. **הגדרות:** משתמשים ותפקידים, שדות ואופציות, קבלנים, שירותים, ערים ואזורים, חיבור וואטסאפ

### 21. שלבי בנייה

| שלב | תכולה | תוצר שאפשר לבדוק |
|---|---|---|
| 1 | פרויקט Supabase, סכמה, RLS, התחברות, נתוני דמה | כניסה למערכת וצפייה בטבלאות ריקות |
| 2 | לידים והזמנות: טבלה, Kanban, יומן, דפי רשומה, משימות והערות | עבודה יומיומית על נתוני דמה |
| 3 | Inbox ווואטסאפ Cloud (קבלה ושליחה בחלון 24 שעות) | שיחה אמיתית במספר בדיקה של Meta |
| 4 | תבניות Meta ותפוצה | קמפיין לקבוצת בדיקה קטנה |
| 5 | אוטומציות וקליטת לידים | ליד מטופס האתר נכנס ומקבל וולקאם |
| 6 | ייבוא מ-EasyFlow, הרצה במקביל, מעבר המספר | מעבר מלא |

**לפני שלב 1 צריך:**
- **ריפו:** ריפו נפרד לפרויקט (מומלץ), או תיקייה בריפו האתר.
- **פרויקט Supabase:** ליצור פרויקט חדש באזור Frankfurt (eu-central-1), הקרוב לישראל. היצירה נעשית בחשבון שלך.
- **מספר בדיקה של Meta:** אפליקציית Meta for Developers עם מספר הבדיקה החינמי, כדי לפתח בלי לגעת במספר האמיתי.
