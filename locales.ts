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
  comingSoon: string
  commands: Record<Command, string>
  buttons: Record<"connect" | "profile" | "language" | "settings" | "back" | "signIn" | "disconnect", string>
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
2. Рұқсат беруге келісім бер.
3. Telegram ашылғанда «Start» батырмасын бас.

Сілтеме 10 минут жарамды. Бот құпиясөзіңді сұрамайды және көрмейді. Сілтемені ешкімге жіберме.`,
    connectDone: "✅ {account} аккаунты байланыстырылды.",
    connectFailed: "Аккаунт байланыстырылмады. Ботта /connect командасын ашып, қайталап көр.",
    comingSoon: "Бұл мүмкіндік әзірлену үстінде.",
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
2. Подтверди доступ.
3. Когда откроется Telegram, нажми «Start».

Ссылка действует 10 минут. Бот не спрашивает и не видит твой пароль. Никому не пересылай ссылку.`,
    connectDone: "✅ Аккаунт {account} подключён.",
    connectFailed: "Аккаунт не подключён. Открой в боте команду /connect и попробуй ещё раз.",
    comingSoon: "Эта функция находится в разработке.",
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
2. Approve access.
3. When Telegram opens, press "Start".

The link works for 10 minutes. The bot never asks for or sees your password. Do not forward the link.`,
    connectDone: "✅ Your {account} account is connected.",
    connectFailed: "The account was not connected. Open /connect in the bot and try again.",
    comingSoon: "This feature is under development.",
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
      signIn: "🔐 Sign in to Moodle",
      disconnect: "❌ Disconnect {account}"
    }
  }
}
