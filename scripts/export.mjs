import fs from 'node:fs/promises';
import {connect} from '../src/database.mjs';
import {tables} from './import.mjs';
const sql=connect();
try{
 const rows=await sql.transaction([...tables,'audit'].map(t=>sql.query(`SELECT * FROM fitness.${t} ORDER BY id`)),{isolationLevel:'RepeatableRead',readOnly:true});
 const data=Object.fromEntries([...tables,'audit'].map((t,i)=>[t,rows[i]]));
 data.metadata={schema_version:1,exported_at:new Date().toISOString(),timezone:'Europe/Zurich'};
 if(!process.argv[2])throw new Error('Destination required');
 await fs.writeFile(process.argv[2],JSON.stringify(data,null,2),{flag:'wx'});
 console.log('Export saved.');
}catch{console.error('Export failed; destination must be new.');process.exitCode=1;}
