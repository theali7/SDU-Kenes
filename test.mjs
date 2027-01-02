import { DatabaseSync } from "node:sqlite"
import { readFileSync } from "node:fs"
import { createSign, generateKeyPairSync } from "node:crypto"
import test from "node:test"
import assert from "node:assert/strict"
import { GrammyError } from "grammy"
import worker,{handle} from "./worker.ts"
import { moodleConfig } from "./connect.ts"
import { render } from "./screens.ts"
import { texts } from "./locales.ts"

const langs=["kk","ru","en"]
const labels=["🇰🇿 Қазақша","🇷🇺 Русский","🇬🇧 English"]
const off={kk:"Байланыстырылмаған",ru:"Не подключён",en:"Not connected"}
const checked=lang=>labels.map((label,i)=>langs[i]===lang?"✅ "+label:label)
const rows=options=>options.reply_markup.inline_keyboard
const names=options=>rows(options).map(row=>row.map(b=>b.text))
const failure=description=>new GrammyError("failed",{ok:false,error_code:400,description},"editMessageText",{})

// Runs updates against real SQLite and records every Telegram API call.
const migration=readFileSync("migrations/0001_accounts.sql","utf8")
function setup(user={},{before="",moodle,migrated=true}={}){
 const sql=new DatabaseSync(":memory:")
 sql.exec(before+(migrated?migration:""))
 const db={prepare(q){
  const wrap=args=>({run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}}),first:async k=>{const row=sql.prepare(q).get(...args);return (k?row?.[k]:row)??null},all:async()=>({results:sql.prepare(q).all(...args)})})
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
 const run=async update=>{ calls.length=0; await handle(update,db,api,moodle); return [...calls] }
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

 test(`portals open without changing the link status: ${lang}`,async()=>{
  const bot=setup(), b=texts[lang].buttons
  await bot.click("lang:"+lang)
  bot.sql.exec("insert into accounts values (1,'moodle','7',0)")
  const before=JSON.stringify(linked(bot))
  for(const [label,url,status,action] of [
   ["🎓 MySDU","https://my.sdu.edu.kz/",off[lang],b.linkAccount],
   ["📚 Moodle","https://moodle.sdu.edu.kz/",texts[lang].connected,b.disconnect.replace("{account}","Moodle")]
  ]){
   await bot.send("/connect")
   const [screen]=only(await bot.press(label),"editMessageText")
   assert.ok(text(screen).includes(label)&&text(screen).includes(status))
   assert.deepEqual(names(screen[4]),[[b.openPortal],[action],[b.back]])
   // A plain link: pressing it sends nothing to the bot.
   assert.deepEqual(rows(screen[4])[0][0],{text:b.openPortal,url})
   assert.ok(text(only(await bot.press(b.back),"editMessageText")[0]).includes("MySDU — "+off[lang]))
  }
  assert.equal(JSON.stringify(linked(bot)),before)
  assert.equal(bot.sql.prepare("select count(*) n from connect_requests").get().n,0)
 })

 test(`linking that SDU has not enabled is explained, and settings: ${lang}`,async()=>{
  const bot=setup(), b=texts[lang].buttons
  await bot.click("lang:"+lang)
  for(const [label,id] of [["🎓 MySDU","mysdu"],["📚 Moodle","moodle"]]){
   await bot.send("/connect")
   await bot.press(label)
   const [screen]=only(await bot.press(b.linkAccount),"editMessageText")
   assert.equal(text(screen),texts[lang].linkUnavailable[id])
   assert.deepEqual(names(screen[4]),[[b.openPortal],[b.back]])
  }
  assert.deepEqual(linked(bot),[])
  await bot.send("/connect")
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
  assert.ok(rows(edit[4]).flat().every(x=>Buffer.byteLength(x.callback_data)<=64&&/^go:w[cplshum]{0,7}$/.test(x.callback_data)))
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
 for(const data of ["lang:xx","lang:ru:x","go:","go:c","go:wx","go:wcplshumc","connect:other","link:moodle","link:other:wc","disconnect:moodle:x","junk",undefined])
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
 const bot=setup({},{before:"CREATE TABLE users (id INTEGER PRIMARY KEY, lang TEXT NOT NULL CHECK(lang IN ('kk','ru','en'))); INSERT INTO users VALUES (1,'en'),(2,'ru');"})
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

const env={MOODLE_URL:"https://moodle.example/r.php/",MOODLE_CLIENT_ID:"bot",MOODLE_CLIENT_SECRET:"hidden"}
const moodle=moodleConfig(env,"https://bot.example/telegram")
const s256=async v=>Buffer.from(await crypto.subtle.digest("SHA-256",Buffer.from(v))).toString("base64url")

// A stand-in for Moodle 5.3 that checks requests the way its OAuth 2 server does.
function fakeMoodle(t,{userId="77",checkStatus=200}={}){
 const seen=[], codes=new Map()
 t.mock.method(globalThis,"fetch",async(input,init={})=>{
  const url=new URL(input), body=init.body
  seen.push(url.pathname)
  const isClient=body?.get("client_id")==="bot"&&body.get("client_secret")==="hidden"
  if(url.pathname==="/r.php/oauth2/token"){
   const challenge=codes.get(body.get("code")); codes.delete(body.get("code"))
   if(!isClient||!challenge||challenge!==await s256(body.get("code_verifier"))||body.get("redirect_uri")!==moodle.redirectUri) return new Response("{}",{status:400})
   const jwt=["{}",JSON.stringify({sub:userId})].map(x=>Buffer.from(x).toString("base64url")).join(".")+".sig"
   return Response.json({access_token:jwt,refresh_token:"refresh"})
  }
  if(url.pathname==="/r.php/oauth2/revoke") return new Response(null,{status:isClient&&body.get("token")==="refresh"?200:401})
  if(url.pathname===`/r.php/api/rest/v2/user/${userId}/preferences`) return Response.json({},{status:checkStatus})
  return new Response(null,{status:404})
 })
 return {seen,approve(link){
  const q=new URL(link).searchParams
  codes.set("code",q.get("code_challenge"))
  return `${q.get("redirect_uri")}?code=code&state=${q.get("state")}`
 }}
}
const callback=(bot,url)=>worker.fetch(new Request(url),{...env,DB:bot.db})
const signIn=async bot=>{
 await bot.send("/connect")
 await bot.press("📚 Moodle")
 return rows(only(await bot.press(texts[bot.saved()].buttons.linkAccount),"editMessageText")[0][4])[0][0].url
}
const payload=response=>"/start "+new URL(response.headers.get("location")).searchParams.get("start")
const linked=bot=>bot.sql.prepare("select telegram_id,provider,external_id from accounts order by telegram_id").all().map(r=>Object.values(r).join())

for(const lang of langs) test(`Moodle is linked only after confirmation and can be disconnected: ${lang}`,async t=>{
 const bot=setup({},{moodle}), fake=fakeMoodle(t), l=texts[lang]
 await bot.click("lang:"+lang)
 const link=new URL(await signIn(bot))
 assert.equal(link.origin+link.pathname,"https://moodle.example/r.php/oauth2/authorize")
 assert.equal(link.searchParams.get("redirect_uri"),"https://bot.example/oauth/moodle/callback")
 assert.equal(link.searchParams.get("code_challenge_method"),"S256")
 assert.doesNotMatch(link.href,/hidden/)
 const url=fake.approve(link), response=await callback(bot,url)
 assert.equal(response.status,303)
 assert.match(response.headers.get("location"),/^https:\/\/t\.me\/sdu_kenes_bot\?start=c_[\w-]{43}$/)
 assert.equal(fake.seen.at(-1),"/r.php/oauth2/revoke")
 assert.deepEqual(linked(bot),[])
 assert.ok(text((await bot.send("/profile"))[0]).includes("Moodle — "+l.notConnected))
 // The state cannot be used twice.
 assert.equal((await callback(bot,url)).status,400)

 const [done]=await bot.send(payload(response))
 assert.ok(text(done).startsWith(l.connectDone.replace("{account}","Moodle")))
 assert.ok(text(done).includes("MySDU — "+l.notConnected)&&text(done).includes("Moodle — "+l.connected))
 assert.deepEqual(linked(bot),["1,moodle,77"])
 assert.equal(bot.sql.prepare("select count(*) n from connect_requests").get().n,0)
 assert.ok(text((await bot.send(payload(response)))[0]).startsWith(l.connectFailed))

 const [profile]=await bot.send("/profile")
 const off=l.buttons.disconnect.replace("{account}","Moodle")
 assert.deepEqual(names(profile[3]),[[l.buttons.connect],[off],[l.buttons.language],[l.buttons.back]])
 const [edit]=only(await bot.press(off),"editMessageText")
 assert.ok(text(edit).includes("Moodle — "+l.notConnected))
 assert.deepEqual(linked(bot),[])
 assert.equal(bot.saved(),lang)
})

test("another Telegram user cannot finish someone else's attempt",async t=>{
 const bot=setup({},{moodle}), fake=fakeMoodle(t)
 const start=payload(await callback(bot,fake.approve(await signIn(bot))))
 bot.from.id=2
 assert.ok(text((await bot.send(start,{id:2,type:"private"}))[0]).startsWith(texts.kk.connectFailed))
 assert.deepEqual(linked(bot),[])
})

test("declined, expired, unknown and unconfirmed attempts link nothing",async t=>{
 const bot=setup({},{moodle}), fake=fakeMoodle(t,{checkStatus:403})
 const state=new URL(await signIn(bot)).searchParams.get("state")
 const declined=await callback(bot,`${moodle.redirectUri}?error=access_denied&state=${state}`)
 assert.equal(declined.status,400)
 assert.equal(await declined.text(),texts.kk.connectFailed)
 for(const query of ["","?code=code","?code=code&state=wrong"]) assert.equal((await callback(bot,moodle.redirectUri+query)).status,400)
 const url=fake.approve(await signIn(bot))
 bot.sql.exec("update connect_requests set expires_at=0")
 assert.equal((await callback(bot,url)).status,400)
 assert.deepEqual(fake.seen,[])
 assert.equal((await callback(bot,fake.approve(await signIn(bot)))).status,502)
 assert.equal(fake.seen.at(-1),"/r.php/oauth2/revoke") // Tokens are revoked after a failure too.
 assert.equal(bot.sql.prepare("select count(*) n from connect_requests").get().n,0)
 assert.deepEqual(linked(bot),[])
})

test("a Moodle account moves to the Telegram user who confirmed it last",async t=>{
 const bot=setup({},{moodle}), fake=fakeMoodle(t)
 bot.sql.exec("insert into accounts values (2,'moodle','77',0),(2,'mysdu','5',0)")
 await bot.send(payload(await callback(bot,fake.approve(await signIn(bot)))))
 assert.deepEqual(linked(bot),["1,moodle,77","2,mysdu,5"])
})

test("accounts are disconnected separately and only for the sender",async()=>{
 const bot=setup()
 bot.sql.exec("insert into accounts values (1,'moodle','7',0),(1,'mysdu','5',0),(2,'moodle','8',0)")
 await bot.send("/profile")
 await bot.press("❌ MySDU ажырату")
 assert.deepEqual(linked(bot),["1,moodle,7","2,moodle,8"])
})

test("a failed reply does not lose the confirmed account",async t=>{
 const bot=setup({},{moodle}), fake=fakeMoodle(t)
 const start=payload(await callback(bot,fake.approve(await signIn(bot))))
 bot.errors.sendMessage=failure("Internal Server Error")
 await assert.rejects(bot.send(start))
 delete bot.errors.sendMessage
 assert.ok(text(only(await bot.send(start),"sendMessage")[0]).startsWith("✅"))
})

test("Moodle stays off until it is fully configured",async()=>{
 for(const key of Object.keys(env)) assert.equal(moodleConfig({...env,[key]:undefined},"https://bot.example/"),undefined)
 assert.equal(moodleConfig({...env,MOODLE_URL:"http://moodle.example"},"https://bot.example/"),undefined)
 assert.equal((await worker.fetch(new Request(moodle.redirectUri),{})).status,404)
})

const ltiEnv={MOODLE_LTI_LAUNCH_URL:"https://moodle.example/mod/lti/launch.php?id=5",MOODLE_LTI_CLIENT_ID:"tool",MOODLE_LTI_DEPLOYMENT_ID:"3"}
const lti=moodleConfig(ltiEnv,"https://bot.example/telegram")
const keys=generateKeyPairSync("rsa",{modulusLength:2048}), otherKeys=generateKeyPairSync("rsa",{modulusLength:2048})
const claim=name=>"https://purl.imsglobal.org/spec/lti/claim/"+name

// Plays Moodle 4.5: the browser goes start -> login -> auth.php -> launch.
async function launch(t,bot,link,{claims={},key=keys.privateKey,header={},cookie:useCookie=true}={}){
 t.mock.method(globalThis,"fetch",async url=>{
  assert.equal(url,"https://moodle.example/mod/lti/certs.php")
  return Response.json({keys:[{...keys.publicKey.export({format:"jwk"}),kid:"k",alg:"RS256"}]})
 })
 const visit=(url,body,cookie)=>worker.fetch(new Request(url,{method:body?"POST":"GET",body:body&&new URLSearchParams(body),headers:cookie?{Cookie:cookie}:{}}),{...ltiEnv,DB:bot.db})
 const start=await visit(link)
 assert.equal(start.headers.get("location"),ltiEnv.MOODLE_LTI_LAUNCH_URL)
 assert.match(start.headers.get("set-cookie"),/^__Host-moodle=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=None/)
 const cookie=useCookie?start.headers.get("set-cookie").split(";")[0]:undefined
 const login=await visit("https://bot.example/lti/moodle/login",{iss:"https://moodle.example",client_id:"tool",login_hint:"77",lti_message_hint:"{}"},cookie)
 if(login.status!==303) return login
 const auth=new URL(login.headers.get("location")), q=Object.fromEntries(auth.searchParams)
 assert.equal(auth.origin+auth.pathname,"https://moodle.example/mod/lti/auth.php")
 assert.equal(q.redirect_uri,"https://bot.example/lti/moodle/launch")
 const body=[{alg:"RS256",kid:"k",...header},{iss:"https://moodle.example",aud:"tool",sub:"77",nonce:q.nonce,exp:Date.now()/1000+60,
  [claim("deployment_id")]:"3",[claim("message_type")]:"LtiResourceLinkRequest",...claims}].map(x=>Buffer.from(JSON.stringify(x)).toString("base64url")).join(".")
 const id_token=body+"."+createSign("SHA256").update(body).sign(key,"base64url")
 const send=()=>visit(q.redirect_uri,{state:q.state,id_token},cookie)
 const response=await send()
 assert.equal((await send()).status,400) // A launch cannot be replayed.
 return response
}

test("LTI links the Moodle account only for the Telegram user who started",async t=>{
 const bot=setup({},{moodle:lti})
 bot.sql.exec("insert into accounts values (1,'mysdu','5',0)")
 const response=await launch(t,bot,await signIn(bot))
 assert.equal(response.status,303)
 assert.deepEqual(linked(bot),["1,mysdu,5"])
 bot.from.id=2
 assert.ok(text((await bot.send(payload(response),{id:2,type:"private"}))[0]).startsWith(texts.kk.connectFailed))
 assert.deepEqual(linked(bot),["1,mysdu,5"])
 bot.from.id=1
 assert.ok(text((await bot.send(payload(response)))[0]).startsWith("✅"))
 assert.deepEqual(linked(bot).sort(),["1,moodle,77","1,mysdu,5"])
 await bot.send("/profile")
 await bot.press("❌ Moodle ажырату")
 assert.deepEqual(linked(bot),["1,mysdu,5"])
})

test("LTI rejects forged, mismatched and expired statements",async t=>{
 const bot=setup({},{moodle:lti})
 for(const options of [
  {key:otherKeys.privateKey},{header:{alg:"none"}},{header:{kid:"x"}},
  {claims:{iss:"https://evil.example"}},{claims:{aud:"other"}},{claims:{nonce:"x"}},{claims:{exp:1}},{claims:{exp:undefined}},
  {claims:{sub:undefined}},{claims:{[claim("deployment_id")]:"4"}},{claims:{[claim("message_type")]:"other"}}
 ]) assert.equal((await launch(t,bot,await signIn(bot),options)).status,502,JSON.stringify(options))
 // The tool opened in another browser, or directly in Moodle.
 assert.equal((await launch(t,bot,await signIn(bot),{cookie:false})).status,400)
 assert.deepEqual(linked(bot),[])
})

test("menus work before the D1 migration is applied",async()=>{
 const bot=setup({},{migrated:false})
 for(const [command,expected] of Object.entries(screens)) assert.equal(text(only(await bot.send(command),"sendMessage")[0]),expected.kk[0])
 assert.equal(only(await bot.click("lang:ru"),"editMessageText").length,1)
 assert.equal(bot.saved(),"ru")
})

test("account buttons in old messages open the new screens",async()=>{
 const bot=setup()
 await bot.send("/start")
 assert.deepEqual(only(await bot.click("connect:mysdu"),"editMessageText")[0][4],render("wcu","kk",bot.from).options)
 assert.deepEqual(only(await bot.click("connect:moodle"),"editMessageText")[0][4],render("wcm","kk",bot.from).options)
})
