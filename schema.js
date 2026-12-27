const {pgTable,text,uuid,timestamp}=require('drizzle-orm/pg-core')
const snapshots=pgTable('orbit_snapshots',{
 id:text('id').primaryKey(),
 payload:text('payload').notNull(),
 version:uuid('version').defaultRandom().notNull(),
 expires:timestamp('expires',{withTimezone:true}).notNull()
}).enableRLS()
module.exports={snapshots}
