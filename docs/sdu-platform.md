# «SDU аккаунтын байланыстыру»: SDU Platform контрактісі

SDU Platform (`https://api-sdu.javazhan.tech`) — тәуелсіз қызмет, SDU University-дің ресми жүйесі емес. Студент SDU құпиясөзін сол сайтқа енгізеді, бот оны көрмейді. Қосар алдында қызметті кім жүргізетінін және SDU-дың оған көзқарасын анықтау керек.

## Дереккөздер

| Дереккөз | Күйі |
| --- | --- |
| [sdu-campus-assistant, provider.py және views.py](https://github.com/sdhd-dev/sdu-campus-assistant/blob/47ab331/backend/sdu_portal/provider.py) | Оқылды, commit `47ab331` |
| [studymate, sdu_client.py](https://github.com/meiirzhan04/studymate/blob/4921a76/backend/app/sdu_client.py) | Оқылды, commit `4921a76` |
| [Провайдердің өз нұсқаулығы](https://api-sdu.javazhan.tech/oauth/agent-instructions) | **Оқылмады**: сервер қолжетімсіз |

Сондықтан төмендегі контракт екі клиенттің кодынан алынған, провайдердің өзінен расталмаған.

## 2027-01-02 күнгі тексеру

- `api-sdu.javazhan.tech` пен `javazhan.tech` жалпыға ашық DNS-те `127.0.0.1` мекенжайын береді.
- DNS аймағын `ns1.verification-hold.suspended-domain.com` басқарады: домен тіркеушіде тоқтатылған. Мұны тек домен иесі түзете алады.
- Discovery мен нұсқаулық ашылмады, клиент тіркелген жоқ.

## Қолданылатын endpoint-тер

| Әрекет | Сұрау | Екі клиентте |
| --- | --- | --- |
| Discovery | `GET /.well-known/oauth-authorization-server` | Тек біріншісінде |
| Рұқсат беті | `GET /oauth/authorize`: `response_type=code`, `client_id`, `redirect_uri`, `scope`, `state`, `code_challenge`, `code_challenge_method=S256` | Бірдей |
| Токен | `POST /oauth/token` (form): `grant_type`, `code`, `client_id`, `redirect_uri`, `code_verifier`; клиент құпиясы жоқ | Бірдей |
| Қайтарып алу | `POST /oauth/revoke` (form): `token` | Бірдей |
| Деректер | `GET /api/integrations/v1/profile`, `/schedule`, `/transcript`, Bearer токенмен | Бірдей |
| Тіркеу (тек қолмен) | `POST /oauth/clients` (JSON) | Тек біріншісінде |

Scope: `profile:read schedule:read transcript:read`. Екінші клиент бағалар, қатысу, Moodle және толық профиль рұқсатын да сұрайды; бұл ботқа олар керек емес.

## Жауап өрістері

- Токен: `access_token`, `token_type`, `expires_in`, `scope`.
- Барлық дерек: `source` (`live_sdu` болуы міндетті), `fetched_at`.
- Профиль: `student_id` (міндетті), `fullname`, `email`.
- Кесте, `schedule[]`: `course_code`, `course_name`, `lesson_type`, `start_time`, `end_time`, `building`, `room`, `teacher`, `is_online`, күні `day_of_week` **немесе** `weekday`. Клиенттер күн өрісінің атауында келіспейді, сондықтан екеуі де оқылады. Күні танылмаған сабақ жасырылмайды, бөлек топта шығады.
- Транскрипт, `courses[]`: `semester`, `course_code`, `course_name`, `credits`, `letter_grade`, `grade_percent`, `grade`.

Қателер: 401 — қайта байланыстыру, 403 — рұқсат жоқ, 409 — провайдерге қайта кіру, 429 — күту, қалғаны — қызмет қолжетімсіз.

## Қауіпсіздік

- `state` пен растау коды бір рет қолданылады, 10 минут жарамды, D1-де тек хэші сақталады.
- Браузерден кейін бот аккаунт иесін көрсетіп, сол Telegram пайдаланушысынан растау сұрайды. Сілтемені басқа адам ашса, рұқсат қайтарылып алынады.
- Токен AES-256-GCM арқылы шифрланады және Telegram ID-ге байланады: басқа жолға көшірілген токен ашылмайды. Кілт — `SDU_PLATFORM_TOKEN_KEY`.
- Профиль, кесте және транскрипт D1-ге сақталмайды, әр сұрауда қайта оқылады. Бірақ көрсетілген хабарламалар Telegram чатында қалады.
- Қайтарып алу сәтсіз болса, токен шифрланған күйде кезекте қалып, сағат сайын қайталанады.

## Жергілікті іске қосу

`.dev.vars` (git-ке кірмейді):

```
BOT_TOKEN=<бөлек тест ботының токені>
WEBHOOK_SECRET=<кез келген жол>
SDU_PLATFORM_ENABLED=true
SDU_PLATFORM_URL=http://127.0.0.1:8790
SDU_PLATFORM_CLIENT_ID=local-bot
SDU_PLATFORM_TOKEN_KEY=<openssl rand -base64 32 нәтижесі>
```

Mock-провайдер: `node dev/mock-sdu.mjs`. Ондағы студенттер ойдан шығарылған. Жергілікті провайдер тек боттың өзі де осы компьютерде тұрғанда қабылданады.

## Production-да қосу реті

1. Домен иесі доменді қалпына келтіреді. Discovery мен нұсқаулық жалпыға ашық HTTPS арқылы ашылып, осы құжаттағы контрактімен салыстырылады.
2. SDU Kenes үшін бөлек клиент тіркеледі, callback: `https://<worker домені>/oauth/sdu/callback`. Басқа жобаның `client_id` мәні қолданылмайды.
3. `0002_sdu_platform.sql` миграциясы қолданылады.
4. `SDU_PLATFORM_TOKEN_KEY` `wrangler secret put` арқылы, `SDU_PLATFORM_URL` мен `SDU_PLATFORM_CLIENT_ID` Worker мәндері ретінде қосылады.
5. Соңында ғана `SDU_PLATFORM_ENABLED=true`.

Осы мәндердің бірі жоқ болса немесе мекенжай жалпыға ашық HTTPS болмаса, байланыстыру өшірулі.
