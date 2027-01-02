import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { parseCalendar } from "./calendar.ts"
import { setup } from "./test-setup.mjs"
import { texts } from "./locales.ts"

// Exported by a local Moodle 4.5 with an invented student and course.
const exported=readFileSync("dev/moodle-calendar.ics","utf8")
const later=file=>file.replaceAll("DTSTAMP:20270102T112647Z","DTSTAMP:20270103T050000Z")
const longName="Зертханалық жұмыс: деректер қорын жобалау және нормалау бойынша ұзақ атауы бар тапсырма"
const names=options=>options.reply_markup.inline_keyboard.flat().map(b=>b.text)
const last=calls=>calls.at(-1)
const text=call=>call[0]==="sendMessage"?call[2]:call[3]

// files: what Telegram returns for each file_id.
function start(t,files={"a.ics":exported},{lang="en",id}={}){
 t.mock.timers.enable({apis:["Date"],now:Date.parse("2027-01-02T12:05:00Z")})
 const requests=[]
 t.mock.method(globalThis,"fetch",async url=>{
  requests.push(url)
  const body=files[url.split("/").at(-1)]
  if(body instanceof Error) throw body
  return new Response(body??"",{status:body===undefined?404:200})
 })
 const bot=setup(id?{id}:{},{before:`CREATE TABLE users (id INTEGER PRIMARY KEY, lang TEXT NOT NULL CHECK(lang IN ('kk','ru','en')));INSERT INTO users VALUES (1,'${lang}');`})
 return {...bot,requests}
}
const rows=bot=>bot.sql.prepare("select * from calendar_imports").all().map(r=>({...r}))

test("a real Moodle 4.5 export is read: names, courses and only real deadlines",()=>{
 const {deadlines,exportedAt}=parseCalendar(exported)
 assert.equal(exportedAt,Date.parse("2027-01-02T11:26:47Z"))
 assert.deepEqual(deadlines.map(d=>[d.course,d.title,new Date(d.due).toISOString()]),[
  ["CSS 206, Databases","Lab 3: Joins & ; part 1, 2","2027-01-10T18:59:00.000Z"],
  ["CSS 206, Databases",longName,"2027-01-11T18:59:00.000Z"],
  ["CSS 206, Databases","Quiz 1","2027-01-13T18:59:00.000Z"]
 ])
})

test("unreadable, cut off and foreign files are refused in full",()=>{
 for(const file of ["","<!DOCTYPE html>",exported.slice(0,900),exported.replace("Moodle Pty Ltd//NONSGML Moodle","Google Inc//Google Calendar"),
  exported.replace("DTSTART:20270110T185900Z","DTSTART:20270110T185900"),exported.replace("DTSTART:20270110T185900Z","DTSTART:20271310T185900Z")])
  assert.equal(parseCalendar(file),undefined)
 assert.ok(parseCalendar("\uFEFF"+exported.replaceAll("\r\n","\n")))
})

const shown={
 kk:["Күнтізбе импорты: 2 қаңтар, 17:05","10 қаңтар, 23:59"],
 ru:["Импорт календаря: 2 января, 17:05","10 января, 23:59"],
 en:["Calendar import: 2 January, 17:05","10 January, 23:59"]
}
for(const lang of ["kk","ru","en"]) test("instructions, import and deletion: "+lang,async t=>{
 const bot=start(t,undefined,{lang}), c=texts[lang].calendar, b=texts[lang].buttons
 await bot.send("/connect")
 await bot.press("📚 Moodle")
 let edit=last(await bot.press(c.buttons.open))
 assert.equal(text(edit),`<b>${c.title}</b>\n\n${c.howTo}`)
 assert.deepEqual(names(edit[4]),[c.buttons.export,b.back])

 const [message]=await bot.upload("a.ics")
 assert.equal(text(message),`<b>${c.title}</b>\n\n${c.results.imported}\n
<b>CSS 206, Databases</b>\nLab 3: Joins &amp; ; part 1, 2\n${shown[lang][1]}\n
<b>CSS 206, Databases</b>\n${longName}\n${shown[lang][1].replace("10","11")}\n
<b>CSS 206, Databases</b>\nQuiz 1\n${shown[lang][1].replace("10","13")}\n
${shown[lang][0]}\n${c.refresh}`)
 assert.doesNotMatch(JSON.stringify(c),/\p{Extended_Pictographic}/u)

 // The import is not an account link.
 assert.match(text(last(await bot.press(b.back))),new RegExp(texts[lang].notConnected))
 assert.match(text(last(await bot.press(c.buttons.open))),/Quiz 1/)
 edit=last(await bot.press(c.buttons.delete))
 assert.equal(text(edit),`<b>${c.title}</b>\n\n${c.howTo}`)
 assert.deepEqual(rows(bot),[])
})

test("times cross midnight, month and year in Kazakhstan time",async t=>{
 const at=utc=>exported.replaceAll("DTSTART:20270110T185900Z","DTSTART:"+utc)
 const bot=start(t,{"month.ics":at("20270131T190000Z"),"before.ics":at("20270131T185959Z")})
 t.mock.timers.setTime(Date.parse("2026-12-31T18:30:00Z"))
 assert.match(text((await bot.upload("month.ics"))[0]),/1 February, 00:00/)
 assert.match(text((await bot.upload("before.ics"))[0]),/31 January, 23:59/)
 bot.sql.exec("delete from calendar_imports")
 t.mock.timers.setTime(Date.parse("2026-12-31T19:30:00Z"))
 assert.match(text((await bot.upload("month.ics"))[0]),/Calendar import: 1 January, 00:30/)
})

test("a newer file moves and removes deadlines without leaving the old ones",async t=>{
 const c=texts.en.calendar
 const moved=later(exported).replace("DTSTART:20270110T185900Z","DTSTART:20270112T120000Z").replace("Quiz 1 closes","Quiz 1 opens")
 const bot=start(t,{"a.ics":exported,"b.ics":moved})
 await bot.upload("a.ics")
 t.mock.timers.setTime(Date.parse("2027-01-03T05:01:00Z"))
 const message=text((await bot.upload("b.ics"))[0])
 assert.equal(message.match(/Lab 3/g).length,1)
 assert.match(message,/Lab 3.*\n12 January, 17:00/)
 assert.doesNotMatch(message,/10 January|Quiz 1/)
 assert.match(message,/Calendar import: 3 January, 10:01/)

 // An old download must not bring the old date back.
 const old=text((await bot.upload("a.ics"))[0])
 assert.ok(old.includes(c.results.older))
 assert.match(old,/12 January, 17:00/)
 assert.equal(rows(bot).length,1)
})

test("the same file twice changes nothing, including the import time",async t=>{
 const bot=start(t)
 await bot.upload("a.ics")
 const before=rows(bot)
 t.mock.timers.setTime(Date.parse("2027-01-05T12:00:00Z"))
 const message=text((await bot.upload("a.ics"))[0])
 assert.ok(message.includes(texts.en.calendar.results.same))
 assert.equal(message.match(/Quiz 1/g).length,1)
 assert.match(message,/Calendar import: 2 January, 17:05/)
 assert.deepEqual(rows(bot),before)
})

test("an old file says when it was exported, and past deadlines are hidden",async t=>{
 const bot=start(t), c=texts.en.calendar
 t.mock.timers.setTime(Date.parse("2027-01-11T12:00:00Z"))
 const message=text((await bot.upload("a.ics"))[0])
 assert.doesNotMatch(message,/Lab 3/)
 assert.match(message,/Calendar import: 11 January, 17:00\nFile exported from Moodle: 2 January, 16:26/)
 t.mock.timers.setTime(Date.parse("2027-02-01T12:00:00Z"))
 const [,edit]=await bot.click("go:wcmd")
 assert.ok(text(edit).includes(c.none))
})

test("wrong, large and unavailable files keep the previous import",async t=>{
 const secret=new Error("https://api.telegram.org/file/bot1:test/x")
 const bot=start(t,{"a.ics":exported,"x.pdf":"%PDF","down.ics":secret}), c=texts.en.calendar.results
 const logs=[]
 t.mock.method(console,"error",(...a)=>logs.push(a.join(" ")))
 await bot.upload("a.ics")
 const before=rows(bot), count=()=>bot.requests.length
 for(const [name,result] of [["x.pdf",c.invalid],["down.ics",c.failed],["missing.ics",c.failed]]){
  const message=text((await bot.upload(name))[0])
  assert.ok(message.includes(result),name)
  assert.match(message,/Quiz 1/)
 }
 const requests=count()
 assert.ok(text((await bot.upload("a.ics",1_000_001))[0]).includes(c.invalid))
 assert.equal(count(),requests)
 assert.deepEqual(rows(bot),before)
 assert.deepEqual(logs,[])
})

test("only the sender's calendar is used, without event descriptions",async t=>{
 const bot=start(t)
 await bot.upload("a.ics")
 assert.doesNotMatch(JSON.stringify(rows(bot)),/Synthetic|Dentist/)
 bot.from.id=2
 const chat={id:2,type:"private"}
 const edit=last(await bot.click("go:wcmd",chat))
 assert.doesNotMatch(text(edit),/Quiz 1/)
 await bot.click("calendar:delete:wcmd",chat)
 assert.equal(rows(bot).length,1)
})

test("a private calendar link is deleted and never opened, stored or repeated",async t=>{
 const bot=start(t), c=texts.en.calendar
 const link="https://moodle.sdu.edu.kz/calendar/export_execute.php?userid=1&authtoken=abc123"
 const calls=await bot.send("here: "+link)
 assert.deepEqual(calls.map(x=>x[0]),["deleteMessage","sendMessage"])
 assert.deepEqual(calls[0].slice(1),[1,5])
 assert.equal(text(calls[1]),c.privateLink)
 assert.doesNotMatch(JSON.stringify(calls),/abc123/)
 assert.deepEqual([bot.requests,rows(bot)],[[],[]])
 bot.errors.deleteMessage=new Error("no rights")
 assert.equal(text(last(await bot.send(link))),c.privateLinkDelete)
})

test("a long list is split into valid messages with every deadline",async t=>{
 const event=i=>`BEGIN:VEVENT\r\nSUMMARY:Task ${i} ${"<b>&".repeat(20)} is due\r\nDTSTAMP:20270102T112647Z\r\nDTSTART:20270110T185900Z\r\nCATEGORIES:CSS\r\nEND:VEVENT\r\n`
 const bot=start(t,{"a.ics":"BEGIN:VCALENDAR\r\nPRODID:Moodle\r\n"+Array.from({length:60},(_,i)=>event(i)).join("")+"END:VCALENDAR\r\n"})
 const calls=await bot.upload("a.ics")
 assert.ok(calls.length>1&&calls.every(x=>text(x).length<=4096))
 for(let i=0;i<60;i++) assert.equal(calls.filter(x=>text(x).includes(`Task ${i} `)).length,1)
 assert.ok(calls.slice(0,-1).every(x=>!x[3].reply_markup)&&last(calls)[3].reply_markup)
})
