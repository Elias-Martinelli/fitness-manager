import {z} from 'zod';
import {observation,date} from './model.mjs';

const id=z.string().min(1);
const source=z.object({id,text:z.string().min(1)}).strict();
const intensity={rir:z.number().int().min(0).max(20).optional(),rpe:z.number().min(1).max(10).optional()};
const target=z.object({exercise_id:id,sets:z.number().int().positive(),reps:z.number().int().positive().optional(),weight:z.number().nonnegative().optional(),unit:z.enum(['kg','lb']).optional(),load_basis:z.string().optional()}).strict().refine(v=>v.weight===undefined||!!v.unit);
const plan={date,exercises:z.array(target).min(1)};
const groups={Brust:'bench_press_unspecified dumbbell_bench_press incline_dumbbell_bench_press single_arm_bench_press chest_press_machine chest_press_egym chest_press_unspecified incline_chest_press_machine incline_chest_press_unspecified push_up slow_push_up wide_push_up elevated_push_up inclined_push_up chest_fly_unspecified dumbbell_chest_fly cable_crossover',Rücken:'lat_pulldown pull_up chin_up assisted_kneeling_chin_up low_row_machine low_row_unspecified seated_cable_row back_extension',Bizeps:'dumbbell_biceps_curl preacher_curl biceps_curl_unspecified',Trizeps:'triceps_pushdown rope_triceps_pushdown triceps_extension_machine diamond_push_up triceps_unspecified',Quadrizeps:'leg_press leg_extension squat dumbbell_split_squat wall_sit',Beinbeuger:'leg_curl_machine prone_leg_curl seated_leg_curl barbell_romanian_deadlift single_leg_deadlift',Waden:'calf_raise_machine calf_raise_unspecified seated_calf_raise standing_calf_raise_machine',Schultern:'dumbbell_lateral_raise',Bauch:'plank abdominal_unspecified'};
const muscles=Object.fromEntries(Object.entries(groups).flatMap(([group,ids])=>ids.split(' ').map(id=>[id,group])));
function saved(rows){if(!rows.length)throw Error('Conflict or missing ID');return rows[0];}

export function registerManagement(register,sql){
 const messageQuery=m=>sql`INSERT INTO fitness.messages AS m (id,turn_id,role,timestamp,text) VALUES (${m.id},${m.id},'user',extract(epoch from now()),${m.text}) ON CONFLICT(id) DO UPDATE SET text=CASE WHEN m.role='user' AND m.text=excluded.text THEN m.text ELSE NULL END RETURNING id`;
 register('register_source_message','Originalwortlaut einer Live-Nachricht mit stabiler ID speichern.',{source},async a=>saved(await messageQuery(a.source)),true);
 register('log_sets_batch','Gemeldete Sätze einer Nachricht atomar speichern. Auch für einen einzelnen Satz. Gleiche IDs beim Retry verwenden.',{source,sets:z.array(z.object({record:observation,...intensity}).strict()).min(1).max(100)},async a=>{
  const records=a.sets.map(({record,rir,rpe})=>{
   if(record.source_message_id!==a.source.id||record.revision!==1||record.status!=='performed')throw Error('Invalid live set');
   const extra={...record.extra};if(rir!==undefined)extra.rir=rir;if(rpe!==undefined)extra.rpe=rpe;
   z.object(intensity).parse(extra);return {...record,extra};
  });
  if(new Set(records.map(r=>r.id)).size!==records.length)throw Error('Duplicate set');
  await sql.transaction([messageQuery(a.source),sql`INSERT INTO fitness.observations AS old SELECT * FROM jsonb_populate_recordset(NULL::fitness.observations,${JSON.stringify(records)}::jsonb) ORDER BY id ON CONFLICT(id) DO UPDATE SET revision=CASE WHEN to_jsonb(old)=to_jsonb(excluded) THEN old.revision ELSE NULL END`]);
  return {saved:records.map(r=>r.id)};
 },true);
 register('save_workout_plan','Datierten Plan speichern. Reihenfolge der Übungen entspricht der Liste.',{plan_id:id,...plan},async({plan_id,...data})=>saved(await sql`INSERT INTO fitness.context AS c VALUES (${'plan:'+plan_id},NULL,'workout_plan',${plan_id},${JSON.stringify({...data,revision:1})}::jsonb) ON CONFLICT(id) DO UPDATE SET payload=c.payload WHERE c.category='workout_plan' AND c.payload=excluded.payload RETURNING text,payload`),true);
 register('get_workout_plan','Aktuelle Version des Plans lesen.',{plan_id:id},async a=>saved(await sql`SELECT text,payload FROM fitness.context WHERE id=${'plan:'+a.plan_id} AND category='workout_plan'`));
 register('update_workout_plan','Vollständige neue Übungsreihenfolge und Ziele mit erwarteter Revision speichern.',{plan_id:id,expected_revision:z.number().int().positive(),...plan},async({plan_id,expected_revision,...data})=>{
  const payload=JSON.stringify({...data,revision:expected_revision+1});
  return saved(await sql`UPDATE fitness.context SET payload=${payload}::jsonb WHERE id=${'plan:'+plan_id} AND category='workout_plan' AND ((payload->>'revision')::int=${expected_revision} OR payload=${payload}::jsonb) RETURNING text,payload`);
 },true);
 register('finish_workout','Einheit mit tatsächlicher Dauer in Sekunden und Zusammenfassung abschliessen.',{session_id:id,duration_seconds:z.number().int().nonnegative(),summary:z.string().min(1)},async({session_id,...details})=>saved(await sql`UPDATE fitness.sessions SET payload=jsonb_set(payload,'{completion}',${JSON.stringify(details)}::jsonb) WHERE id=${session_id} AND (NOT(payload ? 'completion') OR payload->'completion'=${JSON.stringify(details)}::jsonb) RETURNING id,payload->'completion' AS completion`),true);
 register('get_training_progress','Wochenwerte je primärer Muskelgruppe, Übung, Seite, Einheit und Lastbasis. Volumen = angezeigte Last × Wiederholungen, ohne Hochrechnung. Unklare Muskelgruppen separat.',{from:date,to:date},async a=>{
  if(a.from>a.to)throw Error('Invalid interval');
  return await sql`SELECT to_char(date_trunc('week',s.date::date),'YYYY-MM-DD') week,coalesce(${JSON.stringify(muscles)}::jsonb->>exercise_id,'Unzugeordnet') muscle_group,exercise_id,side,load_unit,load_basis,count(*)::int entries,max(load_value) max_load,sum(load_value*reps) FILTER(WHERE load_basis NOT IN ('unknown','assistance','bodyweight')) volume,count(load_value*reps) FILTER(WHERE load_basis NOT IN ('unknown','assistance','bodyweight')) volume_entries,avg((extra->>'rir')::numeric) FILTER(WHERE jsonb_typeof(extra->'rir')='number') avg_rir,avg((extra->>'rpe')::numeric) FILTER(WHERE jsonb_typeof(extra->'rpe')='number') avg_rpe FROM fitness.observations JOIN fitness.sessions s ON s.id=session_id WHERE s.date BETWEEN ${a.from} AND ${a.to} AND status='performed' AND kind='strength' GROUP BY 1,2,3,4,5,6 ORDER BY 1,2,3,4,5,6`;
 });
}
