import { DatabaseSync } from "node:sqlite"
import test from "node:test"
import assert from "node:assert/strict"
import { GrammyError } from "grammy"
import worker,{handle} from "./worker.ts"
import { render } from "./screens.ts"
import { texts } from "./locales.ts"

const langs=["kk","ru","en"]
const labels=["🇰🇿 Қазақша","🇷🇺 Русский","🇬🇧 English"]
const off={kk:"🔴 Байланыстырылмаған",ru:"🔴 Не подключён",en:"🔴 Not connected"}
const checked=lang=>labels.map((label,i)=>langs[i]===lang?"✅ "+label:label)
const rows=options=>options.reply_markup.inline_keyboard
const names=options=>rows(options).map(row=>row.map(b=>b.text))
const failure=description=>new GrammyError("failed",{ok:false,error_code:400,description},"editMessageText",{})

// Runs updates against real SQLite and records every Telegram API call.
function setup(user={}){
 const sql=new DatabaseSync(":memory:")
 const db={prepare(q){
  const wrap=args=>({run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}}),first:async k=>sql.prepare(q).get(...args)?.[k]??null})
  return {...wrap([]),bind:(...args)=>wrap(args)}
 }}
 const from={id:1,is_bot:false,first_name:"Ali",...user}
 const calls=[], errors={}
 let screen
 const record=name=>async(...args)=>{
  calls.push([name,...args])
  if(errors[name]) throw errors[name]
  if(name==="sendMessage") screen=args[2]
  if(name==="editMessageText") screen=args[3]
 }
 const api=Object.fromEntries(["sendMessage","editMessageText","answerCallbackQuery","setMyCommands"].map(n=>[n,record(n)]))
 const run=async update=>{ calls.length=0; await handle(update,db,api); return [...calls] }
 const chat={id:1,type:"private"}
 return {
  sql, db, api, errors, from,
  send:(text,c=chat)=>run({message:{from,chat:c,text,message_id:5}}),
  click:(data,c=chat)=>run({callback_query:{id:"q",from,data,message:{chat:c,message_id:9,reply_markup:screen?.reply_markup}}}),
  press(label){
   const button=rows(screen).flat().find(b=>b.text===label)
   assert.ok(button,`no button ${label}`)
   return this.click(button.callback_data)
  },
  saved:()=>sql.prepare("select lang from users where id=1").get()?.lang
 }
}
const text=call=>call[0]==="sendMessage"?call[2]:call[3]
const only=(calls,name)=>calls.filter(c=>c[0]===name)

const welcome={
 kk:`Сәлем, Ali! 👋

Мен — <b>SDU Kenes</b>, сенің университеттегі жеке көмекшіңмін.

Менің мақсатым — оқу барысындағы күнделікті жұмыстарыңды жеңілдетіп, уақытыңды үнемдеуге көмектесу.

Қалай көмектесе аламын?`,
 ru:`Привет, Ali! 👋

Я — <b>SDU Kenes</b>, твой личный помощник в университете.

Моя цель — облегчить твои повседневные учебные задачи и помочь тебе сэкономить время.

Чем могу помочь?`,
 en:`Hi, Ali! 👋

I'm <b>SDU Kenes</b>, your personal university assistant.

My goal is to make your daily academic tasks easier and help you save time.

How can I help you?`
}
const screens={
 "/connect":{
  kk:[`🔗 <b>Аккаунттарды байланыстыру</b>\n\nБайланыстырғың келетін платформаны таңда.\n\n🎓 MySDU — ${off.kk}\n\n📚 Moodle — ${off.kk}`,
   [["🎓 MySDU","📚 Moodle"],["⬅️ Артқа","⚙️ Баптаулар"]]],
  ru:[`🔗 <b>Подключение аккаунтов</b>\n\nВыбери платформу, которую хочешь подключить.\n\n🎓 MySDU — ${off.ru}\n\n📚 Moodle — ${off.ru}`,
   [["🎓 MySDU","📚 Moodle"],["⬅️ Назад","⚙️ Настройки"]]],
  en:[`🔗 <b>Connect accounts</b>\n\nChoose the platform you want to connect.\n\n🎓 MySDU — ${off.en}\n\n📚 Moodle — ${off.en}`,
   [["🎓 MySDU","📚 Moodle"],["⬅️ Back","⚙️ Settings"]]]
 },
 "/profile":{
  kk:[`👤 <b>Менің профилім</b>\n\nАты-жөні: Ali\nТіл: 🇰🇿 Қазақша\n\n🎓 MySDU — ${off.kk}\n📚 Moodle — ${off.kk}`,
   [["🔗 Аккаунттарды байланыстыру"],["🌐 Тілді өзгерту"],["⬅️ Артқа"]]],
  ru:[`👤 <b>Мой профиль</b>\n\nИмя: Ali\nЯзык: 🇷🇺 Русский\n\n🎓 MySDU — ${off.ru}\n📚 Moodle — ${off.ru}`,
   [["🔗 Подключить аккаунты"],["🌐 Изменить язык"],["⬅️ Назад"]]],
  en:[`👤 <b>My profile</b>\n\nName: Ali\nLanguage: 🇬🇧 English\n\n🎓 MySDU — ${off.en}\n📚 Moodle — ${off.en}`,
   [["🔗 Connect accounts"],["🌐 Change language"],["⬅️ Back"]]]
 },
 "/language":{
  kk:["🌐 <b>Тілді таңдаңыз</b>",[checked("kk"),["⬅️ Артқа"]]],
  ru:["🌐 <b>Выберите язык</b>",[checked("ru"),["⬅️ Назад"]]],
  en:["🌐 <b>Choose your language</b>",[checked("en"),["⬅️ Back"]]]
 },
 "/help":{
  kk:["❓ <b>Көмек</b>\n\nSDU Kenes ботындағы қолжетімді командалар:\n\n/start — Ботты іске қосу\n/connect — Аккаунттарды байланыстыру\n/profile — Менің профилім\n/language — Тілді өзгерту\n/help — Көмек",[["⬅️ Артқа"]]],
  ru:["❓ <b>Помощь</b>\n\nДоступные команды бота SDU Kenes:\n\n/start — Запустить бота\n/connect — Подключить аккаунты\n/profile — Мой профиль\n/language — Изменить язык\n/help — Помощь",[["⬅️ Назад"]]],
  en:["❓ <b>Help</b>\n\nAvailable SDU Kenes bot commands:\n\n/start — Start the bot\n/connect — Connect accounts\n/profile — My profile\n/language — Change language\n/help — Help",[["⬅️ Back"]]]
 }
}

for(const lang of langs){
 test(`all command screens: ${lang}`,async()=>{
  const bot=setup()
  await bot.click("lang:"+lang)
  const [start]=only(await bot.send("/start"),"sendMessage")
  assert.equal(text(start),welcome[lang])
  assert.equal(start[3].parse_mode,"HTML")
  assert.deepEqual(names(start[3]),[checked(lang)])
  assert.deepEqual(rows(start[3])[0].map(b=>b.callback_data),["lang:kk","lang:ru","lang:en"])
  for(const [command,expected] of Object.entries(screens)){
   const calls=await bot.send(command)
   assert.equal(calls.length,1) // One reply and no menu update.
   assert.equal(text(calls[0]),expected[lang][0])
   assert.equal(calls[0][3].parse_mode,"HTML")
   assert.deepEqual(names(calls[0][3]),expected[lang][1])
  }
 })

 test(`command menu: ${lang}`,async()=>{
  const bot=setup({language_code:"de"})
  await bot.click("lang:"+lang)
  const [[,commands,options]]=only(await bot.send("/start"),"setMyCommands")
  assert.deepEqual(options,{scope:{type:"chat",chat_id:1}})
  assert.deepEqual(commands.map(c=>`/${c.command} — ${c.description}`),
   screens["/help"][lang][0].split("\n").slice(4))
 })

 test(`account placeholder and settings: ${lang}`,async()=>{
  const bot=setup()
  await bot.click("lang:"+lang)
  await bot.send("/connect")
  for(const account of ["🎓 MySDU","📚 Moodle"])
   assert.deepEqual(await bot.press(account),[["answerCallbackQuery","q",{text:{
    kk:"Бұл мүмкіндік әзірлену үстінде.",ru:"Эта функция находится в разработке.",en:"This feature is under development."
   }[lang],show_alert:true}]])
  const b=texts[lang].buttons
  const [,edit]=await bot.press(b.settings)
  assert.equal(text(edit),{kk:"⚙️ <b>Баптаулар</b>",ru:"⚙️ <b>Настройки</b>",en:"⚙️ <b>Settings</b>"}[lang])
  assert.deepEqual(names(edit[4]),[[b.language],[b.profile],[b.back]])
 })
}

test("commands before /start create a Kazakh user with a menu once",async()=>{
 for(const [command,expected] of Object.entries(screens)){
  const bot=setup({language_code:"ru"})
  const calls=await bot.send(command)
  assert.equal(text(only(calls,"sendMessage")[0]),expected.kk[0])
  assert.equal(only(calls,"setMyCommands").length,1)
  assert.equal(bot.saved(),"kk")
  assert.equal(only(await bot.send(command),"setMyCommands").length,0)
 }
})

test("command parsing",async()=>{
 const bot=setup()
 for(const t of ["/help@sdu_kenes_bot","/HELP","/start payload"])
  assert.equal(only(await bot.send(t),"sendMessage").length,1)
 for(const t of ["/helpme","/help@other_bot","/unknown","help",undefined])
  assert.deepEqual(await bot.send(t),[])
})

test("old welcome messages still switch language in place",async()=>{
 const bot=setup()
 await bot.send("/start")
 for(const lang of ["ru","en","kk"]){
  const calls=await bot.click("lang:"+lang)
  assert.deepEqual(calls[0],["answerCallbackQuery","q"])
  const [edit]=only(calls,"editMessageText")
  assert.equal(edit[2],9)
  assert.equal(text(edit),welcome[lang])
  assert.deepEqual(names(edit[4]),[checked(lang)])
  assert.equal(only(calls,"setMyCommands")[0][1][4].description,texts[lang].commands.help)
  assert.equal(only(calls,"sendMessage").length,0)
  assert.equal(bot.saved(),lang)
 }
 assert.deepEqual(await bot.click("lang:kk"),[["answerCallbackQuery","q"]])
})

test("language screen stays open and later screens use the new language",async()=>{
 const bot=setup()
 await bot.send("/profile")
 await bot.press("🌐 Тілді өзгерту")
 const [edit]=only(await bot.press("🇷🇺 Русский"),"editMessageText")
 assert.equal(text(edit),"🌐 <b>Выберите язык</b>")
 assert.deepEqual(names(edit[4]),[checked("ru"),["⬅️ Назад"]])
 assert.deepEqual(await bot.press("✅ 🇷🇺 Русский"),[["answerCallbackQuery","q"]])
 assert.equal(text((await bot.press("⬅️ Назад"))[1]),screens["/profile"].ru[0])
 assert.equal(text((await bot.press("⬅️ Назад"))[1]),welcome.ru)
 assert.equal(text((await bot.send("/help"))[0]),screens["/help"].ru[0])
})

test("back returns to the previous screen and paths stay bounded",async()=>{
 for(const command of Object.keys(screens)){
  const bot=setup()
  await bot.send(command)
  const calls=await bot.press("⬅️ Артқа")
  assert.deepEqual(calls.map(c=>c[0]),["answerCallbackQuery","editMessageText"])
  assert.equal(text(calls[1]),welcome.kk)
 }
 const bot=setup(), b=texts.kk.buttons
 await bot.send("/connect")
 for(const label of [b.settings,b.profile,b.language]) await bot.press(label)
 for(const expected of [screens["/profile"].kk[0],"⚙️ <b>Баптаулар</b>",screens["/connect"].kk[0],welcome.kk])
  assert.equal(text((await bot.press(b.back))[1]),expected)
 // Going around in circles must not grow callback_data beyond Telegram's 64 bytes.
 await bot.send("/connect")
 for(let i=0;i<5;i++) for(const label of [b.settings,b.profile,b.connect]){
  const [,edit]=await bot.press(label)
  assert.ok(rows(edit[4]).flat().every(x=>Buffer.byteLength(x.callback_data)<=64&&/^(go:w[cplsh]{0,5}|connect:\w+)$/.test(x.callback_data)))
 }
 assert.equal(text((await bot.press(b.back))[1]),welcome.kk)
})

test("names are optional, escaped and never treated as patterns",()=>{
 const profile=user=>render("wp","en",user).text.split("\n")[2]
 assert.equal(profile({first_name:"Ali"}),"Name: Ali")
 assert.equal(profile({first_name:"Ali",last_name:"Bek"}),"Name: Ali Bek")
 assert.equal(profile({first_name:"<&>$&",last_name:"{language}"}),"Name: &lt;&amp;&gt;$&amp; {language}")
 assert.ok(render("w","en",{first_name:"<&>$&"}).text.startsWith("Hi, &lt;&amp;&gt;$&amp;!"))
})

test("profile does not expose the Telegram ID",async()=>{
 const bot=setup({username:"secret_username"})
 const [call]=await bot.send("/profile")
 assert.doesNotMatch(text(call),/\d|secret_username/)
})

test("invalid callbacks are acknowledged and change nothing",async()=>{
 const bot=setup()
 await bot.send("/start")
 for(const data of ["lang:xx","lang:ru:x","go:","go:c","go:wx","go:wcplshc","connect:other","junk",undefined])
  assert.deepEqual(await bot.click(data),[["answerCallbackQuery","q"]])
 assert.equal(bot.saved(),"kk")
})

test("only private chats are processed",async()=>{
 const bot=setup(), group={id:-5,type:"group"}
 assert.deepEqual(await bot.send("/start",group),[])
 for(const data of ["lang:ru","go:wc","connect:mysdu"])
  assert.deepEqual(await bot.click(data,group),[["answerCallbackQuery","q"]])
})

test("Telegram errors",async()=>{
 const bot=setup()
 await bot.send("/start")
 bot.errors.answerCallbackQuery=failure("Bad Request: query is too old")
 bot.errors.setMyCommands=failure("Too Many Requests")
 for(const reason of ["message is not modified: same","message to edit not found","message can't be edited"]){
  bot.errors.editMessageText=failure("Bad Request: "+reason)
  await bot.click("go:wc")
 }
 await bot.click("connect:mysdu")
 await bot.click("lang:ru")
 assert.equal(bot.saved(),"ru")
 bot.errors.editMessageText=failure("Internal Server Error")
 await assert.rejects(bot.click("go:wc")) // Unexpected errors let Telegram retry.
})

test("existing users and the current table are preserved",async()=>{
 const bot=setup()
 bot.sql.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, lang TEXT NOT NULL CHECK(lang IN ('kk','ru','en'))); INSERT INTO users VALUES (1,'en'),(2,'ru')")
 for(const command of ["/start",...Object.keys(screens)]) await bot.send(command)
 await bot.press("⬅️ Back")
 assert.deepEqual(bot.sql.prepare("select * from users order by id").all().map(r=>({...r})),[{id:1,lang:"en"},{id:2,lang:"ru"}])
})

test("webhook route and secret",async()=>{
 const env={BOT_TOKEN:"test",WEBHOOK_SECRET:"secret"}
 const post=(path,secret,e=env)=>worker.fetch(new Request("https://example.org"+path,{method:"POST",body:'{"update_id":1}',headers:secret?{"X-Telegram-Bot-Api-Secret-Token":secret}:{}}),e)
 assert.equal((await post("/telegram")).status,403)
 assert.equal((await post("/telegram","wrong")).status,403)
 assert.equal((await post("/telegram","secret",{BOT_TOKEN:"test"})).status,403)
 assert.equal((await post("/other","secret")).status,404)
 assert.equal((await post("/telegram","secret")).status,200)
})
