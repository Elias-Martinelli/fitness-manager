import {connect} from '../src/database.mjs';
try{const sql=connect();console.log(JSON.stringify(await sql`SELECT table_schema,table_name FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY 1,2`));}catch{console.error('Neon connection failed; credentials omitted.');process.exitCode=1;}
