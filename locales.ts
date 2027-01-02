export type Lang = "kk" | "ru" | "en"
export const commandNames = ["start", "connect", "profile", "language", "help"] as const
export type Command = typeof commandNames[number]
export type Provider = "mysdu" | "moodle"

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
      mysdu: `🎓 <b>MySDU аккаунтын әзірге байланыстыру мүмкін емес</b>

SDU бұл порталға басқа қызметтер арқылы кірудің ресми тәсілін (SSO, OAuth немесе API) жарияламаған. Ол үшін SDU IT бөлімінің рұқсаты мен құжаты керек.

Порталдың өзін қазір аша аласың.`,
      moodle: `📚 <b>Moodle аккаунтын әзірге байланыстыру мүмкін емес</b>

Ол үшін SDU-дың Moodle әкімшісі SDU Kenes ботын Moodle жүйесінде тіркеуі керек.

Порталдың өзін қазір аша аласың.`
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
      mysdu: `🎓 <b>Аккаунт MySDU пока нельзя подключить</b>

SDU не опубликовал официальный способ входа на этот портал через другие сервисы (SSO, OAuth или API). Нужны разрешение и документация от IT-отдела SDU.

Сам портал можно открыть уже сейчас.`,
      moodle: `📚 <b>Аккаунт Moodle пока нельзя подключить</b>

Для этого администратор Moodle в SDU должен зарегистрировать бота SDU Kenes в Moodle.

Сам портал можно открыть уже сейчас.`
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
      mysdu: `🎓 <b>MySDU accounts cannot be linked yet</b>

SDU has not published an official way to sign in to this portal through other services (SSO, OAuth or an API). This needs permission and documentation from the SDU IT department.

You can already open the portal itself.`,
      moodle: `📚 <b>Moodle accounts cannot be linked yet</b>

The SDU Moodle administrator must first register the SDU Kenes bot in Moodle.

You can already open the portal itself.`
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
