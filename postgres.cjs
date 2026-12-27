const {drizzle}=require('drizzle-orm/neon-http')
const {neon}=require('@neondatabase/serverless')
const {and,eq,gt,lte,sql}=require('drizzle-orm')
const {snapshots:t}=require('./schema.js')

function connect(){
 const url=process.env.DATABASE_URL
 if(!url)throw Error('Missing DATABASE_URL')
 return drizzle(neon(url))
}

function postgres(db,id){
 const byId=eq(t.id,id)
 const active=and(byId,gt(t.expires,sql`now()`))
 async function read(){
  const [row]=await db.select().from(t).where(active)
  return row||{payload:null,version:null}
 }
 // Each conditional statement is one atomic transaction, even over HTTP.
 async function save(previous,payload,expires=sql`now() + interval '2 hours'`){
  const values={payload,expires,version:sql`gen_random_uuid()`}
  const query=previous.version
   ?db.update(t).set(values).where(and(active,eq(t.version,previous.version)))
   :db.insert(t).values({id,...values}).onConflictDoUpdate({
     target:t.id,set:values,setWhere:lte(t.expires,sql`now()`)
    })
  return (await query.returning({version:t.version})).length===1
 }
 return {read,save}
}
module.exports={connect,postgres}
