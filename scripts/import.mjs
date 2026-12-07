import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {connect} from '../src/database.mjs';
export const tables=['messages','sessions','exercises','observations','questions','context','assets'];
export async function importData(sql,data){
 if(data.metadata?.schema_version!==1)throw new Error('Unsupported export schema');
 const statements=(await fs.readFile(new URL('../db/schema.sql',import.meta.url),'utf8')).split(';').map(s=>s.trim()).filter(Boolean);
 await sql.transaction(statements.map(s=>sql.query(s)));
 const importTables=data.audit ? [...tables,'audit'] : tables;
 const queries=[];
 for(const table of importTables){
  const rows=data[table];if(!Array.isArray(rows))throw new Error('Missing table '+table);
  // PostgreSQL converts JSON types using the actual table definition.
  queries.push(sql.query(`INSERT INTO fitness.${table} SELECT * FROM jsonb_populate_recordset(NULL::fitness.${table}, $1::jsonb) ON CONFLICT(id) DO NOTHING`,[JSON.stringify(rows)]));
 }
 await sql.transaction(queries);
 const checks={};
 for(const table of importTables){
  const rows=data[table];
  const [r]=await sql.query(`SELECT count(*)::int AS matched FROM fitness.${table} t JOIN jsonb_populate_recordset(NULL::fitness.${table},$1::jsonb) s USING(id) WHERE to_jsonb(t)=to_jsonb(s)`,[JSON.stringify(rows)]);
  checks[table]={expected:rows.length,matched:r.matched};
  if(r.matched!==rows.length)throw new Error('Content conflict after idempotent import: '+table);
 }
 return checks;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{const data=JSON.parse(await fs.readFile(process.argv[2],'utf8'));console.log(JSON.stringify(await importData(connect(),data),null,2));}
 catch{console.error('Import failed; no credentials logged. Check connection or conflicting IDs.');process.exitCode=1;}
}


