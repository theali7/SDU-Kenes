import { DatabaseSync } from "node:sqlite"
import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import { handle } from "./worker.ts"

const rows=options=>options.reply_markup.inline_keyboard

// Runs updates against real SQLite and records every Telegram API call.
const migration=["0001_accounts","0002_sdu_platform","0003_calendar_imports"].map(n=>readFileSync(`migrations/${n}.sql`,"utf8")).join("\n")
export function setup(user={},{before="",moodle,sdu,migrated=true}={}){
 const sql=new DatabaseSync(":memory:")
 sql.exec(before+(migrated?migration:""))
 const db={batch:async list=>{
  sql.exec("BEGIN")
  try{const all=[];for(const s of list) all.push(await s.run());sql.exec("COMMIT");return all}
  catch(e){sql.exec("ROLLBACK");throw e}
 },prepare(q){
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
 api.deleteMessage=async(...args)=>{await record("deleteMessage")(...args);return true}
 api.token="1:test"
 api.getFile=async id=>({file_path:id})
 const run=async update=>{ calls.length=0; await handle(update,db,api,moodle,sdu); return [...calls] }
 const chat={id:1,type:"private"}
 return {
  sql, db, api, errors, from,
  send:(text,c=chat)=>run({message:{from,chat:c,text,message_id:5}}),
  upload:(name,size=1000)=>run({message:{from,chat,message_id:5,document:{file_id:name,file_name:name,file_size:size}}}),
  click:(data,c=chat)=>run({callback_query:{id:"q",from,data,message:{chat:c,message_id:9,reply_markup:screen?.reply_markup}}}),
  press(label){
   const button=rows(screen).flat().find(b=>b.text===label)
   assert.ok(button,`no button ${label}`)
   return this.click(button.callback_data)
  },
  saved:()=>sql.prepare("select lang from users where id=1").get()?.lang
 }
}
