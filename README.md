# SDU Kenes

Кеңестің қадірі — дер кезінде айтылғанында.

## Жоба туралы

SDU Kenes — SDU University студенттеріне арналған Telegram-бот. Оны студенттер оқу барысында сенімді кеңесші болсын деп әзірлеп жатыр.

Жобаның мақсаты — SDU студенттерінің оқу барысындағы күнделікті жұмыстарын жеңілдету, уақытын үнемдеуге көмектесу және оларға пайдалы әрі сенімді көмекші болу.

## Кімге арналған

SDU Kenes оқу барысында дер кезінде кеңес алғысы келетін SDU University студенттеріне арналған.

## Атауының мағынасы

«Kenes» атауы қазақтың «кеңес» сөзінен шыққан.

## Мәртебесі

Бот әзірлену үстінде. Telegram-дағы сілтемесі — [@sdu_kenes_bot](https://t.me/sdu_kenes_bot).

> **Ескерту.** SDU Kenes — студенттердің тәуелсіз жобасы. Бұл SDU University-дің ресми боты емес.

## Порталдар және аккаунттарды байланыстыру

`/connect` ішінде әр жүйенің екі бөлек әрекеті бар:

- **Порталды ашу** — ресми сайтты ашады ([MySDU](https://my.sdu.edu.kz/), [Moodle](https://moodle.sdu.edu.kz/)). Байланыс күйін өзгертпейді.
- **Аккаунтты байланыстыру** — төмендегі баптау болса ғана істейді. Баптау болмаса, не жетіспейтінін түсіндіреді.

Бот құпиясөзді, cookie-ді және жеке токенді сұрамайды. Moodle токендері сақталмайды.

### Moodle 4.5: LTI 1.3 (SDU-да қазір тұрған нұсқа)

Moodle әкімшісі ботты сыртқы құрал (External tool) ретінде тіркейді:

| Moodle өрісі | Мәні |
| --- | --- |
| LTI version | LTI 1.3 |
| Tool URL, Redirection URI(s) | `https://<worker домені>/lti/moodle/launch` |
| Initiate login URL | `https://<worker домені>/lti/moodle/login` |
| Public keyset | бос: бот Moodle сервистерін шақырмайды |
| Default launch container | New window |
| Share launcher's name / email, Accept grades | Never |

Содан кейін осы құралды студенттер жазылған (немесе өздері жазыла алатын) курсқа қосады. Курсқа жазылмаған студент байланыстыра алмайды. Бот тек Moodle пайдаланушысының ішкі нөмірін сақтайды.

| Worker мәні | Қайдан алынады |
| --- | --- |
| `MOODLE_LTI_LAUNCH_URL` | `https://moodle.sdu.edu.kz/mod/lti/launch.php?id=<курстағы құралдың нөмірі>` |
| `MOODLE_LTI_CLIENT_ID` | Құралдың Client ID мәні |
| `MOODLE_LTI_DEPLOYMENT_ID` | Құралдың Deployment ID мәні |

Бұл тәсілде құпия кілт жоқ.

### Moodle 5.3 және одан жаңа: OAuth 2

LTI мәндері берілмесе, бот Moodle-дың кіріктірілген OAuth 2 серверін қолдана алады. Клиент: confidential, grant `authorization_code` және `refresh_token`, PKCE міндетті, scope `core_user:user:read:self`, redirect URI `https://<worker домені>/oauth/moodle/callback`. Worker мәндері: `MOODLE_URL` (әдетте сайт мекенжайы мен `/r.php`), `MOODLE_CLIENT_ID`, `MOODLE_CLIENT_SECRET` (тек `wrangler secret put` арқылы).

### Moodle дедлайндары: күнтізбе импорты

`/connect` → Moodle → «Дедлайндар». Студент Moodle-дан күнтізбесін `.ics` файлы ретінде алып, ботқа жібереді. Аккаунт байланыстырылмайды, құпиясөз де, сілтеме де керек емес. Толығырақ: [docs/moodle-deadlines.md](docs/moodle-deadlines.md).

### MySDU: SDU Platform

MySDU-дың ресми API құжаты табылмаған. Байланыстыру тәуелсіз SDU Platform қызметі арқылы жасалған және әзірге өшірулі: провайдердің домені істемейді. Контракт, жергілікті сынақ және қосу реті — [docs/sdu-platform.md](docs/sdu-platform.md).

### Іске қосу реті

`main` тармағына біріктіру кодты Cloudflare-ге бірден шығарады. Алдымен D1 миграциясын (`migrations/`) қолдану керек. Миграция `users` кестесін өзгертпейді. Ол қолданылмаса, мәзірлер жұмыс істейді, бірақ аккаунт байланыстырылмайды.
