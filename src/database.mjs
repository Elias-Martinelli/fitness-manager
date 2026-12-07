import { neon,neonConfig } from '@neondatabase/serverless';
neonConfig.fetchFunction=(url,options)=>fetch(url,{...options,signal:AbortSignal.timeout(30000)});
export function connect(url=process.env.DATABASE_URL) {
 if (!url) throw new Error('DATABASE_URL fehlt');
 return neon(url);
}
