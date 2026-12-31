import { DatabaseSync } from "node:sqlite"
import test from "node:test"
import assert from "node:assert/strict"
import worker,{handle,welcome} from "./worker.ts"
test("keyboard and escaping",()=>{
  for(const [i,lang] of ["kk","ru","en"].entries()){
    const {text,options}=welcome(lang,"<&>$&")
    assert.ok(text.includes("&lt;&amp;&gt;$&"))
    const rows=options.reply_markup.inline_keyboard
    assert.equal(rows.length,1)
    assert.deepEqual(rows[0].map(b=>b.callback_data),["lang:kk","lang:ru","lang:en"])
    assert.deepEqual(rows[0].map(b=>b.text),["🇰🇿 Қазақша","🇷🇺 Русский","🇬🇧 English"].map((label,j)=>j===i?"✅ "+label:label))
  }
})
test("private start, edits and persistence",async()=>{
 const sql=new DatabaseSync(":memory:")
 const db={prepare(q){const stmt=sql.prepare(q);return {run:()=>stmt.run(),bind:(...args)=>({run:()=>stmt.run(...args),first:k=>stmt.get(...args)[k]})}}}
 const sent=[], edits=[]
 const api={sendMessage:(_,t)=>sent.push(t),editMessageText:(_,id,t)=>edits.push(t),answerCallbackQuery:async()=>{}}
 const from={id:1,first_name:"Ali"},message={from,chat:{id:1,type:"private"},text:"/start",message_id:9}
 const start=()=>handle({message},db,api)
 const select=data=>handle({callback_query:{from,data,message}},db,api)
 await start()
 await select("lang:ru")
 await start()
 await select("lang:en")
 message.reply_markup=welcome("en","Ali").options.reply_markup
 await select("lang:en")
 await select("lang:xx")
 await start()
 assert.deepEqual(sent.map(t=>t.split(",")[0]),["Сәлем","Привет","Hi"])
 assert.deepEqual(edits,[sent[1],sent[2]])
 assert.equal(sql.prepare("select * from users").all().length,1)
})
test("reject unauthenticated updates",async()=>{
 assert.equal((await worker.fetch(new Request("https://example.org/telegram",{method:"POST"}),{BOT_TOKEN:"test",WEBHOOK_SECRET:"secret"})).status,403)
})
