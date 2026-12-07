import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {connect} from './database.mjs';
import {observation,date} from './model.mjs';
import {registerManagement} from './management.mjs';
export function createServer(sql){
 const server=new McpServer({name:'fitness-manager',version:'0.1.0'});
 const register=(name,description,inputSchema,fn,write=false)=>server.registerTool(name,{description,inputSchema,annotations:{readOnlyHint:!write,destructiveHint:false,idempotentHint:true,openWorldHint:false}},async a=>{try{return {content:[{type:'text',text:JSON.stringify(await fn(a))}]};}catch{return {isError:true,content:[{type:'text',text:'Operation failed. Check inputs, connection, or revision conflict. No success is confirmed.'}]};}});
 register('get_workouts','Training im Zeitraum abrufen; undatierte Abschnitte optional einschliessen.',{from:date,to:date,include_undated:z.boolean().default(false)},a=>sql`SELECT s.*, (SELECT count(*)::int FROM fitness.observations o WHERE o.session_id=s.id) AS observation_count FROM fitness.sessions s WHERE (s.date BETWEEN ${a.from} AND ${a.to}) OR (${a.include_undated} AND s.date IS NULL) ORDER BY s.date NULLS LAST,s.id`);
 register('get_workout','Alle Einträge und Originalnotizen einer Einheit lesen.',{session_id:z.string()},a=>sql`SELECT o.*,e.name FROM fitness.observations o JOIN fitness.exercises e ON e.id=o.exercise_id WHERE session_id=${a.session_id} ORDER BY exercise_id,set_index,id`);
 register('get_exercise_history','Übungshistorie mit Lastbasis, Seite, Unsicherheit und Datum; keine pauschalen Rekorde.',{exercise_id:z.string()},a=>sql`SELECT o.*,s.date FROM fitness.observations o JOIN fitness.sessions s ON s.id=o.session_id WHERE exercise_id=${a.exercise_id} ORDER BY s.date NULLS LAST,o.set_index`);
 register('search_exercises','Übungen und vorhandene Synonyme suchen.',{term:z.string().max(100).default('')},a=>sql`SELECT * FROM fitness.exercises WHERE name ILIKE ${'%'+a.term+'%'} OR id ILIKE ${'%'+a.term+'%'} OR aliases::text ILIKE ${'%'+a.term+'%'} ORDER BY name`);
 register('get_open_questions','Ungeklärte Trainingsangaben lesen.',{},()=>sql`SELECT * FROM fitness.questions WHERE status='open' ORDER BY id`);
 register('get_context','Ziele, Nutzerkontext und historische Pläne lesen. Keine Ist-Leistung daraus ableiten.',{},async()=>({context:await sql`SELECT * FROM fitness.context`,assets:await sql`SELECT * FROM fitness.assets WHERE kind <> 'cardio_display'`}));
 register('log_observation','Tatsächlich gemeldeten Satz oder Aktivität speichern. Stabile UUID je Satz; bei Retry identische ID und Werte. Unbekannt=null. Existierende Session/Übung/Quellmeldung erforderlich.',{record:observation},async({record})=>{
  if(record.revision!==1)throw new Error('New records start at revision 1');
  await sql`INSERT INTO fitness.observations SELECT * FROM jsonb_populate_record(NULL::fitness.observations,${JSON.stringify(record)}::jsonb) ON CONFLICT(id) DO NOTHING`;
  const [r]=await sql`SELECT to_jsonb(t)=to_jsonb(s) AS identical FROM fitness.observations t CROSS JOIN jsonb_populate_record(NULL::fitness.observations,${JSON.stringify(record)}::jsonb) s WHERE t.id=${record.id}`;
  if(!r?.identical)throw new Error('ID conflict');return {saved:true,id:record.id};
 },true);
 register('start_workout','Einheit und originale Nutzermeldung anlegen; idempotent mit unveränderten IDs. Datum explizit in Europe/Zurich bestimmen.',{session_id:z.string(),date:date.nullable(),message_id:z.string(),text:z.string().min(1)},async a=>{
  const [existing]=await sql`SELECT * FROM fitness.messages WHERE id=${a.message_id}`;
  if(existing&&existing.text!==a.text)throw new Error('Message ID conflict');
  const [s]=await sql`SELECT * FROM fitness.sessions WHERE id=${a.session_id}`;
  if(s&&s.date!==a.date)throw new Error('Session ID conflict');
  await sql.transaction([sql`INSERT INTO fitness.messages VALUES(${a.message_id},${a.message_id},'user',${Date.now()/1000},${a.text}) ON CONFLICT(id) DO NOTHING`,sql`INSERT INTO fitness.sessions VALUES(${a.session_id},${a.date},'explicit_live_input',${a.message_id},'{}'::jsonb) ON CONFLICT(id) DO NOTHING`]);
  const [saved]=await sql`SELECT m.text,s.date FROM fitness.messages m CROSS JOIN fitness.sessions s WHERE m.id=${a.message_id} AND s.id=${a.session_id}`;
  if(saved.text!==a.text||saved.date!==a.date)throw new Error('Concurrent ID conflict');
  return {session_id:a.session_id,message_id:a.message_id};
 },true);
 register('resolve_question','Nutzerantwort zu einer offenen Frage speichern. Betroffene Beobachtungen separat über correct_observation korrigieren; Antwort allein ändert keine Leistung.',{id:z.string(),answer:z.string().min(1)},async a=>{const rows=await sql`UPDATE fitness.questions SET answer=${a.answer},status='answered' WHERE id=${a.id} AND (status='open' OR answer=${a.answer}) RETURNING id,status`;if(rows.length!==1)throw new Error('Question conflict');return rows[0];},true);
 register('save_exercise','Neue Übung benennen; keine bestehenden Varianten zusammenführen.',{id:z.string().regex(/^[a-z0-9_]+$/),name:z.string().min(1)},async a=>{await sql`INSERT INTO fitness.exercises VALUES(${a.id},${a.name},'[]'::jsonb) ON CONFLICT(id) DO NOTHING`;const [r]=await sql`SELECT * FROM fitness.exercises WHERE id=${a.id}`;if(r.name!==a.name)throw new Error('Exercise ID conflict');return r;},true);
 register('correct_observation','Bestätigte Korrektur mit Revision und Audit speichern. Vollständigen Datensatz vorher lesen; unveränderte Felder erhalten.',{record:observation,expected_revision:z.number().int().positive(),reason:z.string().min(1)},async a=>{
  const r=a.record;if(r.revision!==a.expected_revision+1)throw new Error('Revision must increment');
  const cols=['session_id','exercise_id','source_message_id','kind','status','set_index','set_type','load_value','load_unit','load_basis','reps','reps_min','reps_max','duration_seconds','side','confidence','raw_text','notes','source_locator','extra','revision'];
  const rows=await sql.query(`WITH old AS MATERIALIZED (SELECT * FROM fitness.observations WHERE id=$1 AND revision=$2 FOR UPDATE), upd AS (UPDATE fitness.observations o SET ${cols.map(c=>c+'=n.'+c).join(',')} FROM old,jsonb_populate_record(NULL::fitness.observations,$3::jsonb) n WHERE o.id=old.id RETURNING o.id), audit AS (INSERT INTO fitness.audit SELECT $4,old.id,old.revision,$5,to_jsonb(old),$6 FROM old JOIN upd USING(id) RETURNING id) SELECT id FROM audit`,[r.id,a.expected_revision,JSON.stringify(r),randomUUID(),a.reason,new Date().toISOString()]);
  if(rows.length!==1)throw new Error('Revision conflict');return {corrected:true,id:r.id,revision:r.revision};
 },true);
 registerManagement(register,sql);
 return server;
}
if(process.env.FITNESS_NO_START!=='1')await createServer(connect()).connect(new StdioServerTransport());
