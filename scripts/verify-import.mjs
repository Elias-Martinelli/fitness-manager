import fs from 'node:fs/promises';
import {connect} from '../src/database.mjs';
import {importData} from './import.mjs';
const sql=connect();
try{
 const data=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
 const first=await importData(sql,data);const retry=await importData(sql,data);
 const report={imported_at:new Date().toISOString(),first_import:first,retry_import:retry,duplicate_policy:'same IDs unchanged; full content matched',database:'fitness_manager_db',schema:'fitness'};
 await fs.writeFile(process.argv[3],JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}catch(e){console.error('Import verification failed:',String(e.message).replace(/postgres(?:ql)?:\/\/\S+/g,'[redacted]'));process.exitCode=1;}
