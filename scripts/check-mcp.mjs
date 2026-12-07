import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import fs from 'node:fs/promises';
import {connect} from '../src/database.mjs';
const sql=connect();
const client=new Client({name:'fitness-verifier',version:'1.0'});
const transport=new StdioClientTransport({command:process.execPath,args:[new URL('../src/server.mjs',import.meta.url).pathname.replace(/^\/(.:)/,'$1')],env:{...process.env},stderr:'pipe'});
try{
 await client.connect(transport);const list=await client.listTools();
 const history=await client.callTool({name:'get_workouts',arguments:{from:'2026-12-01',to:'2026-12-06',include_undated:false}});
 if(history.isError)throw new Error('Read failed');
 const [record]=await sql`SELECT * FROM fitness.observations WHERE session_id='live_2026-12-05' ORDER BY id LIMIT 1`;
 const before=await sql`SELECT count(*)::int AS n FROM fitness.observations`;
 const retry=await client.callTool({name:'log_observation',arguments:{record}});if(retry.isError)throw new Error('Retry failed');
 const conflict=await client.callTool({name:'correct_observation',arguments:{record:{...record,revision:1000},expected_revision:999,reason:'Verification: stale revision must reject without mutation'}});if(!conflict.isError)throw new Error('Revision conflict accepted');
 const after=await sql`SELECT count(*)::int AS n FROM fitness.observations`;
 if(before[0].n!==after[0].n)throw new Error('Duplicate created');
 const report={tools:list.tools.map(t=>t.name),read_workouts:'passed',idempotent_existing_observation:'passed',stale_revision_rejected:'passed',observation_count:after[0].n};
 await fs.writeFile(process.argv[2],JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}catch(e){console.error('MCP verification failed:',e.message);process.exitCode=1;}finally{await client.close();}
