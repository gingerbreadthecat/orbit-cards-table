const url=process.env.DATABASE_URL_UNPOOLED||process.env.DATABASE_URL
module.exports={dialect:'postgresql',schema:'./schema.js',out:'./drizzle',dbCredentials:{url}}
