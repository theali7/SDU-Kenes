export type Lang = "kk" | "ru" | "en"
export const commandNames = ["start", "connect", "profile", "language", "help"] as const
export type Command = typeof commandNames[number]
export type Provider = "mysdu" | "moodle"

type SduTexts = {
  connect: string
  // {provider} is the address that the student is about to open.
  consent: string
  openProvider: string
  confirm: string
  yes: string
  no: string
  done: string
  cancelled: string
  declined: string
  expired: string
  permission: string
  unavailable: string
  dataUnavailable: string
  reconnect: string
  signIn: string
  wait: string
  loading: string
  empty: string
  buttons: Record<"profile" | "schedule" | "transcript", string>
  fields: Record<"name" | "id" | "email" | "room" | "online" | "semester" | "credits" | "otherDay" | "other", string>
  days: string[]
}

type CalendarTexts = {
  title: string
  // The button names are the ones Moodle shows; SDU Moodle is in English.
  howTo: string
  none: string
  importedAt: string
  exportedAt: string
  refresh: string
  privateLink: string
  privateLinkDelete: string
  results: Record<"imported" | "same" | "older" | "invalid" | "failed", string>
  buttons: Record<"open" | "export" | "delete", string>
  months: string[]
}

type Texts = {
  label: string
  welcome: string
  connect: string
  profile: string
  language: string
  settings: string
  help: string
  notConnected: string
  connected: string
  signIn: string
  connectDone: string
  connectFailed: string
  account: string
  linkUnavailable: Record<Provider, string>
  sdu: SduTexts
  calendar: CalendarTexts
  commands: Record<Command, string>
  buttons: Record<"connect" | "profile" | "language" | "settings" | "back" | "openPortal" | "linkAccount" | "signIn" | "disconnect", string>
}

// The key order defines the order of the language buttons.
export const texts: Record<Lang, Texts> = {
  kk: {
    label: "🇰🇿 Қазақша",
    welcome: `Сәлем, {name}! 👋

Мен — <b>SDU Kenes</b>, сенің университеттегі жеке көмекшіңмін.

Менің мақсатым — оқу барысындағы күнделікті жұмыстарыңды жеңілдетіп, уақытыңды үнемдеуге көмектесу.

Қалай көмектесе аламын?`,
    connect: `🔗 <b>Аккаунттарды байланыстыру</b>

Байланыстырғың келетін платформаны таңда.`,
    profile: `👤 <b>Менің профилім</b>

Аты-жөні: {name}
Тіл: {language}`,
    language: `🌐 <b>Тілді таңдаңыз</b>`,
    settings: `⚙️ <b>Баптаулар</b>`,
    help: `❓ <b>Көмек</b>

SDU Kenes ботындағы қолжетімді командалар:`,
    notConnected: "Байланыстырылмаған",
    connected: "Байланыстырылды",
    signIn: `📚 <b>Moodle аккаунтын байланыстыру</b>

1. Төмендегі батырманы басып, Moodle-дың ресми бетінде кір.
2. Moodle рұқсат сұраса, келісім бер.
3. Telegram ашылғанда «Start» батырмасын бас.

Сілтеме 10 минут жарамды. Бот құпиясөзіңді сұрамайды және көрмейді. Сілтемені ешкімге жіберме.`,
    connectDone: "✅ {account} аккаунты байланыстырылды.",
    connectFailed: "Аккаунт байланыстырылмады. Ботта /connect командасын ашып, қайталап көр.",
    account: `{title}

Күйі: {status}

«Порталды ашу» тек ресми сайтты ашады, аккаунтты байланыстырмайды.`,
    linkUnavailable: {
      mysdu: "SDU аккаунтын қазір байланыстыру мүмкін емес. Кейін қайталап көріңіз.",
      moodle: `📚 <b>Moodle аккаунтын әзірге байланыстыру мүмкін емес</b>

Ол үшін SDU-дың Moodle әкімшісі SDU Kenes ботын Moodle жүйесінде тіркеуі керек.

Порталдың өзін қазір аша аласың.`
    },
    sdu: {
      consent: `<b>SDU аккаунтын байланыстыру</b>

Сіз SDU Platform сайтына өтесіз: {provider}
Бұл — тәуелсіз қызмет, SDU University-дің ресми жүйесі емес. SDU құпиясөзін сол сайт сұрайды, бот оны көрмейді.

Рұқсат берсеңіз, бот мыналарды көре алады:
• профиль: аты-жөні, студент нөмірі, email;
• сабақ кестесі;
• транскрипт: пәндер мен бағалар.

Сұраған деректеріңіз осы чатта көрсетіледі. Сілтеме 10 минут жарамды, оны ешкімге жібермеңіз.`,
      connect: "SDU аккаунтын байланыстыру",
      openProvider: "SDU Platform сайтын ашу",
      confirm: "Мына аккаунтты байланыстырасыз ба?\n\n{name}\nСтудент нөмірі: {id}",
      yes: "Иә, байланыстыру",
      no: "Жоқ",
      done: "SDU аккаунты байланыстырылды.",
      cancelled: "SDU аккаунты байланыстырылмады.",
      declined: "Рұқсат берілмеді. SDU аккаунты байланыстырылмады.",
      expired: "Сілтеменің мерзімі өтті немесе ол бұрын қолданылған. Ботта /connect командасын ашып, қайта бастаңыз.",
      permission: "Бұл дерекке рұқсат берілмеген. SDU аккаунтын ажыратып, қайта байланыстырыңыз да, рұқсат беріңіз.",
      unavailable: "SDU аккаунтын қазір байланыстыру мүмкін емес. Кейін қайталап көріңіз.",
      reconnect: "SDU-ға қосылу мерзімі аяқталды. Аккаунтты қайта байланыстырыңыз.",
      signIn: "SDU Platform қайта кіруді сұрап тұр. Аккаунтты ажыратып, қайта байланыстырыңыз.",
      wait: "Сұрау тым көп. Бірнеше минуттан кейін қайталап көріңіз.",
      loading: "Деректер жүктеліп жатыр. Бұл бір минутқа дейін созылуы мүмкін.",
      empty: "Әзірге дерек жоқ.",
      dataUnavailable: "SDU деректерін қазір ашу мүмкін емес. Кейін қайталап көріңіз.",
      buttons: { profile: "Профиль", schedule: "Кесте", transcript: "Транскрипт" },
      fields: {
        name: "Аты-жөні",
        id: "Студент нөмірі",
        email: "Email",
        room: "Аудитория",
        online: "Онлайн",
        semester: "{n}-семестр",
        credits: "кредит",
        otherDay: "Күні көрсетілмеген",
        other: "Семестрі көрсетілмеген"
      },
      days: ["Дүйсенбі", "Сейсенбі", "Сәрсенбі", "Бейсенбі", "Жұма", "Сенбі", "Жексенбі"]
    },
    calendar: {
      title: "Moodle дедлайндары",
      howTo: `Дедлайндарды көру үшін Moodle күнтізбесін файл ретінде жіберіңіз:

1. «Moodle күнтізбесін ашу» батырмасын басып, Moodle-ға кіріңіз.
2. «All events» және «Recent and next 60 days» дегенді таңдаңыз.
3. «Export» батырмасын басыңыз.
4. Жүктелген .ics файлын осы чатқа жіберіңіз.

«Get calendar URL» сілтемесін жібермеңіз: ол күнтізбеңізді құпиясөзсіз ашады.`,
      none: "Алдағы дедлайн жоқ.",
      importedAt: "Күнтізбе импорты: {time}",
      exportedAt: "Файл Moodle-дан алынған: {time}",
      refresh: "Уақыт Қазақстан бойынша. Тізім өздігінен жаңармайды. Жаңарту үшін жаңа файл жіберіңіз.",
      privateLink: "Бұл сілтеме күнтізбеңізді құпиясөзсіз ашады, сондықтан хабарламаңызды өшірдім. Оның орнына .ics файлын жіберіңіз.",
      privateLinkDelete: "Бұл сілтеме күнтізбеңізді құпиясөзсіз ашады. Хабарламаны өшіріп, оның орнына .ics файлын жіберіңіз.",
      results: {
        imported: "Күнтізбе импортталды.",
        same: "Бұл файл бұрын импортталған. Ештеңе өзгерген жоқ.",
        older: "Бұл файл қазіргі импорттан ескі. Тізім өзгерген жоқ.",
        invalid: "Бұл файл Moodle күнтізбесіне ұқсамайды. Moodle-дан алынған .ics файлын жіберіңіз.",
        failed: "Файлды ашу мүмкін болмады. Қайта жіберіп көріңіз."
      },
      buttons: { open: "Дедлайндар", export: "Moodle күнтізбесін ашу", delete: "Импортты өшіру" },
      months: ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"]
    },
    commands: {
      start: "Ботты іске қосу",
      connect: "Аккаунттарды байланыстыру",
      profile: "Менің профилім",
      language: "Тілді өзгерту",
      help: "Көмек"
    },
    buttons: {
      connect: "🔗 Аккаунттарды байланыстыру",
      profile: "👤 Менің профилім",
      language: "🌐 Тілді өзгерту",
      settings: "⚙️ Баптаулар",
      back: "⬅️ Артқа",
      openPortal: "🌐 Порталды ашу",
      linkAccount: "🔗 Аккаунтты байланыстыру",
      signIn: "🔐 Moodle-ге кіру",
      disconnect: "❌ {account} ажырату"
    }
  },
  ru: {
    label: "🇷🇺 Русский",
    welcome: `Привет, {name}! 👋

Я — <b>SDU Kenes</b>, твой личный помощник в университете.

Моя цель — облегчить твои повседневные учебные задачи и помочь тебе сэкономить время.

Чем могу помочь?`,
    connect: `🔗 <b>Подключение аккаунтов</b>

Выбери платформу, которую хочешь подключить.`,
    profile: `👤 <b>Мой профиль</b>

Имя: {name}
Язык: {language}`,
    language: `🌐 <b>Выберите язык</b>`,
    settings: `⚙️ <b>Настройки</b>`,
    help: `❓ <b>Помощь</b>

Доступные команды бота SDU Kenes:`,
    notConnected: "Не подключён",
    connected: "Подключён",
    signIn: `📚 <b>Подключение аккаунта Moodle</b>

1. Нажми кнопку ниже и войди на официальной странице Moodle.
2. Если Moodle попросит разрешение, подтверди его.
3. Когда откроется Telegram, нажми «Start».

Ссылка действует 10 минут. Бот не спрашивает и не видит твой пароль. Никому не пересылай ссылку.`,
    connectDone: "✅ Аккаунт {account} подключён.",
    connectFailed: "Аккаунт не подключён. Открой в боте команду /connect и попробуй ещё раз.",
    account: `{title}

Статус: {status}

«Открыть портал» только открывает официальный сайт и не подключает аккаунт.`,
    linkUnavailable: {
      mysdu: "Сейчас подключить аккаунт SDU нельзя. Попробуйте позже.",
      moodle: `📚 <b>Аккаунт Moodle пока нельзя подключить</b>

Для этого администратор Moodle в SDU должен зарегистрировать бота SDU Kenes в Moodle.

Сам портал можно открыть уже сейчас.`
    },
    sdu: {
      consent: `<b>Подключение аккаунта SDU</b>

Вы перейдёте на сайт SDU Platform: {provider}
Это независимый сервис, а не официальная система SDU University. Пароль SDU запросит этот сайт, бот его не увидит.

Если вы разрешите доступ, бот сможет видеть:
• профиль: имя, номер студента, email;
• расписание занятий;
• транскрипт: предметы и оценки.

Данные, которые вы запросите, появятся в этом чате. Ссылка действует 10 минут, никому её не отправляйте.`,
      connect: "Подключить аккаунт SDU",
      openProvider: "Открыть SDU Platform",
      confirm: "Подключить этот аккаунт?\n\n{name}\nНомер студента: {id}",
      yes: "Да, подключить",
      no: "Нет",
      done: "Аккаунт SDU подключён.",
      cancelled: "Аккаунт SDU не подключён.",
      declined: "Доступ не разрешён. Аккаунт SDU не подключён.",
      expired: "Срок действия ссылки истёк, или она уже использована. Откройте в боте /connect и начните заново.",
      permission: "Нет разрешения на эти данные. Отключите аккаунт SDU, подключите его снова и разрешите доступ.",
      unavailable: "Сейчас подключить аккаунт SDU нельзя. Попробуйте позже.",
      reconnect: "Срок подключения к SDU истёк. Подключите аккаунт снова.",
      signIn: "SDU Platform просит войти заново. Отключите аккаунт и подключите его снова.",
      wait: "Слишком много запросов. Попробуйте через несколько минут.",
      loading: "Загружаем данные. Это может занять до минуты.",
      empty: "Данных пока нет.",
      dataUnavailable: "Сейчас открыть данные SDU нельзя. Попробуйте позже.",
      buttons: { profile: "Профиль", schedule: "Расписание", transcript: "Транскрипт" },
      fields: {
        name: "Имя",
        id: "Номер студента",
        email: "Email",
        room: "Аудитория",
        online: "Онлайн",
        semester: "Семестр {n}",
        credits: "кредитов",
        otherDay: "День не указан",
        other: "Семестр не указан"
      },
      days: ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"]
    },
    calendar: {
      title: "Дедлайны Moodle",
      howTo: `Чтобы увидеть дедлайны, отправьте календарь Moodle файлом:

1. Нажмите «Открыть календарь Moodle» и войдите в Moodle.
2. Выберите «All events» и «Recent and next 60 days».
3. Нажмите «Export».
4. Отправьте скачанный файл .ics в этот чат.

Не отправляйте ссылку «Get calendar URL»: она открывает ваш календарь без пароля.`,
      none: "Предстоящих дедлайнов нет.",
      importedAt: "Импорт календаря: {time}",
      exportedAt: "Файл выгружен из Moodle: {time}",
      refresh: "Время казахстанское. Список не обновляется сам. Чтобы обновить его, отправьте новый файл.",
      privateLink: "Эта ссылка открывает ваш календарь без пароля, поэтому я удалил сообщение. Отправьте вместо неё файл .ics.",
      privateLinkDelete: "Эта ссылка открывает ваш календарь без пароля. Удалите сообщение и отправьте вместо неё файл .ics.",
      results: {
        imported: "Календарь импортирован.",
        same: "Этот файл уже импортирован. Ничего не изменилось.",
        older: "Этот файл старше текущего импорта. Список не изменён.",
        invalid: "Это не похоже на календарь Moodle. Отправьте файл .ics, скачанный из Moodle.",
        failed: "Не удалось открыть файл. Отправьте его ещё раз."
      },
      buttons: { open: "Дедлайны", export: "Открыть календарь Moodle", delete: "Удалить импорт" },
      months: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"]
    },
    commands: {
      start: "Запустить бота",
      connect: "Подключить аккаунты",
      profile: "Мой профиль",
      language: "Изменить язык",
      help: "Помощь"
    },
    buttons: {
      connect: "🔗 Подключить аккаунты",
      profile: "👤 Мой профиль",
      language: "🌐 Изменить язык",
      settings: "⚙️ Настройки",
      back: "⬅️ Назад",
      openPortal: "🌐 Открыть портал",
      linkAccount: "🔗 Подключить аккаунт",
      signIn: "🔐 Войти в Moodle",
      disconnect: "❌ Отключить {account}"
    }
  },
  en: {
    label: "🇬🇧 English",
    welcome: `Hi, {name}! 👋

I'm <b>SDU Kenes</b>, your personal university assistant.

My goal is to make your daily academic tasks easier and help you save time.

How can I help you?`,
    connect: `🔗 <b>Connect accounts</b>

Choose the platform you want to connect.`,
    profile: `👤 <b>My profile</b>

Name: {name}
Language: {language}`,
    language: `🌐 <b>Choose your language</b>`,
    settings: `⚙️ <b>Settings</b>`,
    help: `❓ <b>Help</b>

Available SDU Kenes bot commands:`,
    notConnected: "Not connected",
    connected: "Connected",
    signIn: `📚 <b>Connect your Moodle account</b>

1. Press the button below and sign in on the official Moodle page.
2. If Moodle asks for permission, approve it.
3. When Telegram opens, press "Start".

The link works for 10 minutes. The bot never asks for or sees your password. Do not forward the link.`,
    connectDone: "✅ Your {account} account is connected.",
    connectFailed: "The account was not connected. Open /connect in the bot and try again.",
    account: `{title}

Status: {status}

"Open portal" only opens the official site. It does not link your account.`,
    linkUnavailable: {
      mysdu: "Your SDU account cannot be connected right now. Please try again later.",
      moodle: `📚 <b>Moodle accounts cannot be linked yet</b>

The SDU Moodle administrator must first register the SDU Kenes bot in Moodle.

You can already open the portal itself.`
    },
    sdu: {
      consent: `<b>Connect SDU</b>

You are about to open SDU Platform: {provider}
It is an independent service, not an official SDU University system. That site asks for your SDU password. The bot never sees it.

If you approve, the bot can see:
• your profile: name, student number, email;
• your class schedule;
• your transcript: courses and grades.

The data you ask for appears in this chat. The link works for 10 minutes. Do not share it.`,
      connect: "Connect SDU",
      openProvider: "Open SDU Platform",
      confirm: "Connect this account?\n\n{name}\nStudent number: {id}",
      yes: "Yes, connect",
      no: "No",
      done: "Your SDU account is connected.",
      cancelled: "Your SDU account was not connected.",
      declined: "Access was not approved. Your SDU account was not connected.",
      expired: "This link has expired or was already used. Open /connect in the bot and start again.",
      permission: "You have not allowed access to this data. Disconnect SDU, connect it again and approve access.",
      unavailable: "Your SDU account cannot be connected right now. Please try again later.",
      reconnect: "Your SDU connection has expired. Please connect your account again.",
      signIn: "SDU Platform needs you to sign in again. Disconnect your account and connect it again.",
      wait: "Too many requests. Please try again in a few minutes.",
      loading: "Loading your data. This can take up to a minute.",
      empty: "There is no data yet.",
      dataUnavailable: "Your SDU data is not available right now. Please try again later.",
      buttons: { profile: "Profile", schedule: "Schedule", transcript: "Transcript" },
      fields: {
        name: "Name",
        id: "Student number",
        email: "Email",
        room: "Room",
        online: "Online",
        semester: "Semester {n}",
        credits: "credits",
        otherDay: "Day not given",
        other: "Semester not given"
      },
      days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    },
    calendar: {
      title: "Moodle deadlines",
      howTo: `To see your deadlines, send your Moodle calendar as a file:

1. Press "Open Moodle calendar" and sign in to Moodle.
2. Choose "All events" and "Recent and next 60 days".
3. Press "Export".
4. Send the downloaded .ics file to this chat.

Do not send the "Get calendar URL" link. It opens your calendar without a password.`,
      none: "No upcoming deadlines.",
      importedAt: "Calendar import: {time}",
      exportedAt: "File exported from Moodle: {time}",
      refresh: "Times are in Kazakhstan time. This list does not update itself. To refresh it, send a new file.",
      privateLink: "That link opens your calendar without a password, so I deleted your message. Send the .ics file instead.",
      privateLinkDelete: "That link opens your calendar without a password. Delete your message and send the .ics file instead.",
      results: {
        imported: "Calendar imported.",
        same: "This file was already imported. Nothing changed.",
        older: "This file is older than your current import. The list was not changed.",
        invalid: "This does not look like a Moodle calendar. Send the .ics file you exported from Moodle.",
        failed: "The file could not be opened. Please send it again."
      },
      buttons: { open: "Deadlines", export: "Open Moodle calendar", delete: "Delete import" },
      months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    },
    commands: {
      start: "Start the bot",
      connect: "Connect accounts",
      profile: "My profile",
      language: "Change language",
      help: "Help"
    },
    buttons: {
      connect: "🔗 Connect accounts",
      profile: "👤 My profile",
      language: "🌐 Change language",
      settings: "⚙️ Settings",
      back: "⬅️ Back",
      openPortal: "🌐 Open portal",
      linkAccount: "🔗 Link account",
      signIn: "🔐 Sign in to Moodle",
      disconnect: "❌ Disconnect {account}"
    }
  }
}
